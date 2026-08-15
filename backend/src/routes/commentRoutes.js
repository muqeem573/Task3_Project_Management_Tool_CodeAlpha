/**
 * commentRoutes.js — comments live under a task:
 *   GET/POST /api/tasks/:taskId/comments
 * Membership is checked via the task's parent project.
 */
const express = require('express');
const db = require('../utils/jsonDb');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { isMember } = require('./projectRoutes');
const { emitToProject } = require('../utils/socketManager');

const router = express.Router({ mergeParams: true });

function hydrateComment(comment) {
  const author = db.findById('users', comment.userId);
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt,
    author: author ? { id: author.id, name: author.name } : null,
  };
}

function getAuthorizedTask(req, res) {
  const task = db.findById('tasks', req.params.taskId);
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return null;
  }
  const project = db.findById('projects', task.projectId);
  if (!project || !isMember(project, req.user.id)) {
    res.status(403).json({ error: 'Not a member of this task\'s project.' });
    return null;
  }
  return { task, project };
}

// GET /api/tasks/:taskId/comments
router.get('/', requireAuth, (req, res, next) => {
  try {
    const ctx = getAuthorizedTask(req, res);
    if (!ctx) return undefined;
    const comments = db
      .findAll('comments', (c) => c.taskId === ctx.task.id)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
      .map(hydrateComment);
    return res.json({ count: comments.length, comments });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tasks/:taskId/comments
router.post('/', requireAuth, validate({ content: 'required' }), async (req, res, next) => {
  try {
    const ctx = getAuthorizedTask(req, res);
    if (!ctx) return undefined;

    const comment = await db.insert('comments', {
      taskId: ctx.task.id,
      userId: req.user.id,
      content: req.body.content,
    });
    const hydrated = hydrateComment(comment);
    emitToProject(ctx.project.id, 'comment:created', { taskId: ctx.task.id, comment: hydrated });
    return res.status(201).json({ comment: hydrated });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
