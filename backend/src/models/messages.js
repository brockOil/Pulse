const { getDb, isUuid, unwrap } = require('../db/supabase');

function messages() {
  return getDb().from('messages');
}

async function createMessage({ channelId, userId, username, content }) {
  return unwrap(
    await messages()
      .insert({ channel_id: channelId, user_id: userId, username, content })
      .select()
      .single()
  );
}

async function getMessageById(messageId) {
  if (!isUuid(messageId)) return null;
  return unwrap(await messages().select().eq('id', messageId).maybeSingle());
}

// Cursor-based pagination, newest-first. `before` is a message id; results are
// strictly older than that message, using (created_at, id) as the cursor so
// ties at the same timestamp still page deterministically.
async function getMessages({ channelId, before, limit }) {
  let query = messages()
    .select()
    .eq('channel_id', channelId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (before) {
    const cursor = await getMessageById(before);
    if (!cursor) return [];
    const ts = cursor.created_at;
    query = query.or(`created_at.lt."${ts}",and(created_at.eq."${ts}",id.lt.${cursor.id})`);
  }

  return unwrap(await query.limit(limit));
}

async function editMessage({ messageId, userId, content }) {
  if (!isUuid(messageId)) return null;
  return unwrap(
    await messages()
      .update({ content, edited_at: new Date().toISOString() })
      .eq('id', messageId)
      .eq('user_id', userId)
      .select()
      .maybeSingle()
  );
}

async function deleteMessage({ messageId, userId }) {
  if (!isUuid(messageId)) return null;
  const row = unwrap(
    await messages().delete().eq('id', messageId).eq('user_id', userId).select('id, channel_id').maybeSingle()
  );
  return row ? { id: row.id, channel_id: row.channel_id } : null;
}

module.exports = { createMessage, getMessageById, getMessages, editMessage, deleteMessage };
