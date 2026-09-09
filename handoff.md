# Pulse — Handoff

Discord/Slack-style mobile messaging app MVP. React Native (Expo) frontend,
Node/Express/Socket.io backend, Firestore data layer.

Status as of 2026-09-09: backend and mobile app are feature-complete for the
MVP scope and were verified end-to-end against a **local Firestore emulator**.
The project has since been pointed at a **real Firebase project** for the
first time and is currently blocked there (see "Current blocker" below).
There is no git repository initialized in this directory yet — nothing here
is under version control.

## Layout

```
backend/   Express + Socket.io API server, Firestore data layer
mobile/    Expo React Native app
.tools/    Portable JRE (jdk-21...jre) used to run the Firestore emulator locally
```

## Current blocker (read this first)

`backend/.env` is currently configured for a **real** Firebase project,
`FIREBASE_PROJECT_ID=pulse-dev-sam`, with a real service-account key pasted
into `FIREBASE_SERVICE_ACCOUNT_JSON` (the emulator line is commented out).
The last run (`backend/server_stderr.log`) failed with:

1. `PERMISSION_DENIED: Cloud Firestore API has not been used in project
   pulse-dev-sam before or it is disabled` — the Firestore API was disabled
   for that project.
2. After that, a second `NOT_FOUND` gRPC error — consistent with the project
   not actually having a Firestore **database** created yet (enabling the API
   isn't enough; a database instance must be created in Native mode via the
   Firebase console or `gcloud firestore databases create`).

Next step to unblock: either (a) go to the Firebase console for
`pulse-dev-sam`, enable the Firestore API, create a Firestore database in
Native mode, then deploy indexes/rules (see README step 4), or (b) switch
`backend/.env` back to the local emulator (`FIRESTORE_EMULATOR_HOST=localhost:8080`,
comment out `FIREBASE_SERVICE_ACCOUNT_JSON`) which is known-good — that's what
all prior verification below ran against. The backend process is not
currently running (`server.pid` / port 3000 checked, nothing listening).

`backend/.env` contains a live private key — do not commit it, and treat the
value already in that file as a secret that may need rotating if this repo is
ever pushed anywhere.

## Stack

- **Backend**: Express 4, Socket.io 4, `firebase-admin` (Firestore, no other
  DB), `bcryptjs` for password hashing, `jsonwebtoken` for auth, `dotenv`.
  Dev via `nodemon`. No test framework/tests are wired up (`npm test` doesn't
  exist) — everything called "verified" below was checked via ad hoc scripted
  HTTP/socket calls during development, not a committed test suite.
- **Mobile**: Expo ~51, React Native 0.74.5, React Navigation (native-stack),
  `axios` for REST, `socket.io-client`, `@react-native-async-storage` for
  token persistence.
- **Bot**: `@bot` mention handler calls the Gemini API (`gemini-2.5-flash` by
  default) directly via `fetch`, no SDK dependency.

## Running it

### Backend — Option A: local Firestore emulator (known-good path)

```
cd backend
npm install
copy .env.example .env
npm run emulators     # needs a JRE; .tools/jdk-21.0.12.1+1-jre already extracted here
```
Second terminal:
```
cd backend
npm run dev            # API + Socket.io on :3000
```
To point at the already-extracted portable JRE instead of installing one:
```powershell
$env:JAVA_HOME = "C:\Users\Sameer\Documents\Pulse\.tools\jdk-21.0.12.1+1-jre"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
```
Emulator data is in-memory only, resets on stop.

### Backend — Option B: real Firebase project

See "Current blocker" above — this path is not currently working for
`pulse-dev-sam`. Once a real project is properly set up: set
`FIREBASE_PROJECT_ID` + `FIREBASE_SERVICE_ACCOUNT_JSON` in `.env`, remove
`FIRESTORE_EMULATOR_HOST`, then
`npx firebase deploy --only firestore:indexes,firestore:rules --project <id>`
before `npm run dev`. Composite indexes (`backend/firestore.indexes.json`)
are required for channel listing and message pagination.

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
- `db/firestore.js` — Firestore client init (`getDb`, re-exports `admin`).
- `routes/` — `auth.js` (register/login/me), `servers.js` (CRUD, join by
  invite code, leave, regenerate invite, per-server channel create/list),
  `channels.js` (get, paginated messages, REST fallback send),
  `messages.js` (edit/delete, ownership-checked), `users.js`.
