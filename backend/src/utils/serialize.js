// Normalizes timestamptz values from Postgres (e.g. "2026-01-01T00:00:00.123456+00:00")
// to ISO strings with a trailing Z for JSON responses.
function toISO(value) {
  if (value == null) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

const TIMESTAMP_FIELDS = ['created_at', 'joined_at', 'edited_at'];

function serializeDoc(obj) {
  if (!obj) return obj;
  const out = { ...obj };
  for (const field of TIMESTAMP_FIELDS) {
    if (field in out) out[field] = toISO(out[field]);
  }
  return out;
}

module.exports = { toISO, serializeDoc };
