const { getDb, admin } = require('../db/firestore');

function channelsCol() {
  return getDb().collection('channels');
}

function toChannel(doc) {
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function create({ serverId, name }) {
  const ref = channelsCol().doc();
  await ref.set({
    server_id: serverId,
    name,
    type: 'text',
    position: 0,
    created_at: admin.firestore.Timestamp.now(),
  });
  const snap = await ref.get();
  return toChannel(snap);
}

async function getById(channelId) {
  const snap = await channelsCol().doc(channelId).get();
  return toChannel(snap);
}

async function listByServer(serverId) {
  const snap = await channelsCol()
    .where('server_id', '==', serverId)
    .orderBy('position', 'asc')
    .orderBy('created_at', 'asc')
    .get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

module.exports = { create, getById, listByServer };
