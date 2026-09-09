// Tracks which socket ids belong to each user, so presence only flips to
// 'offline' once the user's last socket disconnects (handles multiple devices/tabs).
const userSockets = new Map(); // userId -> Set<socketId>

function addSocket(userId, socketId) {
  if (!userSockets.has(userId)) userSockets.set(userId, new Set());
  const set = userSockets.get(userId);
  const wasOnline = set.size > 0;
  set.add(socketId);
  return { justCameOnline: !wasOnline };
}

function removeSocket(userId, socketId) {
  const set = userSockets.get(userId);
  if (!set) return { wentOffline: false };
  set.delete(socketId);
  if (set.size === 0) {
    userSockets.delete(userId);
    return { wentOffline: true };
  }
  return { wentOffline: false };
}

module.exports = { addSocket, removeSocket };
