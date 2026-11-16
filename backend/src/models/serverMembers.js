const { getDb, isUuid, unwrap } = require('../db/supabase');

function members() {
  return getDb().from('server_members');
}

// Keeps the camelCase shape callers already use: { userId, serverId, role, joined_at }.
function toMember(row) {
  if (!row) return null;
  return { userId: row.user_id, serverId: row.server_id, role: row.role, joined_at: row.joined_at };
}

async function addMember(serverId, userId, role = 'member') {
  unwrap(
    await members().upsert(
      { server_id: serverId, user_id: userId, role, joined_at: new Date().toISOString() },
      { onConflict: 'server_id,user_id' }
    )
  );
}

async function getMember(serverId, userId) {
  if (!isUuid(serverId) || !isUuid(userId)) return null;
  const row = unwrap(await members().select().eq('server_id', serverId).eq('user_id', userId).maybeSingle());
  return toMember(row);
}

async function removeMember(serverId, userId) {
  unwrap(await members().delete().eq('server_id', serverId).eq('user_id', userId));
}

async function listMembers(serverId) {
  const rows = unwrap(await members().select().eq('server_id', serverId).order('joined_at', { ascending: true }));
  return rows.map(toMember);
}

async function listServerIdsForUser(userId) {
  const rows = unwrap(await members().select('server_id').eq('user_id', userId));
  return rows.map((r) => r.server_id);
}

module.exports = { addMember, getMember, removeMember, listMembers, listServerIdsForUser };
