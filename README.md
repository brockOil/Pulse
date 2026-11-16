# Pulse

A Discord/Slack-style mobile messaging app MVP: React Native (Expo) + Node/Express/Socket.io + Supabase (Postgres).

## Project layout

```
backend/   Express + Socket.io API server, Supabase data layer
mobile/    Expo React Native app
```

## Backend setup

The backend uses Supabase (Postgres) via `@supabase/supabase-js`.

1. Create a project at supabase.com.
2. In the dashboard open SQL Editor, paste the contents of `backend/supabase/schema.sql`, and run it.
3. Project Settings -> API: copy the project URL and the `service_role` key.
4. Then:
```
cd backend
npm install
copy .env.example .env      # set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
npm run dev                  # API + Socket.io server on :3000 (nodemon)
```

The `service_role` key bypasses Row Level Security and must stay server-side only.

REST API is under `http://localhost:3000/api`, Socket.io on the same port/host.

### Bot (@bot mention) — Gemini API

A bot user responds when mentioned with `@bot` in a channel, using the Gemini API.
Set `GEMINI_API_KEY` in `backend/.env` (get one from Google AI Studio). Without a key,
everything else works normally — mentions are detected and the failure is logged and
swallowed, it just won't produce a reply. Model defaults to `gemini-2.5-flash`
(`GEMINI_MODEL` env var to change it).

## Mobile setup

```
cd mobile
npm install
npx expo start
```

Then open in Expo Go (scan the QR code) or an emulator.

**Important — API/Socket URL config**: `mobile/src/config/env.js` reads `app.json`'s
`expo.extra.apiUrl` / `extra.socketUrl` (defaults to `http://localhost:3000`).
`localhost` only resolves to the host machine from an iOS simulator or a web build.

- **Physical device / Expo Go**: set `extra.apiUrl` / `extra.socketUrl` in `mobile/app.json`
  to your machine's LAN IP, e.g. `http://192.168.1.23:3000`.
- **Android emulator**: use `http://10.0.2.2:3000`.
- Or override per-run without editing app.json:
  `EXPO_PUBLIC_API_URL=http://192.168.1.23:3000/api EXPO_PUBLIC_SOCKET_URL=http://192.168.1.23:3000 npx expo start`

Make sure your phone/emulator and the backend host are on the same network, and that
Windows Firewall allows inbound connections to port 3000 if testing from a physical device.

## Trying it out (two users, one server, one channel)

1. Register two accounts (e.g. on two devices/simulators, or two Expo Go sessions).
2. User A: "Create Server" -> creates a server and becomes owner, gets an invite code.
3. User A: opens the server -> "New Channel" -> creates e.g. `#general`.
4. User A: taps "Invite" to share the invite code (or read it off the server list).
5. User B: "Join Server" -> enters the invite code.
6. Both users open `#general` and exchange messages in real time, including typing
   indicators. Backgrounding/foregrounding the app or toggling network should
   reconnect gracefully and re-sync any missed messages.

## What's been verified

- Full REST API (auth, servers, channels, messages, users) tested end-to-end against
  a Firestore emulator (pre-Supabase migration) via scripted HTTP calls — registration with
  unique-username/email enforcement,
  server/channel creation, invite-code join, ownership/membership enforcement,
  cursor-based message pagination, edit/delete ownership checks, and error paths.
- Socket.io contract (connection auth, channel rooms, message broadcast including
  sender, typing broadcast excluding sender, presence online/offline, forbidden-channel
  rejection) verified with a two-client integration test against the same emulator.
- Reconnection flow verified by simulating a disconnect, having a message arrive while
  offline, then reconnecting and confirming both the REST gap-fill and the live socket
  broadcast resume correctly.
- Bot mention detection, database-backed bot user auto-membership, and graceful
  failure handling verified end-to-end. The actual Gemini reply generation is
  untested pending a `GEMINI_API_KEY` — everything up to that call is confirmed
  working, and a missing/invalid key fails safely without affecting normal messaging.
- The Expo app was bundled (`expo export`) to confirm all screens/contexts compile and
  resolve with no build errors. Interactive UI testing on a physical device/emulator
  was not performed in this environment (none was available) — please click through the
  flow above once you have a device/emulator connected.
- The Supabase data layer replaced Firestore after the checks above and has not been re-verified yet; re-run the flows against a real Supabase project.

## Out of scope for this MVP

Voice/video, threads/replies/reactions, file attachments, push notifications, roles
beyond owner/member, DMs — per the original spec.
