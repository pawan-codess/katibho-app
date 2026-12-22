/* Test helpers: the real server code backed by SQLite, and a local web server for the app.
   Run directly to try the app on this computer: node test/devserver.mjs [port] */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { DatabaseSync } from 'node:sqlite';
const root = new URL('../../', import.meta.url).pathname;
const ctx = vm.createContext({ crypto, Response, Request, URL, TextEncoder, console });
vm.runInContext(fs.readFileSync(root + 'source/src/server.js', 'utf8') + ';' + fs.readFileSync(root + 'source/src/memdb.js', 'utf8') + ';globalThis.H={kbHandle,kbMemDB}', ctx);
export const { kbHandle, kbMemDB } = ctx.H;
/* a D1-shaped wrapper around an in-memory SQLite database with the real schema */
export function sqliteDB() {
  const s = new DatabaseSync(':memory:'); s.exec(fs.readFileSync(root + 'worker/schema.sql', 'utf8'));
  return { prepare: q => { const st = s.prepare(q); return { bind: (...a) => ({ first: async () => st.get(...a) ?? null, all: async () => ({ results: st.all(...a) }), run: async () => { const r = st.run(...a); return { meta: { changes: Number(r.changes) } } } }) } } };
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export function serve(port = 8787) {
  const DB = sqliteDB(), dir = root + 'public';
  return new Promise(ok => { const srv = http.createServer(async (req, res) => {
    if (req.url.startsWith('/api')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await kbHandle(new Request('http://localhost' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { DB });
      res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
    }
    let f = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  }).listen(port, () => ok(srv)) });
}
if (process.argv[1] === new URL(import.meta.url).pathname) serve(+process.argv[2] || 8787).then(() => console.log('KatiBho on http://localhost:' + (+process.argv[2] || 8787)));
