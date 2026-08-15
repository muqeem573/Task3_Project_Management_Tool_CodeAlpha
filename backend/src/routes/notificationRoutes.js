/**
 * notificationRoutes.js — persisted notification log (in addition to the
 * live Socket.io push) so a user can see what they missed while offline.
 * Real-time pushes are created inline in projectRoutes.js/taskRoutes.js via
 * emitToUser(); this file additionally persists a record for polling.
 */
const express = require('express');
const db = require('../utils/jsonDb');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/notifications — current user's notifications, newest first
router.get('/', requireAuth, (req, res, next) => {
  try {
    const notifications = db
      .findAll('notifications', (n) => n.userId === req.user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return res.json({ count: notifications.length, notifications });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/notifications/:id/read — mark one as read
router.put('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const notification = db.findById('notifications', req.params.id);
    if (!notification || notification.userId !== req.user.id) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    const updated = await db.update('notifications', notification.id, { read: true });
    return res.json({ notification: updated });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
