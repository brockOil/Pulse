// Firestore Timestamp fields need converting to ISO strings for JSON responses
// (mirrors what the pg driver used to hand back for TIMESTAMPTZ columns).
function toISO(value) {
  if (value && typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  return value ?? null;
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
