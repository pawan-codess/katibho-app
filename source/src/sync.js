/* ───────── writing entries ───────── */
async function addOp(t, k, d) {
  const o = JSON.stringify({ id: 'o' + rid(12), t: Math.max(Date.now(), lastT(t) + 1), by: S.me.id, k, d });
  t.recs.push({ o, s: await signStr(o) }); t.up = t.up || []; if (!t.demo) t.up.push(JSON.parse(o).id); t.ver = (t.ver || 0) + 1;
  save(); kick(t.id); return JSON.parse(o);
}
const lastT = t => t.recs.reduce((m, r) => { try { return Math.max(m, JSON.parse(r.o).t) } catch { return m } }, 0);
/* Accept entries from the server, a QR or a file: only if signed by a member's key */
async function ingest(t, recs) {
  const have = new Set(t.recs.map(r => JSON.parse(r.o).id)); let added = 0;
  let pend = [...(t.pend || []), ...recs].filter(r => { try { const o = JSON.parse(r.o); return o && o.id && !have.has(o.id) } catch { return false } });
  for (let pass = 0; pass < 4 && pend.length; pass++) {
    const keys = new Map(), v = view(t); keys.set(t.owner, t.ownerPk); for (const m of v.members) if (m.pk) keys.set(m.id, m.pk);
    pend.sort((a, b) => JSON.parse(a.o).t - JSON.parse(b.o).t);
    const next = [];
    for (const r of pend) {
      const o = JSON.parse(r.o); if (have.has(o.id)) continue;
      const pk = keys.get(o.by);
      if (!pk) { next.push(r); continue }
      if (!(await verifyStr(pk, r.o, r.s))) continue; /* forged or damaged: dropped */
      t.recs.push(r); have.add(o.id); added++;
      if (o.k === 'mem' && o.by === t.owner && o.d && o.d.pk) keys.set(o.d.id, o.d.pk); /* the owner's 'let in' carries the new member's key */
    }
    pend = next;
  }
  t.pend = pend.slice(-500); if (added) { t.ver = (t.ver || 0) + 1; save() }
  return added;
}

/* ───────── where the server is ───────── */
let apiState = { mode: 'none', base: '', checked: 0 }, memDb = null;
function demoDb() { if (!memDb) memDb = kbMemDB(() => { try { return JSON.parse(ls.get(DEMO_DB) || '{}') } catch { return {} } }, d => ls.set(DEMO_DB, JSON.stringify(d))); return memDb }
async function detectApi(force) {
  const want = CFG.server || 'auto';
  if (want === 'demo') { apiState = { mode: 'demo', base: 'demo', checked: Date.now() }; return apiState }
  if (want === 'off') { apiState = { mode: 'none', base: '', checked: Date.now() }; return apiState }
  if (!force && apiState.checked && Date.now() - apiState.checked < 60e3) return apiState;
  const bases = want === 'url' && CFG.url ? [CFG.url.replace(/\/+$/, '') + '/api'] : (/^https?:/.test(location.protocol) ? [location.origin + '/api'] : []);
  for (const b of bases) { try { const r = await fetch(b + '/ping', { cache: 'no-store', signal: timeout(5000) }); if (r.ok && (await r.json()).ok) { apiState = { mode: 'net', base: b, checked: Date.now() }; return apiState } } catch { } }
  apiState = { mode: 'none', base: '', checked: Date.now(), fail: !!bases.length }; return apiState;
}
const timeout = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal }; /* older iPhones lack AbortSignal.timeout */
const online = () => apiState.mode === 'demo' || (apiState.mode === 'net' && navigator.onLine !== false);
async function api(method, path, body, headers = {}) {
  const init = { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined };
  let r;
  if (apiState.mode === 'demo') r = await kbHandle(new Request('https://demo.local/api' + path, init), { DB: demoDb() });
  else if (apiState.mode === 'net') r = await fetch(apiState.base + path, { ...init, cache: 'no-store', signal: timeout(15000) });
  else throw new Error('offline');
  let j = {}; try { j = await r.json() } catch { }
  if (!r.ok) { const e = new Error(j.error || ('error ' + r.status)); e.status = r.status; throw e }
  return j;
}
const TOK = t => ({ 'X-Token': t.token }), OWN = t => ({ 'X-Token': t.token, 'X-Owner': t.otok });

