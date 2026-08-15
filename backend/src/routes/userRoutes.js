/**
 * userRoutes.js — lightweight user directory used by the frontend for
 * "assign to" and "add member" pickers. No profile-editing in this app
 * (out of scope for a project-management tool per the PDF spec).
 */
const express = require('express');
const db = require('../utils/jsonDb');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function sanitize(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

// GET /api/users — any authenticated user can see the directory
router.get('/', requireAuth, (req, res) => {
  const users = db.findAll('users').map(sanitize);
  return res.json({ count: users.length, users });
});

module.exports = router;
