const { getDb, admin } = require('../db/firestore');
const { ApiError } = require('../utils/errors');
const { generateInviteCode } = require('../utils/inviteCode');
const serverMembers = require('./serverMembers');

function serversCol() {
  return getDb().collection('servers');
}
function inviteCodesCol() {
  return getDb().collection('invite_codes'); // invite_codes/{code} -> { serverId }
}

function toServer(doc) {
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function generateUniqueInviteCode() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateInviteCode();
    const snap = await inviteCodesCol().doc(code).get();
    if (!snap.exists) return code;
  }
  throw new Error('failed to generate a unique invite code');
}

// Creates the server, adds `ownerId` as owner and `botId` (if given) as a
// member, and reserves the invite code — all atomically.
async function createServer({ name, ownerId, iconUrl, botId }) {
  const db = getDb();
  const inviteCode = await generateUniqueInviteCode();
  const serverRef = serversCol().doc();
  const inviteCodeRef = inviteCodesCol().doc(inviteCode);

  await db.runTransaction(async (tx) => {
    const codeSnap = await tx.get(inviteCodeRef);
    if (codeSnap.exists) throw new ApiError(500, 'invite code collision, retry', 'INTERNAL_ERROR');

    const created_at = admin.firestore.Timestamp.now();
    tx.set(serverRef, {
      name,
      owner_id: ownerId,
      icon_url: iconUrl || null,
      invite_code: inviteCode,
      created_at,
    });
    tx.set(inviteCodeRef, { serverId: serverRef.id });

    const ownerMemberRef = serverRef.collection('members').doc(ownerId);
    tx.set(ownerMemberRef, { userId: ownerId, serverId: serverRef.id, role: 'owner', joined_at: created_at });

    if (botId) {
      const botMemberRef = serverRef.collection('members').doc(botId);
      tx.set(botMemberRef, { userId: botId, serverId: serverRef.id, role: 'member', joined_at: created_at });
    }
  });

  const snap = await serverRef.get();
  return toServer(snap);
}

async function getById(serverId) {
  const snap = await serversCol().doc(serverId).get();
  return toServer(snap);
}

async function findByInviteCode(code) {
  const codeSnap = await inviteCodesCol().doc(code).get();
  if (!codeSnap.exists) return null;
  return getById(codeSnap.data().serverId);
}

async function listForUser(userId) {
  const serverIds = await serverMembers.listServerIdsForUser(userId);
  if (serverIds.length === 0) return [];

  const servers = await Promise.all(
    serverIds.map(async (id) => {
      const [server, member] = await Promise.all([getById(id), serverMembers.getMember(id, userId)]);
      if (!server) return null;
      return { ...server, my_role: member?.role };
    })
  );
  return servers.filter(Boolean).sort((a, b) => a.created_at.toMillis() - b.created_at.toMillis());
}

async function regenerateInviteCode(serverId) {
  const db = getDb();
  const serverRef = serversCol().doc(serverId);
  const newCode = await generateUniqueInviteCode();
  const newCodeRef = inviteCodesCol().doc(newCode);

  await db.runTransaction(async (tx) => {
    const serverSnap = await tx.get(serverRef);
    if (!serverSnap.exists) throw new ApiError(404, 'server not found', 'NOT_FOUND');
    const oldCode = serverSnap.data().invite_code;

    tx.update(serverRef, { invite_code: newCode });
    tx.set(newCodeRef, { serverId });
    if (oldCode) tx.delete(inviteCodesCol().doc(oldCode));
  });

  return getById(serverId);
}

module.exports = { createServer, getById, findByInviteCode, listForUser, regenerateInviteCode };