- `models/` — one file per Firestore collection: `users.js`, `servers.js`,
  `channels.js`, `messages.js`, `serverMembers.js`.
- `middleware/` — `auth.js` (JWT `requireAuth`), `serverMembership.js`
  (`requireServerMember`/`requireServerOwner`), `channelMembership.js`.
- `sockets/index.js` — Socket.io: JWT handshake auth, `channel:join/leave`,
  `message:send` (mirrors the REST send + triggers bot), `typing:start/stop`,
  presence online/offline broadcast to `server:{id}` rooms on
  connect/disconnect (tracked via `sockets/onlineRegistry.js`, a ref-counted
  map so multi-device/multi-tab per user only flips presence on the
  first-connect/last-disconnect edge).
- `bot/index.js` — lazily creates/reuses a Firestore-backed `bot` user
  (random unused password hash, can never log in), detects `@bot` mentions
  via regex, pulls last 20 channel messages as context, calls Gemini
  `generateContent`, broadcasts the reply as a normal `message:new`. Fully
  fire-and-forget: any failure (including missing API key) is logged and
  swallowed, never breaks normal messaging.
- `utils/` — `jwt.js` (sign/verify), `errors.js` (`ApiError`), `serialize.js`
  (Firestore `Timestamp` → ISO string conversion for JSON responses),
  `inviteCode.js` (random invite code generator).

### Data model (Firestore, no SQL DB)

- `users/{id}` — `username, email, password_hash, avatar_url, status, created_at`.
- `usernames/{username}` and `emails/{email}` — reservation docs
  (`{ userId }`) used inside a transaction at registration to enforce
  uniqueness atomically (Firestore has no unique-constraint primitive).
- `servers/{id}` — `name, owner_id, icon_url, invite_code, created_at`.
- `servers/{id}/members/{userId}` — subcollection, `{ userId, serverId, role,
  joined_at }`; `userId` is duplicated onto the doc so a `collectionGroup`
  query (`listServerIdsForUser`) can find all servers a user belongs to
  without knowing server IDs up front.
- `invite_codes/{code}` — `{ serverId }`, reserved atomically alongside
  server creation/invite regeneration.
- `channels/{id}` — `server_id, name, type: 'text', position, created_at`.
- `messages/{id}` — `channel_id, user_id, username, content, created_at,
  edited_at`. Pagination is cursor-based, newest-first, ordered by
  `(created_at desc, __name__ desc)` so ties at the same timestamp still page
  deterministically.

`firestore.rules` denies all direct client read/write (`allow read, write: if
false`) — the mobile app never talks to Firestore directly, everything goes
through the backend's `firebase-admin` SDK, which bypasses rules entirely.
This is a safety net, not the primary access control (that's the JWT +
membership middleware in the backend).

`firestore.indexes.json` defines the two composite indexes actually needed
(`channels` by `server_id, position, created_at`; `messages` by `channel_id,
created_at desc, __name__ desc`) plus a `members` collectionGroup field
override for the `userId` query.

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

## What's been verified (against the local emulator)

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
- Bot mention detection, Firestore-backed bot auto-membership, and graceful
  failure handling verified end-to-end. Actual Gemini reply generation is
  **still untested** — no `GEMINI_API_KEY` has been exercised against the
  live API.
- Mobile app bundles cleanly (`expo export`, all screens/contexts resolve).
  **No interactive UI testing has been done on a device/emulator** — no
  device was available in the dev environment. This is the single biggest
  gap: click through the two-user flow in the README once a device/simulator
  is available.
- Never tested against a real (non-emulator) Firebase project until the
  current session, which hit the blocker described above.

## Out of scope for this MVP

Voice/video, threads/replies/reactions, file attachments, push
notifications, roles beyond owner/member, DMs.

## Open items / suggested next steps

1. Resolve the Firestore blocker on `pulse-dev-sam` (or revert `.env` to the
   emulator) and confirm the backend boots cleanly against it.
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
