# Pulse — Handoff

Discord/Slack-style mobile messaging app MVP. React Native (Expo) frontend,
Node/Express/Socket.io backend, Supabase (Postgres) data layer.

Status: the data layer was migrated from Firestore to **Supabase (Postgres)**.
The migrated code has not been run against a real Supabase project yet. Prior
verification below was done against the Firestore emulator before the migration.

## Layout

```
backend/   Express + Socket.io API server, Supabase data layer
mobile/    Expo React Native app
```

## Setup

1. Create a Supabase project and run `backend/supabase/schema.sql` in the SQL Editor.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`
   (see `.env.example`). Delete any leftover Firebase vars.
3. `cd backend && npm install && npm run dev`.

The old Firebase service-account key that was in `.env` is a live secret;
delete it and consider rotating it.

## Stack

- **Backend**: Express 4, Socket.io 4, `@supabase/supabase-js` (Postgres), `bcryptjs` for password hashing, `jsonwebtoken` for auth, `dotenv`.
  Dev via `nodemon`. No test framework/tests are wired up (`npm test` doesn't
  exist) — everything called "verified" below was checked via ad hoc scripted
  HTTP/socket calls during development, not a committed test suite.
- **Mobile**: Expo ~51, React Native 0.74.5, React Navigation (native-stack),
  `axios` for REST, `socket.io-client`, `@react-native-async-storage` for
  token persistence.
- **Bot**: `@bot` mention handler calls the Gemini API (`gemini-2.5-flash` by
  default) directly via `fetch`, no SDK dependency.

## Running it

### Backend

See Setup above.

### Bot (@bot mention)

Set `GEMINI_API_KEY` in `backend/.env` (currently empty — bot mention
detection works but reply generation has never actually been exercised
against the live Gemini API). Model configurable via `GEMINI_MODEL`.

### Mobile

```
cd mobile
npm install
npx expo start
```
`mobile/src/config/env.js` resolves the API/socket URL from `app.json`'s
`expo.extra.apiUrl` / `extra.socketUrl` (currently both `localhost:3000`),
overridable via `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_SOCKET_URL` env vars.
`localhost` only resolves to the host from an iOS simulator or web build —
physical devices need the LAN IP, Android emulator needs `10.0.2.2`.

## Architecture

### Backend (`backend/src`)

- `app.js` — Express app: CORS, JSON body parsing, mounts routes under
  `/api/{auth,servers,channels,messages,users}`, `/health`, 404 + error
  handlers.
- `index.js` — entrypoint, wires the HTTP server + `initSockets`.
- `db/supabase.js` — Supabase client init (`getDb`) plus `unwrap`/`isUuid` helpers.
- `routes/` — `auth.js` (register/login/me), `servers.js` (CRUD, join by
  invite code, leave, regenerate invite, per-server channel create/list),
  `channels.js` (get, paginated messages, REST fallback send),
  `messages.js` (edit/delete, ownership-checked), `users.js`.
- `models/` — one file per table: `users.js`, `servers.js`,
  `channels.js`, `messages.js`, `serverMembers.js`.
- `middleware/` — `auth.js` (JWT `requireAuth`), `serverMembership.js`
  (`requireServerMember`/`requireServerOwner`), `channelMembership.js`.
- `sockets/index.js` — Socket.io: JWT handshake auth, `channel:join/leave`,
  `message:send` (mirrors the REST send + triggers bot), `typing:start/stop`,
  presence online/offline broadcast to `server:{id}` rooms on
  connect/disconnect (tracked via `sockets/onlineRegistry.js`, a ref-counted
  map so multi-device/multi-tab per user only flips presence on the
  first-connect/last-disconnect edge).
- `bot/index.js` — lazily creates/reuses a database-backed `bot` user
  (random unused password hash, can never log in), detects `@bot` mentions
  via regex, pulls last 20 channel messages as context, calls Gemini
  `generateContent`, broadcasts the reply as a normal `message:new`. Fully
  fire-and-forget: any failure (including missing API key) is logged and
  swallowed, never breaks normal messaging.
- `utils/` — `jwt.js` (sign/verify), `errors.js` (`ApiError`), `serialize.js`
  (timestamptz → ISO string normalization for JSON responses),
  `inviteCode.js` (random invite code generator).

### Data model (Supabase / Postgres, see `backend/supabase/schema.sql`)

- `users`: `id uuid, username (unique), email (unique), password_hash, avatar_url, status, created_at`.
- `servers`: `id, name, owner_id, icon_url, invite_code (unique), created_at`.
- `server_members`: PK `(server_id, user_id)`, `role`, `joined_at`.
- `channels`: `id, server_id, name, type, position, created_at`.
- `messages`: `id, channel_id, user_id, username, content, created_at, edited_at`.
  Pagination is cursor-based, newest-first, on `(created_at desc, id desc)`.
- `create_server()` SQL function creates the server and its owner (and bot)
  memberships atomically.

Uniqueness is enforced by unique constraints (violations map to 409s). RLS is
enabled on every table with no policies: the mobile app never talks to
Supabase directly, only the backend does via the service-role key, which
bypasses RLS. Real access control is the JWT + membership middleware.

### Mobile (`mobile/src`)

- `api/` — `client.js` (axios instance, base URL from `config/env.js`, likely
  attaches the JWT), `auth.js`, `servers.js`, `messages.js`.
- `context/AuthContext.js` — token/user state, persisted via AsyncStorage;
  gates `AppNavigator` between auth stack and app stack.
- `context/SocketContext.js` — Socket.io client lifecycle, scoped inside the
  authenticated app stack only.
- `navigation/AppNavigator.js` — two stacks: `AuthStack` (Login, Register) and
  `AppStack` (ServerList → ChannelList → ChannelView), swapped based on
  `AuthContext` token presence. Dark theme (`#1E1F22` background) throughout.
