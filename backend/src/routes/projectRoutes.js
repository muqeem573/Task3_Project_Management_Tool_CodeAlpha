/**
 * projectRoutes.js — create/list/view projects and manage membership.
 * A project is visible/editable only to its owner + members.
 */
const express = require('express');
const db = require('../utils/jsonDb');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

function isMember(project, userId) {
  return project.ownerId === userId || project.memberIds.includes(userId);
}

function hydrateProject(project) {
  const owner = db.findById('users', project.ownerId);
  const members = project.memberIds
    .map((id) => db.findById('users', id))
    .filter(Boolean)
    .map(({ passwordHash, ...safe }) => safe);
  const taskCounts = {
    todo: db.findAll('tasks', (t) => t.projectId === project.id && t.status === 'todo').length,
    'in-progress': db.findAll('tasks', (t) => t.projectId === project.id && t.status === 'in-progress').length,
    done: db.findAll('tasks', (t) => t.projectId === project.id && t.status === 'done').length,
  };
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    createdAt: project.createdAt,
    owner: owner ? { id: owner.id, name: owner.name, email: owner.email } : null,
    members,
    taskCounts,
  };
}

// GET /api/projects — projects the current user owns or is a member of
router.get('/', requireAuth, (req, res, next) => {
  try {
    const projects = db
      .findAll('projects', (p) => isMember(p, req.user.id))
      .map(hydrateProject);
    return res.json({ count: projects.length, projects });
  } catch (err) {
    return next(err);
  }
});

// GET /api/projects/:id
router.get('/:id', requireAuth, (req, res, next) => {
  try {
    const project = db.findById('projects', req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });
    if (!isMember(project, req.user.id)) return res.status(403).json({ error: 'Not a member of this project.' });
    return res.json({ project: hydrateProject(project) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/projects — create a project (creator becomes owner + member)
router.post('/', requireAuth, validate({ name: 'required' }), async (req, res, next) => {
  try {
    const { name, description = '' } = req.body;
    const project = await db.insert('projects', {
      name,
      description,
      ownerId: req.user.id,
      memberIds: [req.user.id],
    });
    return res.status(201).json({ project: hydrateProject(project) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/projects/:id/members — add a member by email (owner only)
router.post(
  '/:id/members',
  requireAuth,
  validate({ email: 'required|email' }),
  async (req, res, next) => {
    try {
      const project = db.findById('projects', req.params.id);
      if (!project) return res.status(404).json({ error: 'Project not found.' });
      if (project.ownerId !== req.user.id) {
        return res.status(403).json({ error: 'Only the project owner can add members.' });
      }

      const target = db.findOne('users', (u) => u.email.toLowerCase() === req.body.email.toLowerCase());
      if (!target) return res.status(404).json({ error: 'No user found with that email.' });
      if (project.memberIds.includes(target.id)) {
        return res.status(409).json({ error: 'That user is already a member.' });
      }

      const updated = await db.update('projects', project.id, {
        memberIds: [...project.memberIds, target.id],
      });

      const { emitToProject, emitToUser } = require('../utils/socketManager');
      emitToProject(project.id, 'project:updated', hydrateProject(updated));
      const notification = await db.insert('notifications', {
        userId: target.id,
        message: `You were added to project "${project.name}".`,
        projectId: project.id,
        read: false,
      });
      emitToUser(target.id, 'notification:new', notification);

      return res.status(200).json({ project: hydrateProject(updated) });
    } catch (err) {
      return next(err);
    }
  }
);

// DELETE /api/projects/:id/members/:userId — remove a member (owner only)
router.delete('/:id/members/:userId', requireAuth, async (req, res, next) => {
  try {
    const project = db.findById('projects', req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });
    if (project.ownerId !== req.user.id) {
      return res.status(403).json({ error: 'Only the project owner can remove members.' });
    }
    const targetId = Number(req.params.userId);
    if (targetId === project.ownerId) {
      return res.status(400).json({ error: 'The owner cannot be removed from their own project.' });
    }
    const updated = await db.update('projects', project.id, {
      memberIds: project.memberIds.filter((id) => id !== targetId),
    });
    return res.json({ project: hydrateProject(updated) });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.isMember = isMember;