/* ───────── sync one trip: register, upload, download ───────── */
const syncing = new Set(); let kickT = {};
function kick(id, ms = 800) { clearTimeout(kickT[id]); kickT[id] = setTimeout(() => syncTrip(id), ms) }
async function syncTrip(id) {
  const t = tripOf(id); if (!t || t.demo || syncing.has(id)) return; await detectApi();
  if (!online()) { t.err = 'offline'; return }
  syncing.add(id);
  try {
    if (!t.oreg && t.owner === S.me.id) { t.otok = t.otok || rid(24); try { await api('POST', '/trip', { id: t.id, tokenHash: await sha(t.token), ownerHash: await sha(t.otok) }); t.reg = t.oreg = 1 } catch (e) { if (e.status !== 403) throw e; t.reg = 1 } }
    const ups = new Set(t.up || []);
    if (ups.size) {
      const recs = t.recs.filter(r => ups.has(JSON.parse(r.o).id));
      for (let i = 0; i < recs.length; i += 100) {
        const ops = []; for (const r of recs.slice(i, i + 100)) ops.push({ id: JSON.parse(r.o).id, blob: b64u(await aesEnc(t.key, TE.encode(JSON.stringify(r)))) });
        await api('POST', `/trip/${t.id}/ops`, { ops }, TOK(t));
      }
      t.up = (t.up || []).filter(x => !ups.has(x));
    }
    let more = true, got = 0;
    while (more) {
      const j = await api('GET', `/trip/${t.id}/ops?after=${t.seq || 0}`, null, TOK(t)), recs = [];
      for (const o of j.ops) { try { recs.push(JSON.parse(TD.decode(await aesDec(t.key, ub64(o.blob))))) } catch { } }
      got += await ingest(t, recs); t.seq = j.last; more = j.more;
    }
    if (t.owner === S.me.id) { const r = await api('GET', `/trip/${t.id}/reqs`, null, OWN(t)); t.reqs = r.reqs } else t.reqs = [];
    t.err = ''; t.synced = Date.now(); save();
    if (got || (t.reqs || []).length !== (t.lastReqN || 0)) { t.lastReqN = (t.reqs || []).length; refresh() } else refreshChip();
  } catch (e) { t.err = e.status === 403 ? 'removed' : 'offline'; refreshChip() }
  finally { syncing.delete(id) }
}
async function syncAll() { await detectApi(); for (const id of Object.keys(S.trips)) await syncTrip(id); await pollJoins() }

/* ───────── creating a trip ───────── */
async function createTrip({ name, start, end, solo, kitty }) {
  const id = 't' + rid(15), key = b64u(crypto.getRandomValues(new Uint8Array(32))), token = rid(24);
  S.trips[id] = { id, key, token, otok: rid(24), owner: S.me.id, ownerPk: S.me.pk, title: name, recs: [], up: [], seq: 0, ver: 0, made: Date.now() };
  await addOp(S.trips[id], 'trip', { name, start, end, solo: !!solo, kitty: !!kitty, round: 10, ownerName: S.me.name, tr: S.me.id });
  await addOp(S.trips[id], 'prof', profD());
  S.cur = id; save(); return id;
}
const profD = () => ({ name: S.me.name, bank: S.me.bank || '', esewa: S.me.esewa || '', qr: S.me.qr || '', tags: S.me.tags || [] });
async function pushProfile() { for (const t of Object.values(S.trips)) { const v = view(t), m = mem(v, S.me.id); if (!m || m.gone) continue; const d = profD(); if (m.name !== d.name || m.bank !== d.bank || m.esewa !== d.esewa || m.qr !== d.qr || JSON.stringify(m.tags) !== JSON.stringify(d.tags)) await addOp(t, 'prof', d) } }

