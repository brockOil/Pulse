const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireChannelMember } = require('../middleware/channelMembership');
const channelsModel = require('../models/channels');
const messagesModel = require('../models/messages');
const bot = require('../bot');
const realtime = require('../realtime/broadcast');
const { runInBackground } = require('../utils/background');
const { serializeDoc } = require('../utils/serialize');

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

    // Publish before responding so other clients get it right away; the bot
    // reply (slow LLM call) runs after the response is sent.
    await realtime.messageNew(message);
    runInBackground(
      bot.handleMentionIfAny({ channelId: req.params.channelId, senderId: req.user.id, content: message.content })
    );

    res.status(201).json(serializeDoc(message));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
