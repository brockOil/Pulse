const { getDb, admin } = require('../db/firestore');

function messagesCol() {
  return getDb().collection('messages');
}

function toMessage(doc) {
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function createMessage({ channelId, userId, username, content }) {
  const ref = messagesCol().doc();
  await ref.set({
    channel_id: channelId,
    user_id: userId,
    username,
    content,
    created_at: admin.firestore.Timestamp.now(),
    edited_at: null,
  });
  const snap = await ref.get();
  return toMessage(snap);
}

async function getMessageById(messageId) {
  const snap = await messagesCol().doc(messageId).get();
  return toMessage(snap);
}

// Cursor-based pagination, newest-first. `before` is a message id; results are
// strictly older than that message, using (created_at, doc id) as the cursor
// so ties at the same timestamp still page deterministically.
async function getMessages({ channelId, before, limit }) {
  let query = messagesCol()
    .where('channel_id', '==', channelId)
    .orderBy('created_at', 'desc')
    .orderBy(admin.firestore.FieldPath.documentId(), 'desc');

  if (before) {
    const cursorSnap = await messagesCol().doc(before).get();
    if (!cursorSnap.exists) return [];
    query = query.startAfter(cursorSnap.data().created_at, cursorSnap.id);
  }

  const snap = await query.limit(limit).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function editMessage({ messageId, userId, content }) {
  const ref = messagesCol().doc(messageId);
  const snap = await ref.get();
  if (!snap.exists || snap.data().user_id !== userId) return null;

  const edited_at = admin.firestore.Timestamp.now();
  await ref.update({ content, edited_at });
  return { id: ref.id, ...snap.data(), content, edited_at };
}

async function deleteMessage({ messageId, userId }) {
  const ref = messagesCol().doc(messageId);
  const snap = await ref.get();
  if (!snap.exists || snap.data().user_id !== userId) return null;

  await ref.delete();
  return { id: ref.id, channel_id: snap.data().channel_id };
}

module.exports = { createMessage, getMessageById, getMessages, editMessage, deleteMessage };
