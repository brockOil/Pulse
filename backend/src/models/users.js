const { getDb, isUuid, unwrap, UNIQUE_VIOLATION } = require('../db/supabase');
const { ApiError } = require('../utils/errors');

function users() {
  return getDb().from('users');
}

function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    avatar_url: row.avatar_url || null,
    status: row.status || 'offline',
    created_at: row.created_at,
  };
}

async function createUser({ username, email, passwordHash }) {
  const { data, error } = await users()
    .insert({ username, email, password_hash: passwordHash })
    .select()
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      throw new ApiError(409, 'username or email already in use', 'USER_EXISTS');
    }
    throw error;
  }
  return data;
}

async function findByUsername(username) {
  return unwrap(await users().select().eq('username', username).maybeSingle());
}

async function findByEmail(email) {
  return unwrap(await users().select().eq('email', email).maybeSingle());
}

async function findById(id) {
  if (!isUuid(id)) return null;
  return unwrap(await users().select().eq('id', id).maybeSingle());
}

async function isUsernameTaken(username, excludingUserId) {
  const row = unwrap(await users().select('id').eq('username', username).maybeSingle());
  if (!row) return false;
  if (excludingUserId && row.id === excludingUserId) return false;
  return true;
}

async function updateUser(userId, fields) {
  const patch = {};
  if (fields.username !== undefined) patch.username = fields.username;
  if (fields.avatar_url !== undefined) patch.avatar_url = fields.avatar_url;

  if (Object.keys(patch).length === 0) {
    const current = await findById(userId);
    if (!current) throw new ApiError(404, 'user not found', 'NOT_FOUND');
    return current;
  }

  if (!isUuid(userId)) throw new ApiError(404, 'user not found', 'NOT_FOUND');
  const { data, error } = await users().update(patch).eq('id', userId).select().maybeSingle();
  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      throw new ApiError(409, 'username already in use', 'USERNAME_TAKEN');
    }
    throw error;
  }
  if (!data) throw new ApiError(404, 'user not found', 'NOT_FOUND');
  return data;
}

async function setStatus(userId, status) {
  unwrap(await users().update({ status }).eq('id', userId));
}

module.exports = { createUser, findByUsername, findByEmail, findById, isUsernameTaken, updateUser, setStatus, toPublicUser };
