const express = require('express');
const { requireAuth } = require('../middleware/auth');
const messagesModel = require('../models/messages');
const realtime = require('../realtime/broadcast');
const { serializeDoc } = require('../utils/serialize');

const router = express.Router();
router.use(requireAuth);

// PATCH /api/messages/:messageId
router.patch('/:messageId', async (req, res, next) => {
  try {
    const { content } = req.body || {};
    if (typeof content !== 'string' || content.trim().length === 0 || content.length > 4000) {
      return res.status(400).json({ message: 'content must be 1-4000 characters', code: 'INVALID_CONTENT' });
    }

    const message = await messagesModel.editMessage({
      messageId: req.params.messageId,
      userId: req.user.id,
      content: content.trim(),
    });
    if (!message) {
      return res.status(404).json({ message: 'message not found or not owned by you', code: 'NOT_FOUND' });
    }

    await realtime.messageUpdated(message);

    res.json(serializeDoc(message));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/messages/:messageId
router.delete('/:messageId', async (req, res, next) => {
  try {
    const deleted = await messagesModel.deleteMessage({ messageId: req.params.messageId, userId: req.user.id });
    if (!deleted) {
      return res.status(404).json({ message: 'message not found or not owned by you', code: 'NOT_FOUND' });
    }

    await realtime.messageDeleted(deleted);

    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