/* ───────── invites and joining ───────── */
async function makeInvite(t, hours = 48) { if (t.demo) throw new Error("The demo trip stays on this phone, so it can't have a join code."); await detectApi(); const v = view(t); if (!t.reg) await syncTrip(t.id); const j = await api('POST', `/trip/${t.id}/invite`, { title: v.name, owner: S.me.name, hours }, OWN(t)); t.invite = { code: j.code, expires: j.expires }; save(); return t.invite }
async function stopInvite(t) { await api('DELETE', `/trip/${t.id}/invite`, null, OWN(t)); t.invite = null; save() }
const fmtCode = c => c ? c.slice(0, 3) + '-' + c.slice(3) : '';
const normCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function lookCode(code) { await detectApi(true); if (!online()) throw new Error('No connection to the KatiBho server. Joining by code needs internet; the person who invited you can also add you by QR when you meet.'); return api('GET', '/invite/' + normCode(code)) }
async function askJoin(code, title, owner) {
  const dh = await dhPair(), reqId = 'r' + rid(15);
  const r = await api('POST', `/invite/${normCode(code)}/join`, { reqId, name: S.me.name, pub: JSON.stringify({ d: dh.pub, s: S.me.pk, id: S.me.id }) });
  S.joins = S.joins.filter(j => j.trip !== r.trip); S.joins.push({ reqId, trip: r.trip, title, owner, dh: dh.priv, at: Date.now() }); save(); return S.joins[S.joins.length - 1];
}
async function cancelJoin(j) { try { await api('DELETE', '/req/' + j.reqId) } catch { } S.joins = S.joins.filter(x => x !== j); save() }
async function pollJoins() {
  if (!S.joins.length || !online()) return;
  for (const j of [...S.joins]) {
    try {
      const r = await api('GET', '/req/' + j.reqId);
      if (r.status === 'ok' && r.wrapped) {
        const b = await unwrap(j.dh, r.wrapped);
        if (b.trip !== j.trip || !b.key || !b.token || !b.ownerPk) continue;
        S.trips[b.trip] = { id: b.trip, key: b.key, token: b.token, owner: b.owner, ownerPk: b.ownerPk, title: b.title, recs: [], up: [], seq: 0, ver: 0, made: Date.now() };
        S.joins = S.joins.filter(x => x !== j); S.cur = b.trip; save();
        await syncTrip(b.trip); await pushProfile();
        toast(`You're in ${b.title}`); go('trip');
      } else if (r.status === 'no') { j.declined = true; save(); refresh() }
    } catch (e) { if (e.status === 404) { j.gone = true; save(); refresh() } }
  }
}
async function answerReq(t, q, yes) {
  if (yes) {
    let p; try { p = JSON.parse(q.pub) } catch { throw new Error('This request is damaged') }
    if (!p.d || !p.s || !p.id) throw new Error('This request is damaged');
    const v = view(t); if (mem(v, p.id) && !mem(v, p.id).gone) throw new Error(`${q.name} is already in this trip`);
    await addOp(t, 'mem', { id: p.id, name: q.name, pk: p.s });
    await syncTrip(t.id);
    const wrapped = await wrapFor(p.d, { trip: t.id, key: t.key, token: t.token, owner: t.owner, ownerPk: t.ownerPk, title: v.name });
    await api('POST', `/trip/${t.id}/reqs/${q.id}`, { status: 'ok', wrapped }, OWN(t));
  } else await api('POST', `/trip/${t.id}/reqs/${q.id}`, { status: 'no' }, OWN(t));
  t.reqs = (t.reqs || []).filter(x => x.id !== q.id); save();
}

/* ───────── recovery backup on the server (encrypted with your recovery code) ───────── */
let vaultBusy = false, vaultAgain = false;
async function vaultPush() {
  if (!S.me || !S.me.rec) return;
  if (vaultBusy) { vaultAgain = true; return } /* changed again while uploading: back up once more afterwards */
  vaultBusy = true; const st = S, slot = SLOT; /* the demo can switch profiles while this runs */
  try {
    await detectApi(); if (!online()) return;
    for (let i = 0; i < 3; i++) {
      const sig = await sha(JSON.stringify(backupObj(st, false))); if (sig === st.vaultSig && !st.vaultErr) return;
      const { r, blob } = await sealBackup(st, false);
      try { const j = await api('PUT', '/vault/' + r.id, { blob }, { 'X-Key': r.w, 'X-Prev': String(st.vaultRev || 0) }); st.vaultRev = j.at; st.vaultAt = Date.now(); st.vaultSig = sig; st.vaultErr = ''; break }
      catch (e) {
        /* another copy of KatiBho with the same recovery code (say Safari and the Home Screen app) saved first: take in what it has, then try again */
        if (e.status === 409 && S === st && i < 2) { try { const j = await api('GET', '/vault/' + r.id); await mergeBackup(await openBackup(st.me.rec, j.blob), true); st.vaultRev = j.at; continue } catch (e2) { e = e2 } }
        st.vaultErr = e.message || 'no answer'; st.vaultErrAt = Date.now(); break;
      }
    }
    if (S === st) ls.set(PKEY(slot), JSON.stringify(st));
  } finally { vaultBusy = false; if (vaultAgain) { vaultAgain = false; vaultPush() } }
}
/* add a backup's trips and private money to this phone. auto: a merge between two copies, which
   also honours what was deleted on either (S.gone: deleted personal entries and trips removed here) */