- `screens/` — `LoginScreen`, `RegisterScreen`, `ServerListScreen`,
  `ChannelListScreen`, `ChannelViewScreen`.
- `components/` — `CreateServerModal`, `JoinServerModal`, `MessageBubble`,
  `TypingIndicator`.

### Socket.io event contract

Client → server: `channel:join { channelId }`, `channel:leave { channelId }`,
`message:send { channelId, content }`, `typing:start/stop { channelId }`,
`presence:heartbeat` (currently a no-op — presence is tracked purely by
socket connection lifetime, not a TTL).

Server → client: `message:new`, `message:updated`, `message:deleted`,
`typing:update { channelId, userId, username, isTyping }`,
`presence:update { userId, status }` (broadcast to `server:{id}` rooms, not
per-channel), `error { message, code }`.

Auth is via `socket.handshake.auth.token` (same JWT as REST), verified in a
connection middleware before any listeners are registered — listener
registration happens synchronously on connect, before the async per-server
room-join step, specifically to avoid a race where an event could arrive
before listeners exist.

## What's been verified (against the old Firestore emulator, pre-migration)

- Full REST API tested end-to-end: registration with unique username/email
  enforcement, server/channel creation, invite-code join, ownership/
  membership enforcement, cursor-based message pagination, edit/delete
  ownership checks, error paths.
- Socket.io contract verified with a two-client integration test: connection
  auth, channel rooms, message broadcast (including to sender), typing
  broadcast (excluding sender), presence online/offline, forbidden-channel
  rejection.
- Reconnection flow: simulated disconnect, message arrives while offline,
  reconnect confirms both REST gap-fill and live socket resume work.
- Bot mention detection, bot auto-membership, and graceful
  failure handling verified end-to-end. Actual Gemini reply generation is
  **still untested** — no `GEMINI_API_KEY` has been exercised against the
  live API.
- Mobile app bundles cleanly (`expo export`, all screens/contexts resolve).
  **No interactive UI testing has been done on a device/emulator** — no
  device was available in the dev environment. This is the single biggest
  gap: click through the two-user flow in the README once a device/simulator
  is available.
- Not yet tested against a real Supabase project.

## Out of scope for this MVP

Voice/video, threads/replies/reactions, file attachments, push
notifications, roles beyond owner/member, DMs.

## Open items / suggested next steps

1. Run the schema on a Supabase project and re-verify the REST and socket flows.
2. Do a real interactive pass through the two-user flow on a device/emulator
   — this has never been done.
3. Exercise the bot with a real `GEMINI_API_KEY` at least once.
4. Set `JWT_SECRET` to something other than the `change-me-in-production`
   placeholder before any non-local deployment.
5. Initialize git (`git init`) and commit — there's currently no version
   control on this project at all. `backend/.gitignore` already excludes
   `.env`, `node_modules/`, `.tools/`, `*.log`, and `server.pid`, so the live
   credentials in `.env` won't get committed by default — just don't
   `git add -f` it.
