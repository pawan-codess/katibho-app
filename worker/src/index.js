/* KatiBho sync server. It only ever stores data that phones have already
   encrypted: trip entries, join requests and recovery backups. It cannot read
   expenses, names inside entries, bank details or keys.
   The same handler runs as a Cloudflare Worker (env.DB = D1, tables in
   worker/schema.sql) and, for the demo, inside the app against browser storage. */
const KB_LIMITS = { blob: 32768, opsPerPost: 300, pendingPerTrip: 20, vault: 262144, name: 40, pub: 2048, wrapped: 8192, inviteHours: [1, 168] };
const KB_CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L

async function kbHandle(request, env) {
  const db = env.DB, now = Date.now();
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Token,X-Owner,X-Key', 'Access-Control-Max-Age': '86400' };
  const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });
  const err = (m, s = 400) => out({ error: m }, s);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const url = new URL(request.url), p = url.pathname.replace(/^\/api/, '').split('/').filter(Boolean), M = request.method;
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const body = async () => { try { if (+(request.headers.get('Content-Length') || 0) > 2_000_000) return null; const t = await request.text(); if (t.length > 2_000_000) return null; return JSON.parse(t || '{}') } catch { return null } };
  const okId = s => typeof s === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(s);
  const str = (s, n) => typeof s === 'string' && s.length > 0 && s.length <= n;
  /* crude per-IP limit for the guessable parts (invite codes) */
  const limit = async (k, n, ms) => {
    const key = k + ':' + ip, r = await db.prepare('SELECT n,until FROM hits WHERE k=?').bind(key).first();
    if (!r || r.until < now) { await db.prepare('DELETE FROM hits WHERE until<?').bind(now).run(); await db.prepare('INSERT OR REPLACE INTO hits(k,n,until) VALUES(?,?,?)').bind(key, 1, now + ms).run(); return true }
    if (r.n >= n) return false;
    await db.prepare('UPDATE hits SET n=n+1 WHERE k=?').bind(key).run(); return true;
  };
  const trip = async id => okId(id) ? db.prepare('SELECT * FROM trips WHERE id=?').bind(id).first() : null;
  const authed = async id => { const t = await trip(id), tok = request.headers.get('X-Token') || ''; return t && tok && (await sha(tok)) === t.token_hash ? t : null };
  try {
    if (p[0] === 'ping') return out({ ok: true, v: 1, time: now });

    if (p[0] === 'trip' && p.length === 1 && M === 'POST') {
      const b = await body(), h64 = s => /^[0-9a-f]{64}$/.test(s || ''); if (!b || !okId(b.id) || !h64(b.tokenHash) || !h64(b.ownerHash)) return err('bad trip');
      if (!(await limit('trip', 60, 600e3))) return err('too many tries, wait 10 minutes', 429);
      const t = await trip(b.id);
      if (t && t.token_hash !== b.tokenHash) return err('taken', 409);
      if (!t) await db.prepare('INSERT INTO trips(id,token_hash,created) VALUES(?,?,?)').bind(b.id, b.tokenHash, now).run();
      /* the owner's own pass: members share the trip token, only the owner has this. Trips made before it existed get it on the owner's next sync */
      const o = await db.prepare('SELECT hash FROM owners WHERE trip=?').bind(b.id).first();
      if (!o) await db.prepare('INSERT OR IGNORE INTO owners(trip,hash) VALUES(?,?)').bind(b.id, b.ownerHash).run();
      else if (o.hash !== b.ownerHash) return err('not the owner', 403);
      return out({ ok: true });
    }

    if (p[0] === 'trip' && p[1]) {
      const id = p[1], t = await authed(id); if (!t) return err('not a member', 403);
      if (p[2] === 'invite' || p[2] === 'reqs') { /* only the owner makes codes and lets people in */
        const o = await db.prepare('SELECT hash FROM owners WHERE trip=?').bind(id).first(), k = request.headers.get('X-Owner') || '';
        if (!o || !k || (await sha(k)) !== o.hash) return err('only the trip owner can do that', 403);
      }
      if (p[2] === 'ops' && M === 'POST') {
        const b = await body(); if (!b || !Array.isArray(b.ops) || b.ops.length > KB_LIMITS.opsPerPost) return err('bad ops');
        let added = 0;
        if (!b.ops.every(o => o && okId(o.id) && str(o.blob, KB_LIMITS.blob))) return err('bad op'); /* check them all before saving any */
        for (const o of b.ops) {
          const r = await db.prepare('INSERT OR IGNORE INTO ops(trip,id,blob,at) VALUES(?,?,?,?)').bind(id, o.id, o.blob, now).run();
          added += (r.meta && r.meta.changes) || 0;
        }
        return out({ ok: true, added });
      }
      if (p[2] === 'ops' && M === 'GET') {
        const after = Math.max(0, parseInt(url.searchParams.get('after') || '0', 10) || 0);
        const r = await db.prepare('SELECT seq,id,blob FROM ops WHERE trip=? AND seq>? ORDER BY seq LIMIT 500').bind(id, after).all();
        const rows = r.results || [];
        return out({ ops: rows, last: rows.length ? rows[rows.length - 1].seq : after, more: rows.length === 500 });
      }
      if (p[2] === 'invite' && M === 'POST') {
        const b = await body(); if (!b || !str(b.title, 80) || !str(b.owner, KB_LIMITS.name)) return err('bad invite');
        const h = Math.min(KB_LIMITS.inviteHours[1], Math.max(KB_LIMITS.inviteHours[0], +b.hours || 48));
        await db.prepare('DELETE FROM invites WHERE trip=?').bind(id).run();
        let code = '';
        for (let tries = 0; tries < 8; tries++) {
          const r = crypto.getRandomValues(new Uint8Array(6)); code = [...r].map(x => KB_CODE_CHARS[x % KB_CODE_CHARS.length]).join('');
          const ex = await db.prepare('SELECT code FROM invites WHERE code=? AND expires>?').bind(code, now).first(); if (!ex) break;
        }
        await db.prepare('INSERT OR REPLACE INTO invites(code,trip,title,owner,expires) VALUES(?,?,?,?,?)').bind(code, id, b.title, b.owner, now + h * 3600e3).run();
        return out({ code, expires: now + h * 3600e3 });
      }
      if (p[2] === 'invite' && M === 'DELETE') { await db.prepare('DELETE FROM invites WHERE trip=?').bind(id).run(); return out({ ok: true }) }
      if (p[2] === 'invite' && M === 'GET') { const r = await db.prepare('SELECT code,expires FROM invites WHERE trip=? AND expires>?').bind(id, now).first(); return out(r || {}) }
      if (p[2] === 'reqs' && !p[3] && M === 'GET') {
        const r = await db.prepare(`SELECT id,name,pub,at FROM reqs WHERE trip=? AND status='wait' ORDER BY at`).bind(id).all();
        return out({ reqs: r.results || [] });
      }
      if (p[2] === 'reqs' && p[3] && M === 'POST') {
        const b = await body(); if (!b || !['ok', 'no'].includes(b.status)) return err('bad answer');
        if (b.status === 'ok' && !str(b.wrapped, KB_LIMITS.wrapped)) return err('missing key');
        const r = await db.prepare(`UPDATE reqs SET status=?, wrapped=? WHERE id=? AND trip=? AND status='wait'`).bind(b.status, b.status === 'ok' ? b.wrapped : null, p[3], id).run();
        return (r.meta && r.meta.changes) ? out({ ok: true }) : err('no such request', 404);
      }
      return err('not found', 404);
    }

    if (p[0] === 'invite' && p[1]) {
      const code = String(p[1]).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!(await limit('inv', 30, 600e3))) return err('too many tries, wait 10 minutes', 429);
      const inv = await db.prepare('SELECT * FROM invites WHERE code=? AND expires>?').bind(code, now).first();
      if (!inv) return err('code not found or expired', 404);
      if (!p[2] && M === 'GET') return out({ title: inv.title, owner: inv.owner, expires: inv.expires });
      if (p[2] === 'join' && M === 'POST') {
        const b = await body(); if (!b || !okId(b.reqId) || !str(b.name, KB_LIMITS.name) || !str(b.pub, KB_LIMITS.pub)) return err('bad request');
        const n = await db.prepare(`SELECT COUNT(*) AS c FROM reqs WHERE trip=? AND status='wait'`).bind(inv.trip).first();
        if (n && n.c >= KB_LIMITS.pendingPerTrip) return err('too many people waiting, ask the owner to clear them', 429);
        await db.prepare('INSERT OR IGNORE INTO reqs(id,trip,name,pub,status,at) VALUES(?,?,?,?,?,?)').bind(b.reqId, inv.trip, b.name, b.pub, 'wait', now).run();
        return out({ ok: true, trip: inv.trip });
      }
      return err('not found', 404);
    }

    if (p[0] === 'req' && okId(p[1]) && M === 'GET') {
      const r = await db.prepare('SELECT trip,status,wrapped FROM reqs WHERE id=?').bind(p[1]).first();
      return r ? out(r) : err('not found', 404);
    }
    if (p[0] === 'req' && okId(p[1]) && M === 'DELETE') {
      await db.prepare(`DELETE FROM reqs WHERE id=? AND status='wait'`).bind(p[1]).run(); return out({ ok: true });
    }

    if (p[0] === 'vault' && okId(p[1])) {
      if (M === 'GET') { if (!(await limit('vault', 30, 600e3))) return err('too many tries, wait 10 minutes', 429); const r = await db.prepare('SELECT blob,at FROM vault WHERE id=?').bind(p[1]).first(); return r ? out(r) : err('not found', 404) }
      if (M === 'PUT') {
        if (!(await limit('vaultput', 120, 600e3))) return err('too many tries, wait 10 minutes', 429);
        const b = await body(), k = request.headers.get('X-Key') || ''; if (!b || !str(b.blob, KB_LIMITS.vault) || k.length < 16) return err('bad backup');
        /* X-Prev: the backup this phone last saw. If another phone saved one since, refuse (409) so this phone merges it first */
        const kh = await sha(k), r = await db.prepare('SELECT key_hash,at FROM vault WHERE id=?').bind(p[1]).first(), prev = request.headers.get('X-Prev');
        if (r && r.key_hash !== kh) return err('wrong key', 403);
        const stale = () => out({ error: 'a newer backup is there', at: r ? r.at : 0 }, 409);
        if (prev !== null && (r ? String(r.at) !== prev : prev !== '0')) return stale();
        const at = Math.max(now, r ? r.at + 1 : 0);
        const res = r ? await db.prepare('UPDATE vault SET blob=?, at=? WHERE id=? AND at=?').bind(b.blob, at, p[1], r.at).run() : await db.prepare('INSERT OR IGNORE INTO vault(id,key_hash,blob,at) VALUES(?,?,?,?)').bind(p[1], kh, b.blob, at).run();
        if (!res.meta.changes) return stale();
        return out({ ok: true, at });
      }
    }
    return err('not found', 404);
  } catch (e) { return err('server error', 500) }
}

