# Pulse

A Discord/Slack-style mobile messaging app MVP: React Native (Expo) + Node/Express/Socket.io + Firestore.

## Project layout

```
backend/   Express + Socket.io API server, Firestore data layer
mobile/    Expo React Native app
```

## Backend setup

The backend uses Firestore (via `firebase-admin`) instead of a self-hosted database.
Two ways to run it:

### Option A — local Firestore emulator (no real Firebase project needed)

```
cd backend
npm install
copy .env.example .env      # defaults already point FIRESTORE_EMULATOR_HOST at the emulator
npm run emulators            # starts the Firestore emulator on :8080 (needs a JRE — see below)
```

In a second terminal:
```
cd backend
npm run dev                  # starts the API + Socket.io server on :3000 (nodemon)
```

The emulator needs a Java runtime. If you don't have one, download a portable JRE
(no admin rights needed) and point `JAVA_HOME`/`PATH` at it for the session, e.g.:
```
# PowerShell
$env:JAVA_HOME = "path\to\extracted\jre"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
```
Data in the emulator is in-memory and resets when it stops (add `--export-on-exit` /
`--import` flags to `firebase emulators:start` if you want it to persist across runs).

### Option B — real Firebase project

1. Create a Firebase project and enable Firestore.
2. Project Settings -> Service Accounts -> Generate new private key (downloads a JSON file).
3. In `backend/.env`, set:
   - `FIREBASE_PROJECT_ID` to your project ID
   - `FIREBASE_SERVICE_ACCOUNT_JSON` to the full contents of that JSON file, as one line
   - remove/comment out `FIRESTORE_EMULATOR_HOST`
4. Deploy the indexes and rules once: `npx firebase deploy --only firestore:indexes,firestore:rules --project <your-project-id>`
   (composite indexes are required for channel listing and message pagination —
   see `backend/firestore.indexes.json`).
5. `npm install && npm run dev`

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
  a **real running Firestore emulator** via scripted HTTP calls — registration with
  unique-username/email enforcement (Firestore transaction-based reservations),
  server/channel creation, invite-code join, ownership/membership enforcement,
  cursor-based message pagination, edit/delete ownership checks, and error paths.
- Socket.io contract (connection auth, channel rooms, message broadcast including
  sender, typing broadcast excluding sender, presence online/offline, forbidden-channel
  rejection) verified with a two-client integration test against the same emulator.
- Reconnection flow verified by simulating a disconnect, having a message arrive while
  offline, then reconnecting and confirming both the REST gap-fill and the live socket
  broadcast resume correctly.
- Bot mention detection, Firestore-backed bot user auto-membership, and graceful
  failure handling verified end-to-end. The actual Gemini reply generation is
  untested pending a `GEMINI_API_KEY` — everything up to that call is confirmed
  working, and a missing/invalid key fails safely without affecting normal messaging.
- The Expo app was bundled (`expo export`) to confirm all screens/contexts compile and
  resolve with no build errors. Interactive UI testing on a physical device/emulator
  was not performed in this environment (none was available) — please click through the
  flow above once you have a device/emulator connected.
- Not yet tested against a **real** (non-emulator) Firebase project — the emulator
  faithfully implements the same Firestore API, but production credentials, IAM,
  and network conditions are untested.

## Out of scope for this MVP

Voice/video, threads/replies/reactions, file attachments, push notifications, roles
beyond owner/member, DMs — per the original spec.
