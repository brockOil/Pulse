const { Server } = require('socket.io');
const { verifyToken } = require('../utils/jwt');
const messagesModel = require('../models/messages');
const channelsModel = require('../models/channels');
const usersModel = require('../models/users');
const serverMembers = require('../models/serverMembers');
const onlineRegistry = require('./onlineRegistry');
const bot = require('../bot');
const { toISO } = require('../utils/serialize');

async function getUserServerIds(userId) {
  return serverMembers.listServerIdsForUser(userId);
}

async function isChannelMember(channelId, userId) {
  const channel = await channelsModel.getById(channelId);
  if (!channel) return null;
  const member = await serverMembers.getMember(channel.server_id, userId);
  return member ? channel : null;
}

function initSockets(server, corsOrigin) {
  const io = new Server(server, {
    cors: { origin: corsOrigin === '*' ? true : corsOrigin?.split(','), credentials: true },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) throw new Error('missing token');
      const payload = verifyToken(token);
      socket.user = { id: payload.userId, username: payload.username };
      next();
    } catch (err) {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { id: userId, username } = socket.user;

    // Register all listeners synchronously, before any await, so events emitted
    // immediately after connect can never race ahead of listener registration.

    socket.on('channel:join', async ({ channelId } = {}) => {
      try {
        if (!channelId) {
          return socket.emit('error', { message: 'channelId is required', code: 'INVALID_PAYLOAD' });
        }
        const membership = await isChannelMember(channelId, userId);
        if (!membership) {
          return socket.emit('error', { message: 'not a member of this channel', code: 'FORBIDDEN' });
        }
        socket.join(`channel:${channelId}`);
      } catch (err) {
        socket.emit('error', { message: 'failed to join channel', code: 'INTERNAL_ERROR' });
      }
    });

    socket.on('channel:leave', ({ channelId } = {}) => {
      if (!channelId) return;
      socket.leave(`channel:${channelId}`);
    });

    socket.on('message:send', async ({ channelId, content } = {}) => {
      try {
        if (!channelId || typeof content !== 'string' || content.trim().length === 0 || content.length > 4000) {
          return socket.emit('error', { message: 'invalid message payload', code: 'INVALID_PAYLOAD' });
        }
        const membership = await isChannelMember(channelId, userId);
        if (!membership) {
          return socket.emit('error', { message: 'not a member of this channel', code: 'FORBIDDEN' });
        }

        const message = await messagesModel.createMessage({ channelId, userId, username, content: content.trim() });

        io.to(`channel:${channelId}`).emit('message:new', {
          id: message.id,
          channelId: message.channel_id,
          userId: message.user_id,
          username: message.username,
          content: message.content,
          created_at: toISO(message.created_at),
        });

        bot.handleMentionIfAny({ io, channelId, senderId: userId, content: message.content });
      } catch (err) {
        console.error('message:send failed', err);
        socket.emit('error', { message: 'failed to send message', code: 'INTERNAL_ERROR' });
      }
    });

    socket.on('typing:start', ({ channelId } = {}) => {
      if (!channelId) return;
      socket.to(`channel:${channelId}`).emit('typing:update', { channelId, userId, username, isTyping: true });
    });

    socket.on('typing:stop', ({ channelId } = {}) => {
      if (!channelId) return;
      socket.to(`channel:${channelId}`).emit('typing:update', { channelId, userId, username, isTyping: false });
    });

    socket.on('presence:heartbeat', () => {
      // no-op TTL refresh for MVP; presence is tracked by socket connection lifetime
    });

    socket.on('disconnect', async () => {
      try {
        const { wentOffline } = onlineRegistry.removeSocket(userId, socket.id);
        if (wentOffline) {
          await usersModel.setStatus(userId, 'offline');
          const serverIds = await getUserServerIds(userId);
          serverIds.forEach((serverId) => {
            io.to(`server:${serverId}`).emit('presence:update', { userId, status: 'offline' });
          });
        }
      } catch (err) {
        console.error('disconnect cleanup failed', err);
      }
    });

    // Async setup (join per-server presence rooms, flip status online) runs after
    // all listeners above are already registered.
    (async () => {
      try {
        const serverIds = await getUserServerIds(userId);
        serverIds.forEach((serverId) => socket.join(`server:${serverId}`));

        const { justCameOnline } = onlineRegistry.addSocket(userId, socket.id);
        if (justCameOnline) {
          await usersModel.setStatus(userId, 'online');
          serverIds.forEach((serverId) => {
            io.to(`server:${serverId}`).emit('presence:update', { userId, status: 'online' });
          });
        }
      } catch (err) {
        console.error('connection setup failed', err);
      }
    })();
  });

  return io;
}

module.exports = { initSockets };