/* the database makes its own tables the first time, so setup needs no terminal */
const KB_TABLES = "CREATE TABLE IF NOT EXISTS trips(id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, created INTEGER NOT NULL);\nCREATE TABLE IF NOT EXISTS ops(seq INTEGER PRIMARY KEY AUTOINCREMENT, trip TEXT NOT NULL, id TEXT NOT NULL, blob TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE(trip,id));\nCREATE INDEX IF NOT EXISTS ops_trip ON ops(trip,seq);\nCREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY, trip TEXT NOT NULL, title TEXT NOT NULL, owner TEXT NOT NULL, expires INTEGER NOT NULL);\nCREATE INDEX IF NOT EXISTS invites_trip ON invites(trip);\nCREATE TABLE IF NOT EXISTS reqs(id TEXT PRIMARY KEY, trip TEXT NOT NULL, name TEXT NOT NULL, pub TEXT NOT NULL, status TEXT NOT NULL, wrapped TEXT, at INTEGER NOT NULL);\nCREATE INDEX IF NOT EXISTS reqs_trip ON reqs(trip,status);\nCREATE TABLE IF NOT EXISTS vault(id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, blob TEXT NOT NULL, at INTEGER NOT NULL);\nCREATE TABLE IF NOT EXISTS hits(k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);\nCREATE TABLE IF NOT EXISTS owners(trip TEXT PRIMARY KEY, hash TEXT NOT NULL);";
let tablesReady = null;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/api') return env.ASSETS.fetch(request);
    tablesReady = tablesReady || env.DB.exec(KB_TABLES).catch(e => { tablesReady = null; throw e });
    await tablesReady;
    return kbHandle(request, env);
  }
};
