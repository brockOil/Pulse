const { toISO } = require('../utils/serialize');

// Stateless publish to Supabase Realtime over HTTP. Serverless functions can't
// hold a websocket open, so the backend pushes events through Realtime's REST
// broadcast endpoint and clients subscribe to the `channel:<id>` topic directly.
async function broadcast(topic, event, payload) {
  try {
    const res = await fetch(`${process.env.SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      },
      body: JSON.stringify({ messages: [{ topic, event, payload, private: false }] }),
    });
    if (!res.ok) {
      console.error(`broadcast ${event} failed: ${res.status} ${await res.text().catch(() => '')}`);
    }
  } catch (err) {
    console.error(`broadcast ${event} failed:`, err.message);
  }
}

function messageNew(message) {
  return broadcast(`channel:${message.channel_id}`, 'message:new', {
    id: message.id,
    channelId: message.channel_id,
    userId: message.user_id,
    username: message.username,
    content: message.content,
    created_at: toISO(message.created_at),
  });
}

function messageUpdated(message) {
  return broadcast(`channel:${message.channel_id}`, 'message:updated', {
    id: message.id,
    channelId: message.channel_id,
    content: message.content,
    edited_at: toISO(message.edited_at),
  });
}

function messageDeleted({ id, channel_id }) {
  return broadcast(`channel:${channel_id}`, 'message:deleted', { id, channelId: channel_id });
}

module.exports = { broadcast, messageNew, messageUpdated, messageDeleted };
