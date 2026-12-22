# KatiBho

KatiBho ("कति भो?", "how much was it?") is an expense splitter for trips and treks in
Nepal. One person starts a trip, friends join with a code, and the owner lets each person
in. Everyone adds what they paid, in rupees, and KatiBho works out who pays whom. It also
works for one person tracking their own spending, and each person has a private "My money"
pocket that only they can see.

It works fully offline on a trek. Phones sync with each other by QR code or a file when
there's no signal, and with the server when there is.

**Live:** https://katibho.pawandahal422.workers.dev

To see it with sample data, tap **Load demo trip**. It makes "Demo Annapurna Trek" (you plus
three pretend friends, ten expenses) on that phone only. It never syncs, and **Delete it**
removes it.

## What's in this folder

| Folder | What it is |
|---|---|
| `source/src/` | All the app and server code. **The only place to edit code.** |
| `source/build.mjs` | Builds `public/index.html`, `public/sw.js` and `worker/src/index.js` from `source/src/`. |
| `source/test/` | The tests, plus a small local server for trying the app by hand. |
| `public/` | The app as phones get it: one HTML file, the offline cache script, icons, manifest and iPhone launch pictures (`splash/`). |
| `worker/` | The sync server (a Cloudflare Worker) and its database tables (`schema.sql`). |
| `wrangler.toml` | Cloudflare settings: which database, and what to serve. |

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the pieces fit.

## Run it on your computer

You need Node 22 or later. There are no packages to install for the app itself. The
browser test also needs Playwright with Chromium:

```bash
npm i -g playwright
```

```bash
npx playwright install chromium
```

To build and try the app:

```bash
node source/build.mjs
```

```bash
node --no-warnings source/test/devserver.mjs
```

Then open http://localhost:8787. That's the app with a local sync server, so you can open
it in two browser windows (one normal, one private) and try invites and sync. Its data is
kept in memory and goes away when you stop it.

## Run the tests

```bash
npm test
```

That builds the app, then runs all three test sets. They must all pass before any commit
that touches code.

- `source/test/server.test.mjs`: the sync server's rules (who can upload, invites,
  approvals, backups, limits).
- `source/test/sync.test.mjs`: pretend phones adding, editing and deleting offline, then
  syncing in every order, to prove nothing is lost or counted twice.
- `source/test/e2e.mjs`: several phones going through the whole app in a real browser
  (Chromium, through Playwright). Screenshots go to `/tmp/katibho-shots`. To run it against
  the live site, set `KB_URL=https://katibho.pawandahal422.workers.dev/`, but that leaves
  test trips in the live database, so avoid it.

## Deploy

The app runs on Cloudflare Workers with a D1 database. To deploy your own copy, create a
D1 database, put its ID in `wrangler.toml` in place of `your-d1-database-id`, and run:

```bash
npx wrangler deploy
```
