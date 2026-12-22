# How KatiBho fits together

## The picture

```
   Phone A (the app, a PWA)                            Phone B
  ┌───────────────────────────────┐                ┌─────────────────┐
  │ index.html: screens + logic   │  QR codes or a │ same app        │
  │ localStorage: trips, keys,    │◀──────────────▶│                 │
  │   My money (never uploaded)   │  file, offline │                 │
  │ sw.js: offline copy of app    │                └────────┬────────┘
  └──────────────┬────────────────┘                         │
                 │ HTTPS: only encrypted, signed entries    │
                 ▼                                          ▼
        ┌──────────────────────────────────────────────────────┐
        │ Cloudflare Worker "katibho" (worker/src/index.js)     │
        │   /api/...  → sync server (server.js)                 │
        │   anything else → the files in public/                │
        └──────────────────────────┬───────────────────────────┘
                                   ▼
        ┌──────────────────────────────────────────────────────┐
        │ D1 database "katibho" (SQLite):                      │
        │ trips, ops, invites, reqs, owners, vault, hits       │
        └──────────────────────────────────────────────────────┘
```

## The app (PWA)

- `source/build.mjs` joins the files in `source/src/` into one `public/index.html`:
  - `core.js`: storage, keys and encryption, replaying the entry log into a trip, the money maths
  - `sync.js`: talking to the server, joining, backups, QR and file sync
  - `ui.js`: every screen. `SC.<name>` returns a screen's HTML.
  - `act.js`: taps (`data-a` → `A.<name>`), forms (`data-f` → `FM.<name>`) and start-up
  - `demo.js`: the on-this-phone demo trip
  - `app.css` and two small QR libraries
- `go(screen)` moves between screens, and `render()` redraws.
- The build stamps a version (`BUILD`) from a hash of the code. The same stamp names the
  offline cache in `public/sw.js`, so phones notice a new version. The app checks for one
  each time it comes to the front, and reloads into it when nobody is typing.
- Installs on iPhone and Android from the browser (manifest + icons). On iPhone,
  `public/splash/*.png` are the launch pictures, one per screen size, and the in-page
  loading screen (`#splash`) matches them.

## Storage on the phone

Everything lives in `localStorage` under `kb2:p:<slot>`. The slot is normally `a`; the
hidden test server mode can make "pretend phones" with other slots. It holds:

- `me`: name, signing keys and recovery code
- `trips`: per trip, the trip key, the server pass, and the list of signed entries (`recs`)
  plus which ones haven't been uploaded yet (`up`)
- `money`: the private My money pockets. These never leave the phone except inside the
  encrypted backup.

iPhone can wipe a web app's storage, so the app asks for persistent storage, reminds the
person to save their recovery code, and backs up to the server (see below).

## Entries: a signed log

A trip isn't stored as a table of expenses. It's a log of small entries ("ops"): `trip`
(name, dates, settings), `mem` (owner adds a member), `prof` (a member's own profile),
`exp` (add or edit an expense or payment), `del`, `rm` (remove a member). Each entry
carries an id, a time and its author, and is **signed** with the author's ECDSA P-256 key.

`replay()` in core.js rebuilds the trip from the log every time. It ignores entries with
a bad signature, entries from people who aren't members, and edits to someone else's
expense unless they come from the owner. Because the log only grows and every entry has a
unique id, entries can arrive twice, late, or in any order (server, QR, file) and the
result is the same. `source/test/sync.test.mjs` checks exactly this.

## Encryption

- Each trip has a random AES-GCM key that only members' phones hold. Every entry is
  encrypted with it before upload, so the server stores scrambled data. It can't read
  amounts, names inside entries, bank details or QR codes.
- **Joining:** the join code only lets someone *ask*. The asker's phone makes a one-time
  ECDH key pair. When the owner taps **Let in**, the owner's phone seals the trip key for
  that one key and sends it through the server.
- **Server passes:** members prove they're in a trip with a shared trip token, and only
  the owner holds a second owner pass. The server stores only hashes of both.
- **Backup ("vault"):** the recovery code (KATI-XXXX-XXXX-XXXX) is stretched with PBKDF2
  into a key that encrypts the whole phone state (keys, trips, My money). That goes to
  `/api/vault/<id>`. Two copies with the same code, such as Safari and the Home Screen
  app, merge instead of overwriting each other. A backup file is the same thing, saved
  on the phone.
- **Demo trips** (`t.demo`) are never uploaded, never in a backup, and can't get a code.

## Sync

- When online, `syncTrip()` uploads entries listed in `up` and downloads new ones after
  the last sequence number it saw (`seq`). Uploading the same entry twice is harmless:
  the server keeps one per id.
- Offline, two phones show and scan QR codes (`frames()` splits the encrypted trip into
  parts), or send a small file. Both go through the same `ingest()` as server sync.

## Server (Cloudflare Worker + D1)

- `source/src/server.js` is the whole API (`kbHandle`). The build wraps it into
  `worker/src/index.js`, which creates the tables the first time and otherwise serves
  `public/`.
- `source/src/memdb.js` is an in-browser copy of the same SQL, used by the hidden "test
  server" mode. Its statements must match server.js word for word.
- Tables (`worker/schema.sql`):
  - `trips`: id and token hash
  - `ops`: encrypted entries
  - `owners`: owner pass hash
  - `invites`: code, trip title, owner's first name, expiry. This and `reqs` are the only plain text.
  - `reqs`: join requests, with the asker's name
  - `vault`: encrypted backups
  - `hits`: short-lived rate-limit counters
- Limits on sizes and on how fast codes can be guessed are in `KB_LIMITS` at the top of
  server.js.
