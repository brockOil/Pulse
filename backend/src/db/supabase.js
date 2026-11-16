const { createClient } = require('@supabase/supabase-js');

let client;

// Server-side client using the service-role key (bypasses RLS). Never expose
// this key to the mobile app.
function getDb() {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  }

  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Ids are uuids; anything else can never match a row (and would make
// Postgres throw), so model lookups short-circuit to "not found".
function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

// Throws on a Supabase error, otherwise returns data.
function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

const UNIQUE_VIOLATION = '23505';

module.exports = { getDb, isUuid, unwrap, UNIQUE_VIOLATION };
