const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { requireServerMember, requireServerOwner } = require('../middleware/serverMembership');
const serversModel = require('../models/servers');
const serverMembers = require('../models/serverMembers');
const channelsModel = require('../models/channels');
const usersModel = require('../models/users');
const bot = require('../bot');
const { serializeDoc } = require('../utils/serialize');
const { ApiError } = require('../utils/errors');

const router = express.Router();
router.use(requireAuth);

// POST /api/servers
router.post('/', async (req, res, next) => {
  try {
    const { name, icon_url } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 1 || name.length > 100) {
      return res.status(400).json({ message: 'name must be 1-100 characters', code: 'INVALID_NAME' });
    }

    const botId = bot.BOT_ENABLED ? await bot.ensureBotUser() : null;
    const server = await serversModel.createServer({
      name: name.trim(),
      ownerId: req.user.id,
      iconUrl: icon_url || null,
      botId,
    });
    res.status(201).json(serializeDoc(server));
  } catch (err) {
    next(err);
  }
});

// GET /api/servers
router.get('/', async (req, res, next) => {
  try {
    const servers = await serversModel.listForUser(req.user.id);
    res.json(servers.map(serializeDoc));
  } catch (err) {
    next(err);
  }
});

// GET /api/servers/:serverId
router.get('/:serverId', requireServerMember, async (req, res, next) => {
  try {
    const server = await serversModel.getById(req.params.serverId);
    if (!server) {
      return res.status(404).json({ message: 'server not found', code: 'NOT_FOUND' });
    }

    const channels = await channelsModel.listByServer(req.params.serverId);
    const members = await serverMembers.listMembers(req.params.serverId);
    const memberProfiles = await Promise.all(
      members.map(async (m) => {
        const u = await usersModel.findById(m.userId);
        if (!u) return null;
        return serializeDoc({
          id: u.id,
          username: u.username,
          avatar_url: u.avatar_url,
          status: u.status,
          role: m.role,
          joined_at: m.joined_at,
        });
      })
    );

    res.json({
      ...serializeDoc(server),
      channels: channels.map(serializeDoc),
      members: memberProfiles.filter(Boolean),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/servers/join
router.post('/join', async (req, res, next) => {
  try {
    const { invite_code } = req.body || {};
    if (typeof invite_code !== 'string' || invite_code.trim().length === 0) {
      return res.status(400).json({ message: 'invite_code is required', code: 'INVALID_INVITE_CODE' });
    }

    const server = await serversModel.findByInviteCode(invite_code.trim().toUpperCase());
    if (!server) {
      return res.status(404).json({ message: 'invalid invite code', code: 'INVITE_NOT_FOUND' });
    }

    const existing = await serverMembers.getMember(server.id, req.user.id);
    if (existing) {
      return res.status(409).json({ message: 'already a member of this server', code: 'ALREADY_MEMBER' });
    }

    await serverMembers.addMember(server.id, req.user.id, 'member');
    res.status(201).json(serializeDoc(server));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/servers/:serverId/leave
router.delete('/:serverId/leave', requireServerMember, async (req, res, next) => {
  try {
    if (req.membership.role === 'owner') {
      return res.status(400).json({ message: 'owner cannot leave the server', code: 'OWNER_CANNOT_LEAVE' });
    }
    await serverMembers.removeMember(req.params.serverId, req.user.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// POST /api/servers/:serverId/invite
router.post('/:serverId/invite', requireServerMember, requireServerOwner, async (req, res, next) => {
  try {
    const server = await serversModel.regenerateInviteCode(req.params.serverId);
    res.json(serializeDoc(server));
  } catch (err) {
    if (err instanceof ApiError) return res.status(err.status).json({ message: err.message, code: err.code });
    next(err);
  }
});

// POST /api/servers/:serverId/channels
router.post('/:serverId/channels', requireServerMember, requireServerOwner, async (req, res, next) => {
  try {
    const { name } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 1 || name.length > 100) {
      return res.status(400).json({ message: 'name must be 1-100 characters', code: 'INVALID_NAME' });
    }
    const channel = await channelsModel.create({ serverId: req.params.serverId, name: name.trim() });
    res.status(201).json(serializeDoc(channel));
  } catch (err) {
    next(err);
  }
});

// GET /api/servers/:serverId/channels
router.get('/:serverId/channels', requireServerMember, async (req, res, next) => {
  try {
    const channels = await channelsModel.listByServer(req.params.serverId);
    res.json(channels.map(serializeDoc));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
