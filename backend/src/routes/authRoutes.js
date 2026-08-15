/**
 * authRoutes.js — registration, login, and current-user endpoints.
 */
const express = require('express');
const db = require('../utils/jsonDb');
const { hashPassword, comparePassword, signToken } = require('../utils/authUtils');
const { requireAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

function sanitize(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

router.post(
  '/register',
  validate({ name: 'required', email: 'required|email', password: 'required|min:6' }),
  async (req, res, next) => {
    try {
      const { name, email, password } = req.body;
      const existing = db.findOne('users', (u) => u.email.toLowerCase() === email.toLowerCase());
      if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });

      const passwordHash = await hashPassword(password);
      const user = await db.insert('users', { name, email: email.toLowerCase(), passwordHash });

      const token = signToken({ id: user.id, email: user.email });
      return res.status(201).json({ user: sanitize(user), token });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/login',
  validate({ email: 'required|email', password: 'required' }),
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const user = db.findOne('users', (u) => u.email.toLowerCase() === email.toLowerCase());
      if (!user) return res.status(401).json({ error: 'Invalid email or password.' });

      const valid = await comparePassword(password, user.passwordHash);
      if (!valid) return res.status(401).json({ error: 'Invalid email or password.' });

      const token = signToken({ id: user.id, email: user.email });
      return res.json({ user: sanitize(user), token });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/me', requireAuth, (req, res) => {
  const user = db.findById('users', req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  return res.json({ user: sanitize(user) });
});

module.exports = router;
