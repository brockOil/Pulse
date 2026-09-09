const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireChannelMember } = require('../middleware/channelMembership');
const channelsModel = require('../models/channels');
const messagesModel = require('../models/messages');
const bot = require('../bot');
const { serializeDoc, toISO } = require('../utils/serialize');

const router = express.Router();
router.use(requireAuth);

// GET /api/channels/:channelId
router.get('/:channelId', requireChannelMember, async (req, res) => {
  res.json(serializeDoc(req.channel));
});

// GET /api/channels/:channelId/messages?before=<messageId>&limit=50
router.get('/:channelId/messages', requireChannelMember, async (req, res, next) => {
  try {
    const { before } = req.query;
    let limit = parseInt(req.query.limit, 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = 50;
    limit = Math.min(limit, 100);

    const messages = await messagesModel.getMessages({ channelId: req.params.channelId, before, limit });
    res.json(messages.map(serializeDoc));
  } catch (err) {
    next(err);
  }
});

// POST /api/channels/:channelId/messages (fallback REST send)
router.post('/:channelId/messages', requireChannelMember, async (req, res, next) => {
  try {
    const { content } = req.body || {};
    if (typeof content !== 'string' || content.trim().length === 0 || content.length > 4000) {
      return res.status(400).json({ message: 'content must be 1-4000 characters', code: 'INVALID_CONTENT' });
    }

    const message = await messagesModel.createMessage({
      channelId: req.params.channelId,
      userId: req.user.id,
      username: req.user.username,
      content: content.trim(),
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`channel:${req.params.channelId}`).emit('message:new', {
        id: message.id,
        channelId: message.channel_id,
        userId: message.user_id,
        username: message.username,
        content: message.content,
        created_at: toISO(message.created_at),
      });

      bot.handleMentionIfAny({ io, channelId: req.params.channelId, senderId: req.user.id, content: message.content });
    }

    res.status(201).json(serializeDoc(message));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
