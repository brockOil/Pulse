const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const usersModel = require('../models/users');
const messagesModel = require('../models/messages');
const realtime = require('../realtime/broadcast');

// The bot is a planned feature and is off by default. Set BOT_ENABLED=true to
// turn on @bot replies and auto-adding the bot user to new servers.
const BOT_ENABLED = process.env.BOT_ENABLED === 'true';
const BOT_USERNAME = process.env.BOT_USERNAME || 'bot';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const MENTION_RE = /(^|\s)@bot\b/i;
const HISTORY_LIMIT = 20;

let botUserId = null;

async function ensureBotUser() {
  if (botUserId) return botUserId;

  const existing = await usersModel.findByUsername(BOT_USERNAME);
  if (existing) {
    botUserId = existing.id;
    return botUserId;
  }

  // Bot never logs in via password; store an unguessable, unused hash.
  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  const user = await usersModel.createUser({
    username: BOT_USERNAME,
    email: `${BOT_USERNAME}@pulse.local`,
    passwordHash,
  });
  await usersModel.setStatus(user.id, 'online');
  botUserId = user.id;
  return botUserId;
}

function isMentioned(content) {
  return MENTION_RE.test(content);
}

async function generateReply(channelId) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set');
  }

  const history = await messagesModel.getMessages({ channelId, limit: HISTORY_LIMIT });
  const chronological = [...history].reverse();

  // Gemini has no 'system' role in `contents`; system prompts go in a separate field,
  // and turns alternate 'user' / 'model' instead of 'user' / 'assistant'.
  const contents = chronological.map((m) => ({
    role: m.user_id === botUserId ? 'model' : 'user',
    parts: [{ text: `${m.username}: ${m.content}` }],
  }));

  const res = await fetch(
    `${GEMINI_BASE_URL}/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text:
              'You are a helpful assistant participating in a group chat channel. ' +
              'Keep replies concise and conversational. You were just mentioned with @bot.',
          }],
        },
        contents,
        generationConfig: { temperature: 0.7 },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini request failed: ${res.status} ${await res.text().catch(() => '')}`);
  }

  const data = await res.json();
  const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
  if (!reply) throw new Error('Gemini returned an empty response');
  return reply;
}

// Fire-and-forget: checks for an @bot mention and, if present, generates and
// broadcasts a reply. Never throws — failures are logged and swallowed so a
// down LLM endpoint can't break normal messaging.
async function handleMentionIfAny({ channelId, senderId, content }) {
  if (!BOT_ENABLED) return;
  try {
    const id = await ensureBotUser();
    if (senderId === id) return; // never respond to the bot's own messages
    if (!isMentioned(content)) return;

    const replyText = await generateReply(channelId);
    const message = await messagesModel.createMessage({
      channelId,
      userId: id,
      username: BOT_USERNAME,
      content: replyText,
    });

    await realtime.messageNew(message);
  } catch (err) {
    console.error('bot reply failed:', err.message);
  }
}

module.exports = { ensureBotUser, handleMentionIfAny, BOT_USERNAME, BOT_ENABLED };
