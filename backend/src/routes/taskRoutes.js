/**
 * taskRoutes.js — task cards within a project board. Mounted at
 * /api/projects/:projectId/tasks (mergeParams: true).
 *
 * Every mutation emits a Socket.io event to the project's room so all
 * connected boards update live, and assignment changes push a direct
 * notification to the newly-assigned user (bonus real-time requirement).
 */
const express = require('express');
const db = require('../utils/jsonDb');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { isMember } = require('./projectRoutes');
const { emitToProject, emitToUser } = require('../utils/socketManager');

const router = express.Router({ mergeParams: true });

const VALID_STATUSES = ['todo', 'in-progress', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

function hydrateTask(task) {
  const assignee = task.assigneeId ? db.findById('users', task.assigneeId) : null;
  const commentCount = db.findAll('comments', (c) => c.taskId === task.id).length;
  return {
    id: task.id,
    projectId: task.projectId,
    title: task.title,
    description: task.description || '',
    status: task.status,
    priority: task.priority || 'medium',
    dueDate: task.dueDate || null,
    tags: Array.isArray(task.tags) ? task.tags : [],
    createdAt: task.createdAt,
    assignee: assignee ? { id: assignee.id, name: assignee.name } : null,
    commentCount,
  };
}

function getAuthorizedProject(req, res) {
  const project = db.findById('projects', req.params.projectId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return null;
  }
  if (!isMember(project, req.user.id)) {
    res.status(403).json({ error: 'Not a member of this project.' });
    return null;
  }
  return project;
}

// GET /api/projects/:projectId/tasks
router.get('/', requireAuth, (req, res, next) => {
  try {
    const project = getAuthorizedProject(req, res);
    if (!project) return undefined;
    const tasks = db.findAll('tasks', (t) => t.projectId === project.id).map(hydrateTask);
    return res.json({ count: tasks.length, tasks });
  } catch (err) {
    return next(err);
  }
});

// POST /api/projects/:projectId/tasks
router.post('/', requireAuth, validate({ title: 'required' }), async (req, res, next) => {
  try {
    const project = getAuthorizedProject(req, res);
    if (!project) return undefined;

    const { title, description = '', assigneeId = null, priority = 'medium', dueDate = null, tags = [] } = req.body;
    if (assigneeId && !project.memberIds.includes(Number(assigneeId))) {
      return res.status(400).json({ error: 'Assignee must be a project member.' });
    }
    if (priority && !VALID_PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}` });
    }

    const task = await db.insert('tasks', {
      projectId: project.id,
      title,
      description,
      status: 'todo',
      priority,
      dueDate,
      tags: Array.isArray(tags) ? tags : [],
      assigneeId: assigneeId ? Number(assigneeId) : null,
      createdBy: req.user.id,
    });

    const hydrated = hydrateTask(task);
    emitToProject(project.id, 'task:created', hydrated);
    if (task.assigneeId) {
      const notification = await db.insert('notifications', {
        userId: task.assigneeId,
        message: `You were assigned to "${task.title}" in ${project.name}.`,
        projectId: project.id,
        taskId: task.id,
        read: false,
      });
      emitToUser(task.assigneeId, 'notification:new', notification);
    }

    return res.status(201).json({ task: hydrated });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/projects/:projectId/tasks/:taskId — update status/assignee/title/description/priority/dueDate/tags
router.put('/:taskId', requireAuth, async (req, res, next) => {
  try {
    const project = getAuthorizedProject(req, res);
    if (!project) return undefined;

    const task = db.findById('tasks', req.params.taskId);
    if (!task || task.projectId !== project.id) return res.status(404).json({ error: 'Task not found.' });

    const patch = {};
    if (req.body.title !== undefined) patch.title = req.body.title;
    if (req.body.description !== undefined) patch.description = req.body.description;
    if (req.body.priority !== undefined) {
      if (!VALID_PRIORITIES.includes(req.body.priority)) {
        return res.status(400).json({ error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}` });
      }
      patch.priority = req.body.priority;
    }
    if (req.body.dueDate !== undefined) patch.dueDate = req.body.dueDate;
    if (req.body.tags !== undefined) patch.tags = Array.isArray(req.body.tags) ? req.body.tags : [];
    if (req.body.status !== undefined) {
      if (!VALID_STATUSES.includes(req.body.status)) {
        return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });
      }
      patch.status = req.body.status;
    }
    let newAssignee = false;
    if (req.body.assigneeId !== undefined) {
      const assigneeId = req.body.assigneeId === null ? null : Number(req.body.assigneeId);
      if (assigneeId !== null && !project.memberIds.includes(assigneeId)) {
        return res.status(400).json({ error: 'Assignee must be a project member.' });
      }
      patch.assigneeId = assigneeId;
      newAssignee = assigneeId !== null && assigneeId !== task.assigneeId;
    }

    const updated = await db.update('tasks', task.id, patch);
    const hydrated = hydrateTask(updated);
    emitToProject(project.id, 'task:updated', hydrated);

    if (newAssignee) {
      const notification = await db.insert('notifications', {
        userId: patch.assigneeId,
        message: `You were assigned to "${updated.title}" in ${project.name}.`,
        projectId: project.id,
        taskId: updated.id,
        read: false,
      });
      emitToUser(patch.assigneeId, 'notification:new', notification);
    }

    return res.json({ task: hydrated });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/projects/:projectId/tasks/:taskId
router.delete('/:taskId', requireAuth, async (req, res, next) => {
  try {
    const project = getAuthorizedProject(req, res);
    if (!project) return undefined;

    const task = db.findById('tasks', req.params.taskId);
    if (!task || task.projectId !== project.id) return res.status(404).json({ error: 'Task not found.' });

    await db.remove('tasks', task.id);
    emitToProject(project.id, 'task:deleted', { id: task.id });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
