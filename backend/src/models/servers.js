const { getDb, isUuid, unwrap, UNIQUE_VIOLATION } = require('../db/supabase');
const { ApiError } = require('../utils/errors');
const { generateInviteCode } = require('../utils/inviteCode');

function servers() {
  return getDb().from('servers');
}

async function generateUniqueInviteCode() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateInviteCode();
    const row = unwrap(await servers().select('id').eq('invite_code', code).maybeSingle());
    if (!row) return code;
  }
  throw new Error('failed to generate a unique invite code');
}

// Creates the server, adds `ownerId` as owner and `botId` (if given) as a
// member — atomically, via the create_server() SQL function.
async function createServer({ name, ownerId, iconUrl, botId }) {
  const inviteCode = await generateUniqueInviteCode();
  const { data, error } = await getDb().rpc('create_server', {
    p_name: name,
    p_owner_id: ownerId,
    p_icon_url: iconUrl || null,
    p_invite_code: inviteCode,
    p_bot_id: botId || null,
  });
  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      throw new ApiError(500, 'invite code collision, retry', 'INTERNAL_ERROR');
    }
    throw error;
  }
  return data;
}

async function getById(serverId) {
  if (!isUuid(serverId)) return null;
  return unwrap(await servers().select().eq('id', serverId).maybeSingle());
}

async function findByInviteCode(code) {
  return unwrap(await servers().select().eq('invite_code', code).maybeSingle());
}

async function listForUser(userId) {
  if (!isUuid(userId)) return [];
  const rows = unwrap(
    await getDb().from('server_members').select('role, servers(*)').eq('user_id', userId)
  );
  return rows
    .filter((r) => r.servers)
    .map((r) => ({ ...r.servers, my_role: r.role }))
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
}

async function regenerateInviteCode(serverId) {
  if (!isUuid(serverId)) throw new ApiError(404, 'server not found', 'NOT_FOUND');

  for (let attempt = 0; attempt < 10; attempt++) {
    const { data, error } = await servers()
      .update({ invite_code: generateInviteCode() })
      .eq('id', serverId)
      .select()
      .maybeSingle();

    if (error) {
      if (error.code === UNIQUE_VIOLATION) continue; // code collision, try another
      throw error;
    }
    if (!data) throw new ApiError(404, 'server not found', 'NOT_FOUND');
    return data;
  }
  throw new Error('failed to generate a unique invite code');
}

module.exports = { createServer, getById, findByInviteCode, listForUser, regenerateInviteCode };
