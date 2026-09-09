const express = require('express');
const usersModel = require('../models/users');
const { requireAuth } = require('../middleware/auth');
const { serializeDoc } = require('../utils/serialize');
const { ApiError } = require('../utils/errors');

const router = express.Router();
router.use(requireAuth);

const USERNAME_RE = /^[a-zA-Z0-9_]{3,32}$/;

// GET /api/users/:userId - public profile
router.get('/:userId', async (req, res, next) => {
  try {
    const user = await usersModel.findById(req.params.userId);
    if (!user) {
      return res.status(404).json({ message: 'user not found', code: 'NOT_FOUND' });
    }
    res.json(serializeDoc({
      id: user.id,
      username: user.username,
      avatar_url: user.avatar_url,
      status: user.status,
      created_at: user.created_at,
    }));
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/me
router.patch('/me', async (req, res, next) => {
  try {
    const { username, avatar_url } = req.body || {};
    const fields = {};

    if (username !== undefined) {
      if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
        return res.status(400).json({ message: 'username must be 3-32 alphanumeric/underscore characters', code: 'INVALID_USERNAME' });
      }
      fields.username = username;
    }
    if (avatar_url !== undefined) {
      if (avatar_url !== null && (typeof avatar_url !== 'string' || avatar_url.length > 2048)) {
        return res.status(400).json({ message: 'invalid avatar_url', code: 'INVALID_AVATAR_URL' });
      }
      fields.avatar_url = avatar_url;
    }

    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ message: 'no fields to update', code: 'NO_FIELDS' });
    }

    const updated = await usersModel.updateUser(req.user.id, fields);
    res.json(serializeDoc({
      id: updated.id,
      username: updated.username,
      email: updated.email,
      avatar_url: updated.avatar_url,
      status: updated.status,
      created_at: updated.created_at,
    }));
  } catch (err) {
    if (err instanceof ApiError) return res.status(err.status).json({ message: err.message, code: err.code });
    next(err);
  }
});

module.exports = router;
