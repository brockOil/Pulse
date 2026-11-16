const { getDb, isUuid, unwrap } = require('../db/supabase');

function channels() {
  return getDb().from('channels');
}

async function create({ serverId, name }) {
  return unwrap(await channels().insert({ server_id: serverId, name }).select().single());
}

async function getById(channelId) {
  if (!isUuid(channelId)) return null;
  return unwrap(await channels().select().eq('id', channelId).maybeSingle());
}

async function listByServer(serverId) {
  return unwrap(
    await channels()
      .select()
      .eq('server_id', serverId)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true })
  );
}

module.exports = { create, getById, listByServer };