async function mergeBackup(obj, auto) {
  const gone = new Set([...(auto ? S.gone || [] : []), ...(obj.gone || [])]), m = S.money, o = obj.money || {};
  for (const [id, x] of Object.entries(obj.trips || {})) {
    if (auto && gone.has(id) && !S.trips[id]) continue;
    const t = S.trips[id] || (S.trips[id] = { id, key: x.key, token: x.token, otok: x.otok, owner: x.owner, ownerPk: x.ownerPk, title: x.title, recs: [], up: [], seq: 0, ver: 0 });
    if (!t.otok && x.otok) t.otok = x.otok;
    await ingest(t, x.recs || []);
    const mine = new Set(t.recs.map(r => JSON.parse(r.o).id)); /* send them again: the server skips any it already has */
    t.up = [...new Set([...(t.up || []), ...(x.recs || []).map(r => JSON.parse(r.o).id).filter(i => mine.has(i))])];
  }
  for (const k of ['personal', 'moves']) { const have = new Set(m[k].map(x => x.id)); m[k] = [...m[k], ...(o[k] || []).filter(x => !have.has(x.id))].filter(x => !gone.has(x.id)) }
  m.src = { ...(o.src || {}), ...m.src };
  if (!Object.values(m.start).some(x => x) && o.start) m.start = { ...o.start };
  S.gone = [...gone].slice(-500); RT.clear();
}
/* restoring adds the backup to this phone; it never wipes trips that are already here */
async function restoreFrom(obj, code) {
  if (!obj || obj.v !== 1 || !obj.me || !obj.me.sk || !obj.trips) throw new Error("That backup isn't a KatiBho backup");
  if (S.me && S.me.id !== obj.me.id && Object.keys(S.trips).length) throw new Error(`This phone already has ${S.me.name}'s trips. To restore ${obj.me.name}, first save a backup file, then delete everything on this phone (on the You screen).`);
  if (!S.me || S.me.id !== obj.me.id) { S = blankState(); S.me = obj.me; S.money = obj.money || S.money }
  S.me = { ...S.me, rec: code, recOk: 1 };
  await mergeBackup(obj, false);
  S.cur = S.cur && S.trips[S.cur] ? S.cur : Object.keys(S.trips)[0] || null; save();
}

/* entries that live only on this phone: not uploaded yet, and not in a backup file saved since */
function onlyHere() {
  let n = 0, since = 0;
  for (const t of Object.values(S.trips)) { const up = new Set(t.up || []); for (const r of t.recs) { const o = JSON.parse(r.o); if (up.has(o.id) && o.t > (S.fileAt || 0)) { n++; since = since ? Math.min(since, o.t) : o.t } } }
  return { n, since };
}

/* ───────── offline: trip entries as QR codes or a file ───────── */
async function packTrip(t) {
  const body = await deflate(TE.encode(JSON.stringify({ v: 1, recs: t.recs }))), enc = await aesEnc(t.key, body);
  return b64u(enc);
}
async function unpackInto(tripId, data) {
  const t = tripOf(tripId); if (!t) throw new Error("This is from a trip you're not in on this phone.");
  let o; try { o = JSON.parse(TD.decode(await inflate(await aesDec(t.key, ub64(data))))) } catch { throw new Error("Couldn't read it. Is it from the same trip?") }
  if (!o || !Array.isArray(o.recs)) throw new Error("Couldn't read it.");
  const n = await ingest(t, o.recs), mine = new Set(t.recs.map(r => JSON.parse(r.o).id)); t.up = [...new Set([...(t.up || []), ...o.recs.map(r => { try { return JSON.parse(r.o).id } catch { } }).filter(i => mine.has(i))])]; save(); kick(t.id); return n;
}
const QCH = 420;
function frames(tripId, data) { const sid = rid(4), n = Math.ceil(data.length / QCH), out = []; for (let i = 0; i < n; i++) out.push(`KB1|${tripId}|${sid}|${i + 1}|${n}|${data.slice(i * QCH, (i + 1) * QCH)}`); return out }
function qrSvg(text, px = 220) {
  const q = QRGEN(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++)for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#1A1D1B"/></svg>`;
}
async function decodeImg(src) { /* src: ImageBitmap/video/canvas → text or null */
  try { if ('BarcodeDetector' in window) { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(src); if (r[0]) return r[0].rawValue } } catch { }
  const w = src.videoWidth || src.width, h = src.videoHeight || src.height; if (!w || !h) return null;
  const s = Math.min(1, 900 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), r = JSQR(im.data, im.width, im.height, { inversionAttempts: 'attemptBoth' });
  return r ? r.data : null;
}
