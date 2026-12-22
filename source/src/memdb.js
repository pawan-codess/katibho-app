/* A stand-in for the server's database, kept in browser storage, so the whole
   invite → approve → sync flow can be tried in one browser with no server.
   It answers exactly the statements server.js sends (tested against SQLite). */
function kbMemDB(read, write) {
  const T = () => { const d = read() || {}; for (const k of ['trips', 'owners', 'ops', 'invites', 'reqs', 'vault', 'hits']) d[k] = d[k] || (k === 'ops' ? [] : {}); d.seq = d.seq || 0; return d };
  const Q = {
    'SELECT n,until FROM hits WHERE k=?': (d, [k]) => d.hits[k] || null,
    'INSERT OR REPLACE INTO hits(k,n,until) VALUES(?,?,?)': (d, [k, n, until]) => { d.hits[k] = { n, until }; return 1 },
    'DELETE FROM hits WHERE until<?': (d, [now]) => { let n = 0; for (const k in d.hits) if (d.hits[k].until < now) { delete d.hits[k]; n++ } return n },
    'UPDATE hits SET n=n+1 WHERE k=?': (d, [k]) => { if (d.hits[k]) d.hits[k].n++; return 1 },
    'SELECT hash FROM owners WHERE trip=?': (d, [trip]) => d.owners[trip] ? { hash: d.owners[trip] } : null,
    'INSERT OR IGNORE INTO owners(trip,hash) VALUES(?,?)': (d, [trip, hash]) => { if (d.owners[trip]) return 0; d.owners[trip] = hash; return 1 },
    'SELECT * FROM trips WHERE id=?': (d, [id]) => d.trips[id] ? { id, ...d.trips[id] } : null,
    'INSERT INTO trips(id,token_hash,created) VALUES(?,?,?)': (d, [id, token_hash, created]) => { d.trips[id] = { token_hash, created }; return 1 },
    'INSERT OR IGNORE INTO ops(trip,id,blob,at) VALUES(?,?,?,?)': (d, [trip, id, blob, at]) => { if (d.ops.some(o => o.trip === trip && o.id === id)) return 0; d.ops.push({ seq: ++d.seq, trip, id, blob, at }); return 1 },
    'SELECT seq,id,blob FROM ops WHERE trip=? AND seq>? ORDER BY seq LIMIT 500': (d, [trip, after]) => d.ops.filter(o => o.trip === trip && o.seq > after).slice(0, 500).map(({ seq, id, blob }) => ({ seq, id, blob })),
    'DELETE FROM invites WHERE trip=?': (d, [trip]) => { let n = 0; for (const c in d.invites) if (d.invites[c].trip === trip) { delete d.invites[c]; n++ } return n },
    'SELECT code FROM invites WHERE code=? AND expires>?': (d, [code, now]) => d.invites[code] && d.invites[code].expires > now ? { code } : null,
    'INSERT OR REPLACE INTO invites(code,trip,title,owner,expires) VALUES(?,?,?,?,?)': (d, [code, trip, title, owner, expires]) => { d.invites[code] = { trip, title, owner, expires }; return 1 },
    'SELECT code,expires FROM invites WHERE trip=? AND expires>?': (d, [trip, now]) => { for (const c in d.invites) { const i = d.invites[c]; if (i.trip === trip && i.expires > now) return { code: c, expires: i.expires } } return null },
    "SELECT id,name,pub,at FROM reqs WHERE trip=? AND status='wait' ORDER BY at": (d, [trip]) => Object.entries(d.reqs).filter(([, r]) => r.trip === trip && r.status === 'wait').sort((a, b) => a[1].at - b[1].at).map(([id, r]) => ({ id, name: r.name, pub: r.pub, at: r.at })),
    "UPDATE reqs SET status=?, wrapped=? WHERE id=? AND trip=? AND status='wait'": (d, [status, wrapped, id, trip]) => { const r = d.reqs[id]; if (!r || r.trip !== trip || r.status !== 'wait') return 0; r.status = status; r.wrapped = wrapped; return 1 },
    'SELECT * FROM invites WHERE code=? AND expires>?': (d, [code, now]) => d.invites[code] && d.invites[code].expires > now ? { code, ...d.invites[code] } : null,
    "SELECT COUNT(*) AS c FROM reqs WHERE trip=? AND status='wait'": (d, [trip]) => ({ c: Object.values(d.reqs).filter(r => r.trip === trip && r.status === 'wait').length }),
    'INSERT OR IGNORE INTO reqs(id,trip,name,pub,status,at) VALUES(?,?,?,?,?,?)': (d, [id, trip, name, pub, status, at]) => { if (d.reqs[id]) return 0; d.reqs[id] = { trip, name, pub, status, at, wrapped: null }; return 1 },
    'SELECT trip,status,wrapped FROM reqs WHERE id=?': (d, [id]) => d.reqs[id] ? { trip: d.reqs[id].trip, status: d.reqs[id].status, wrapped: d.reqs[id].wrapped } : null,
    "DELETE FROM reqs WHERE id=? AND status='wait'": (d, [id]) => { if (d.reqs[id] && d.reqs[id].status === 'wait') { delete d.reqs[id]; return 1 } return 0 },
    'SELECT blob,at FROM vault WHERE id=?': (d, [id]) => d.vault[id] ? { blob: d.vault[id].blob, at: d.vault[id].at } : null,
    'SELECT key_hash,at FROM vault WHERE id=?': (d, [id]) => d.vault[id] ? { key_hash: d.vault[id].key_hash, at: d.vault[id].at } : null,
    'INSERT OR IGNORE INTO vault(id,key_hash,blob,at) VALUES(?,?,?,?)': (d, [id, key_hash, blob, at]) => { if (d.vault[id]) return 0; d.vault[id] = { key_hash, blob, at }; return 1 },
    'UPDATE vault SET blob=?, at=? WHERE id=? AND at=?': (d, [blob, at, id, old]) => { const v = d.vault[id]; if (!v || v.at !== old) return 0; v.blob = blob; v.at = at; return 1 }
  };
  return {
    prepare(sql) {
      const f = Q[sql]; if (!f) throw new Error('memdb: unknown statement ' + sql);
      const go = args => { const d = T(), r = f(d, args); if (!sql.startsWith('SELECT')) write(d); return r };
      return {
        bind: (...a) => ({
          first: async () => { const r = go(a); return Array.isArray(r) ? (r[0] || null) : (typeof r === 'object' ? r : null) },
          all: async () => { const r = go(a); return { results: Array.isArray(r) ? r : (r && typeof r === 'object' ? [r] : []) } },
          run: async () => { const r = go(a); return { meta: { changes: typeof r === 'number' ? r : (r ? 1 : 0) } } }
        })
      };
    }
  };
}
