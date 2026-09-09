const express = require('express');
const bcrypt = require('bcryptjs');
const usersModel = require('../models/users');
const { signToken } = require('../utils/jwt');
const { requireAuth } = require('../middleware/auth');
const { serializeDoc } = require('../utils/serialize');
const { ApiError } = require('../utils/errors');

const router = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(row) {
  return serializeDoc({
    id: row.id,
    username: row.username,
    email: row.email,
    avatar_url: row.avatar_url,
    status: row.status,
    created_at: row.created_at,
  });
}

router.post('/register', async (req, res, next) => {
  try {
    const { username, email, password } = req.body || {};

    if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
      return res.status(400).json({ message: 'username must be 3-32 alphanumeric/underscore characters', code: 'INVALID_USERNAME' });
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email) || email.length > 255) {
      return res.status(400).json({ message: 'a valid email is required', code: 'INVALID_EMAIL' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: 'password must be 8-128 characters', code: 'INVALID_PASSWORD' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await usersModel.createUser({ username, email: email.toLowerCase(), passwordHash });

    const token = signToken(user);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (err) {
    if (err instanceof ApiError) return res.status(err.status).json({ message: err.message, code: err.code });
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'email and password are required', code: 'INVALID_CREDENTIALS' });
    }

    const user = await usersModel.findByEmail(email.toLowerCase());
    if (!user) {
      return res.status(401).json({ message: 'invalid email or password', code: 'INVALID_CREDENTIALS' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ message: 'invalid email or password', code: 'INVALID_CREDENTIALS' });
    }

    const token = signToken(user);
    res.json({ token, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await usersModel.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'user not found', code: 'NOT_FOUND' });
    }
    res.json(publicUser(user));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
