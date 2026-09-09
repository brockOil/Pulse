const { getDb, admin } = require('../db/firestore');

// Stored as a subcollection servers/{serverId}/members/{userId}, with userId
// duplicated onto the doc so a collectionGroup query can find "servers this
// user belongs to" without knowing the server id up front.
function membersCol(serverId) {
  return getDb().collection('servers').doc(serverId).collection('members');
}

async function addMember(serverId, userId, role = 'member') {
  await membersCol(serverId).doc(userId).set({
    userId,
    serverId,
    role,
    joined_at: admin.firestore.Timestamp.now(),
  });
}

async function getMember(serverId, userId) {
  const doc = await membersCol(serverId).doc(userId).get();
  if (!doc.exists) return null;
  return doc.data();
}

async function removeMember(serverId, userId) {
  await membersCol(serverId).doc(userId).delete();
}

async function listMembers(serverId) {
  const snap = await membersCol(serverId).get();
  return snap.docs.map((d) => d.data());
}

async function listServerIdsForUser(userId) {
  const snap = await getDb().collectionGroup('members').where('userId', '==', userId).get();
  return snap.docs.map((d) => d.data().serverId);
}

module.exports = { addMember, getMember, removeMember, listMembers, listServerIdsForUser };
