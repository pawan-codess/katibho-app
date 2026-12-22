/* ───────── basics ───────── */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TE = new TextEncoder(), TD = new TextDecoder();
const b64u = b => { let s = ''; const a = new Uint8Array(b); for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') };
const ub64 = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a };
const rid = (n = 12) => b64u(crypto.getRandomValues(new Uint8Array(n))).slice(0, Math.ceil(n * 4 / 3));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', TE.encode(s)));
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => iso(new Date());
const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) };
const realDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && iso(pd(d)) === d;
const dlong = s => pd(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const dshort = s => pd(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const BSD = '222322101011,223222101011,232321110011,232321110102,223222101011,223222101011,223221110111,232312110111,132321110111,223222110111,123312110111,132321110111,132321110111'.split(',');
const BSM = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
function bs(s) { let n = Math.round((pd(s) - new Date(2021, 3, 14)) / 864e5); if (n < 0) return null; for (let y = 0; y < BSD.length; y++)for (let m = 0; m < 12; m++) { const L = 29 + +BSD[y][m]; if (n < L) return { y: 2078 + y, m, d: n + 1 }; n -= L } return null }
const bsTxt = (s, yr = true) => { const b = bs(s); return b ? `${b.d} ${BSM[b.m]}${yr ? ' ' + b.y : ''}` : '' };
const num = p => (Math.abs(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: Math.abs(p) % 100 ? 2 : 0, maximumFractionDigits: 2 });
const plain = p => num(p).replace(/,/g, ''); /* for input boxes */
const fmt = p => (p < 0 ? '−' : '') + 'Rs. ' + num(p);
/* typed rupees to paisa, exactly: no float rounding, and "100abc" is not 100 */
const pa = v => { const s = String(v).replace(/[,\s]/g, ''); if (!/^\d+(\.\d{0,2})?$/.test(s)) return NaN; const [r, p = ''] = s.split('.'); return +r * 100 + +(p + '00').slice(0, 2) };
const MAXAMT = 1e12;
const ago = ts => { const s = (Date.now() - ts) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' days ago' };
const AVC = ['#13472B', '#1A1D1B', '#2E6B4A', '#9A6B00', '#4A524D', '#0E5C37', '#5C6B00', '#2B3A32'];
const col = n => { let h = 0; for (const c of String(n)) h = (h * 31 + c.codePointAt(0)) >>> 0; return AVC[h % AVC.length] };
const ini = n => esc((String(n).trim()[0] || '?').toUpperCase());
const av = (n, cls = '') => `<span class="av ${cls}" style="background:${col(n)}" aria-hidden="true">${ini(n)}</span>`;

/* ───────── catalogue ───────── */
const CATS = { food: { n: 'Food', c: 'var(--k-food)' }, transport: { n: 'Transport', c: 'var(--k-tr)' }, hotel: { n: 'Stay', c: 'var(--k-ho)' }, permit: { n: 'Permits', c: 'var(--k-pe)' }, gear: { n: 'Other', c: 'var(--k-ge)' }, settle: { n: 'Payment', c: 'var(--k-tr)' }, topup: { n: 'Kitty', c: 'var(--k-ho)' }, adj: { n: 'Rounding', c: 'var(--k-ge)' } };
const EXPCATS = ['food', 'transport', 'hotel', 'permit', 'gear'];
const isExp = e => EXPCATS.includes(e.cat);
const TAGS = { veg: 'Vegetarian', nodrink: "Doesn't drink" };
const FLAGS = { alc: { skip: 'nodrink', n: 'drinks' }, meat: { skip: 'veg', n: 'meat' } };
const PRESETS = [{ t: 'Chiya / Khaja', c: 'food' }, { t: 'Dal Bhat', c: 'food' }, { t: 'Jeep / Bus', c: 'transport' }, { t: 'Teahouse', c: 'hotel' }, { t: 'Permits', c: 'permit' }, { t: 'Raksi / Beer', c: 'food', f: ['alc'] }, { t: 'Sekuwa / Meat', c: 'food', f: ['meat'] }, { t: 'Hot shower / Wi-Fi', c: 'gear' }, { t: 'Fuel', c: 'transport' }, { t: 'Domestic flight', c: 'transport' }];
const SRC = { cash: 'Cash', esewa: 'eSewa', khalti: 'Khalti', bank: 'Bank' };
const BANKS = ['Nabil', 'Global IME', 'NIC Asia', 'Siddhartha', 'Sanima', 'Kumari', 'Prabhu', 'Himalayan', 'Rastriya Banijya', 'Nepal Bank', 'Agricultural Dev.', 'Everest', 'NMB', 'Laxmi Sunrise', 'Prime', 'Machhapuchchhre', 'Citizens', 'Standard Chartered', 'Nepal SBI', 'Other'];
const IC = {
  plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M15 6l-6 6 6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', addp: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M18 8v6M15 11h6"/>',
  menu: '<path d="M4 8h16M4 16h16"/>', cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 13.8c2.2.8 3.5 3.3 3.5 6.2"/>',
  qr: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  food: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/>', transport: '<path d="M3 16v-5l2.5-5h13L21 11v5M3 11h18"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>',
  hotel: '<path d="M3 19V7M3 13h18v6M21 19v-6a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="10.5" r="1.5"/>', permit: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 10h8M8 14h5"/>',
  gear2: '<rect x="6" y="7" width="12" height="13" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>', settle: '<path d="M5 12h14M13 6l6 6-6 6"/>', topup: '<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="9"/>', adj: '<path d="M5 12h14"/>',
  share: '<path d="M12 4v11M7 9l5-5 5 5M5 14v5h14v-5"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', cam: '<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>'
};
const ico = (k, s = 20, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`;
const catIco = c => ico(c === 'gear' ? 'gear2' : c, 20);
const LOGO = (w = 32) => `<svg width="${w}" height="${Math.round(w * 40 / 48)}" viewBox="0 2 48 40" aria-hidden="true"><path d="M27 40 37 21.5 47 40Z" fill="#57D68D"/><path d="M2 40 21 8 40 40Z" fill="#F5B82E"/><text x="21" y="36" text-anchor="middle" font-family="Mukta,sans-serif" font-weight="800" font-size="15" fill="#1A1D1B">रू</text></svg>`;

/* ───────── storage: one profile per phone (tests can hold several) ───────── */
const SLOT_KEY = 'kb2:slot', PKEY = s => 'kb2:p:' + s, DEMO_DB = 'kb2:demo-db', CFG_KEY = 'kb2:cfg';
const memStore = {}; let storageOK = true;
/* if the phone refuses a write, keep the newer copy in memory and read that one back, never the older saved one */
const ls = { get(k) { if (k in memStore) return memStore[k]; try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v); delete memStore[k]; return true } catch { memStore[k] = v; storageOK = false; return false } }, del(k) { delete memStore[k]; try { localStorage.removeItem(k) } catch { } } };
let SLOT = ls.get(SLOT_KEY) || 'a', S = null;
const CFG = (() => { try { return JSON.parse(ls.get(CFG_KEY) || '{}') } catch { return {} } })();
const saveCfg = () => ls.set(CFG_KEY, JSON.stringify(CFG));
function blankState() { return { v: 1, me: null, trips: {}, cur: null, money: { start: {}, moves: [], personal: [], src: {} }, joins: [], vaultAt: 0 } }
let unreadable = false;
function load() {
  const raw = ls.get(PKEY(SLOT)); try { S = JSON.parse(raw || 'null') } catch { S = null }
  unreadable = !!raw && (!S || S.v !== 1);
  if (unreadable && !ls.get('kb2:unreadable:' + SLOT)) ls.set('kb2:unreadable:' + SLOT, raw); /* keep a copy rather than overwrite it with an empty profile */
  if (!S || S.v !== 1) S = blankState(); S.money = S.money || { start: {}, moves: [], personal: [], src: {} }; S.joins = S.joins || [] }
let saveT = 0;
function save() { const ok = ls.set(PKEY(SLOT), JSON.stringify(S)); if (!ok) refresh(); clearTimeout(saveT); saveT = setTimeout(vaultPush, 4000); return ok }
function slots() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('kb2:p:')) { const s = k.slice(6); let n = '?'; try { n = (JSON.parse(localStorage.getItem(k)).me || {}).name || 'New phone' } catch { } out.push({ s, n }) } } } catch { } return out }

/* ───────── crypto ───────── */
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, ECS = { name: 'ECDSA', hash: 'SHA-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' };
const pubOnly = j => ({ kty: j.kty, crv: j.crv, x: j.x, y: j.y });
async function newSignKeys() { const k = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']); return { sk: await crypto.subtle.exportKey('jwk', k.privateKey), pk: pubOnly(await crypto.subtle.exportKey('jwk', k.publicKey)) } }
const keyCache = new Map();
async function imp(kind, jwk) { const id = kind + JSON.stringify(jwk); if (keyCache.has(id)) return keyCache.get(id); let k; if (kind === 'sk') k = await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign']); else if (kind === 'pk') k = await crypto.subtle.importKey('jwk', jwk, EC, false, ['verify']); else if (kind === 'aes') k = await crypto.subtle.importKey('raw', ub64(jwk), 'AES-GCM', false, ['encrypt', 'decrypt']); keyCache.set(id, k); return k }
async function signStr(s) { return b64u(await crypto.subtle.sign(ECS, await imp('sk', S.me.sk), TE.encode(s))) }
async function verifyStr(pk, s, sig) { try { return await crypto.subtle.verify(ECS, await imp('pk', pk), ub64(sig), TE.encode(s)) } catch { return false } }
async function aesEnc(keyB64, bytes) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await imp('aes', keyB64), bytes); const o = new Uint8Array(12 + c.byteLength); o.set(iv); o.set(new Uint8Array(c), 12); return o }
async function aesDec(keyB64, bytes) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await imp('aes', keyB64), bytes.slice(12))) }
async function deflate(bytes) { if (!window.CompressionStream) return bytes; return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()) }
async function inflate(bytes) { if (!window.DecompressionStream) return bytes; return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) }
/* joining: the owner wraps the trip key for the joiner's one-time ECDH key */
async function dhPair() { const k = await crypto.subtle.generateKey(DH, true, ['deriveKey']); return { priv: await crypto.subtle.exportKey('jwk', k.privateKey), pub: pubOnly(await crypto.subtle.exportKey('jwk', k.publicKey)) } }
async function dhKey(privJwk, pubJwk) { const priv = await crypto.subtle.importKey('jwk', privJwk, DH, false, ['deriveKey']), pub = await crypto.subtle.importKey('jwk', pubJwk, DH, false, []); return crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) }
async function wrapFor(joinerPub, obj) { const e = await dhPair(), k = await dhKey(e.priv, joinerPub), iv = crypto.getRandomValues(new Uint8Array(12)); const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, TE.encode(JSON.stringify(obj))); return JSON.stringify({ e: e.pub, iv: b64u(iv), c: b64u(c) }) }
async function unwrap(privJwk, wrapped) { const w = JSON.parse(wrapped), k = await dhKey(privJwk, w.e); return JSON.parse(TD.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ub64(w.iv) }, k, ub64(w.c)))) }
/* recovery code: KATI-XXXX-XXXX-XXXX (60 bits of chance, slowed by PBKDF2) */
const RC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newRecovery = () => 'KATI-' + [0, 1, 2].map(() => [...crypto.getRandomValues(new Uint8Array(4))].map(x => RC[x % RC.length]).join('')).join('-');
const normRec = s => { const c = String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^KATI/, ''); return c.length === 12 ? 'KATI-' + c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8) : null };
async function recKeys(code) { const base = await crypto.subtle.importKey('raw', TE.encode(code), 'PBKDF2', false, ['deriveKey']); const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: TE.encode('katibho-recovery-v1'), iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']); return { id: 'v_' + (await sha('id:' + code)).slice(0, 40), w: await sha('w:' + code), k: b64u(await crypto.subtle.exportKey('raw', k)) } }
/* a backup file holds every entry; the server backup only those the server doesn't have yet (the rest come back by sync) */
function backupObj(st, all) { return { v: 1, me: st.me, money: st.money, gone: st.gone || [], trips: Object.fromEntries(Object.values(st.trips).filter(t => !t.demo).map(t => { const up = new Set(t.up || []); return [t.id, { id: t.id, key: t.key, token: t.token, otok: t.otok, owner: t.owner, ownerPk: t.ownerPk, title: t.title, recs: all ? t.recs : t.recs.filter(r => up.has(JSON.parse(r.o).id)) }] })) } }
async function sealBackup(st, all) { const r = await recKeys(st.me.rec); return { r, blob: b64u(await aesEnc(r.k, await deflate(TE.encode(JSON.stringify(backupObj(st, all)))))) } }
async function openBackup(code, blob) { const r = await recKeys(code); return JSON.parse(TD.decode(await inflate(await aesDec(r.k, ub64(blob))))) }

/* ───────── trips are a log of signed entries; state is rebuilt from it ───────── */
/* rec = {o: JSON string of {id,t,by,k,d}, s: signature by the author's key} */
function tripOf(id) { return S.trips[id] || null }
const T = () => tripOf(S.cur);
function opsOf(t) { return t.recs.map(r => { try { return JSON.parse(r.o) } catch { return null } }).filter(Boolean).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)) }
function replay(t) {
  const st = { id: t.id, name: t.title || 'Trip', start: '', end: '', kitty: false, tr: t.owner, round: 10, owner: t.owner, members: [], exp: [], log: [], solo: false };
  const M = id => st.members.find(m => m.id === id), E = new Map(), author = new Map(), deleted = new Set(); /* deleted stays deleted, even if another phone edits it offline later */
  const add = (o, txt) => st.log.push({ t: o.t, by: o.by, txt });
  for (const o of opsOf(t)) {
    const d = o.d || {}, isOwner = o.by === st.owner, me = M(o.by);
    if (o.k === 'trip') { if (!isOwner) continue; const first = !st.members.length; if ('name' in d) st.name = String(d.name || 'Trip').slice(0, 60); for (const k of ['start', 'end']) if (k in d) st[k] = realDate(d[k]) ? d[k] : ''; for (const k of ['kitty', 'solo']) if (k in d) st[k] = !!d[k]; if ('round' in d) st.round = [0, 5, 10, 50].includes(d.round) ? d.round : st.round; if (d.tr && (first || M(d.tr))) st.tr = d.tr; if (first) { st.members.push({ id: o.by, name: d.ownerName || 'Owner', pk: t.ownerPk, tags: [], bank: '', esewa: '', qr: '' }); add(o, `${d.ownerName || 'Owner'} started the trip`) } else add(o, `${M(o.by).name} changed trip settings`); continue }
    if (!me || me.gone && o.k !== 'prof') continue;
    if (o.k === 'mem') { if (!isOwner || !d.id || M(d.id)) { const ex = M(d.id); if (isOwner && ex && ex.gone) { ex.gone = false; if (d.pk) ex.pk = d.pk; add(o, `${ex.name} is back in the trip`) } continue } st.members.push({ id: d.id, name: String(d.name || 'Friend').slice(0, 40), pk: d.pk, tags: [], bank: '', esewa: '', qr: '' }); st.solo = false; add(o, `${me.name} let ${d.name} in`); continue }
    if (o.k === 'prof') { const m = M(o.by); if (!m) continue; if (d.name) m.name = String(d.name).slice(0, 40); for (const k of ['bank', 'esewa', 'qr']) if (k in d) m[k] = String(d[k] || '').slice(0, k === 'qr' ? 1200 : 60); if (Array.isArray(d.tags)) m.tags = d.tags.filter(x => TAGS[x]); continue }
    if (o.k === 'rm') { const m = M(d.id); if (!m || (!isOwner && d.id !== o.by) || d.id === st.owner) continue; m.gone = true; add(o, d.id === o.by ? `${m.name} left the trip` : `${me.name} removed ${m.name}`); continue }
    if (o.k === 'exp') {
      if (deleted.has(d.id)) continue;
      const prev = E.get(d.id), a = prev ? author.get(d.id) : o.by;
      if (prev && o.by !== a && !isOwner) continue;
      const by = d.by === 'POOL' ? 'POOL' : d.by;
      const kind = c => ['settle', 'adj', 'topup'].includes(c) ? c : 'exp';
      if (prev && kind(prev.cat) !== kind(d.cat)) continue;
      { /* who may record what, for new entries and edits alike */
        if (d.cat === 'settle' || d.cat === 'adj') { const to = Object.keys(d.shares || {})[0]; if (![by, to, st.owner].includes(o.by)) continue }
        else if (d.cat === 'topup') { if (![by, st.tr, st.owner].includes(o.by)) continue }
        else if (by !== 'POOL' && by !== o.by && !isOwner) continue;
      }
      const amt = Math.round(+d.amt); if (!(amt > 0) || amt > MAXAMT) continue;
      const shares = {}; let sum = 0; for (const k in d.shares || {}) { const v = Math.round(+d.shares[k]); if (v > 0 && (M(k) || k === 'POOL')) { shares[k] = v; sum += v } }
      if (sum !== amt || d.cat === 'topup' && Object.keys(shares).some(k => k !== 'POOL')) continue;
      const e = { id: d.id, desc: String(d.desc || '').slice(0, 80), amt, cat: CATS[d.cat] ? d.cat : 'gear', by, date: realDate(d.date) ? d.date : iso(new Date(o.t)), shares, flags: Array.isArray(d.flags) ? d.flags.filter(f => FLAGS[f]) : [], of: d.of, author: a, t: o.t };
      if (!prev) author.set(d.id, o.by);
      E.set(d.id, e);
      const who = by === 'POOL' ? 'the kitty' : (M(by) || {}).name;
      add(o, prev ? `${me.name} edited “${e.desc || CATS[e.cat].n}”` : e.cat === 'settle' ? `${(M(by) || {}).name} paid ${(M(Object.keys(shares)[0]) || {}).name} ${fmt(amt)}` : e.cat === 'topup' ? `${who} put ${fmt(amt)} in the kitty` : e.cat === 'adj' ? `${(M(by) || {}).name} rounded off ${fmt(amt)}` : `${me.name} added “${e.desc || CATS[e.cat].n}” ${fmt(amt)}${by !== o.by ? ' paid by ' + who : ''}`);
      continue;
    }
    if (o.k === 'del') { const e = E.get(d.id); if (!e || (o.by !== author.get(d.id) && !isOwner)) continue; E.delete(d.id); deleted.add(d.id); add(o, `${me.name} deleted “${e.desc || CATS[e.cat].n}”`); continue }
  }
  for (const [k, e] of E) if (e.cat === 'adj' && e.of && !E.has(e.of)) E.delete(k); /* a rounding write-off goes when its payment is deleted */
  st.exp = [...E.values()].sort((a, b) => b.date.localeCompare(a.date) || b.t - a.t);
  st.live = st.members.filter(m => !m.gone);
  return st;
}
const isSolo = v => v.solo || v.live.length < 2;
const RT = new Map();
function view(t) { if (!t) return null; const k = t.recs.length + ':' + (t.recs.length ? t.recs[t.recs.length - 1].o.length : 0) + ':' + t.ver; let c = RT.get(t.id); if (!c || c.k !== k) { c = { k, v: replay(t) }; RT.set(t.id, c) } return c.v }

/* ───────── maths (from the tested KatiBho engine) ───────── */
function splitEq(amt, ids) { const o = {}, n = ids.length; let s = 0; ids.forEach(id => { o[id] = Math.floor(amt / n); s += o[id] }); for (let r = amt - s, i = 0; r > 0; r--, i = (i + 1) % n) o[ids[i]]++; return o }
const total = v => v.exp.reduce((s, e) => s + (isExp(e) ? e.amt : 0), 0);
const poolStats = v => { let col = 0, spent = 0; for (const e of v.exp) { if (e.cat === 'topup') col += e.amt; else if (e.by === 'POOL') spent += e.amt } return { col, spent, left: col - spent } };
const rnd = (v, p) => !v.round || p < v.round * 100 ? p : Math.round(p / (v.round * 100)) * v.round * 100;
const mem = (v, id) => v.members.find(m => m.id === id);
const nm = (v, id) => id === 'POOL' ? 'Kitty' : id === S.me.id ? 'You' : ((mem(v, id) || {}).name || 'Someone');
const bankOf = (v, id) => { const m = mem(v, id); return m && m.bank && m.bank !== 'Other' ? m.bank : '' };
/* what each person is up (+) or down (−); the kitty counts as whoever holds it */
function bal(v) {
  const R = x => x === 'POOL' ? v.tr : x, o = {};
  v.members.forEach(m => o[m.id] = 0);
  for (const e of v.exp) {
    if (R(e.by) in o) o[R(e.by)] += e.amt;
    for (const k in e.shares) if (R(k) in o) o[R(k)] -= e.shares[k];
  }
  return o;
}
function plan(v) {
  const b = bal(v), L = v.members.map(m => ({ id: m.id, v: b[m.id] })).filter(x => x.v !== 0), n = L.length;
  if (!n) return [];
  let groups = [L];
  if (n <= 16) {
    const N = 1 << n, sum = new Array(N).fill(0), dp = new Int8Array(N);
    for (let m = 1; m < N; m++) { const i = 31 - Math.clz32(m & -m); sum[m] = sum[m & (m - 1)] + L[i].v }
    for (let m = 1; m < N; m++) { let best = 0; for (let i = 0; i < n; i++)if (m >> i & 1) { const x = dp[m ^ (1 << i)]; if (x > best) best = x } dp[m] = best + (sum[m] === 0 ? 1 : 0) }
    const order = []; let m = N - 1;
    while (m) { const z = sum[m] === 0 ? 1 : 0; for (let i = 0; i < n; i++)if ((m >> i & 1) && dp[m ^ (1 << i)] + z === dp[m]) { order.unshift(i); m ^= 1 << i; break } }
    groups = []; let cur = [], s = 0;
    for (const i of order) { cur.push(L[i]); s += L[i].v; if (s === 0) { groups.push(cur); cur = [] } }
    if (cur.length) groups.push(cur);
  }
  const out = [];
  for (const g of groups) {
    const cr = g.filter(x => x.v > 0).map(x => ({ id: x.id, v: x.v, b: bankOf(v, x.id) })), db = g.filter(x => x.v < 0).map(x => ({ id: x.id, v: -x.v, b: bankOf(v, x.id) }));
    for (; ;) {
      let best = null, bsc = -1;
      for (const d of db) if (d.v) for (const c of cr) if (c.v) { const sb = !!(d.b && d.b === c.b), sc = ((sb ? 2 : 0) + (d.v === c.v ? 1 : 0)) * 1e15 + Math.min(d.v, c.v); if (sc > bsc) { bsc = sc; best = [d, c, sb] } }
      if (!best) break;
      const [d, c] = best, p = Math.min(d.v, c.v); out.push({ from: d.id, to: c.id, amt: p }); d.v -= p; c.v -= p;
    }
  }
  const sameB = (f, to) => { const b = bankOf(v, f); return !!b && b === bankOf(v, to) };
  for (let changed = true, guard = 0; changed && guard < 50; guard++) {
    changed = false;
    for (let i = 0; i < out.length; i++)for (let j = i + 1; j < out.length; j++) {
      const A = out[i], B = out[j];
      if (A.amt !== B.amt || A.from === B.to || B.from === A.to) continue;
      const now = sameB(A.from, A.to) + sameB(B.from, B.to), sw = sameB(A.from, B.to) + sameB(B.from, A.to);
      if (sw > now) { const x = A.to; A.to = B.to; B.to = x; changed = true }
    }
  }
  out.forEach(o => { o.same = sameB(o.from, o.to); o.bank = o.same ? bankOf(v, o.from) : '' });
  return out.sort((a, c) => (c.same - a.same) || (c.amt - a.amt));
}
/* the same thing recorded on two phones, e.g. both people tapped "Mark as paid" while offline */
function dupes(v) {
  const g = new Map();
  for (const e of v.exp) if (e.cat !== 'adj') { const k = [isExp(e) ? 'x' : e.cat, e.amt, e.by, e.date, JSON.stringify(Object.entries(e.shares).sort())].join('|'); g.set(k, [...(g.get(k) || []), e]) }
  return [...g.values()].filter(x => new Set(x.map(e => e.author)).size > 1);
}
const catTotals = v => { const o = {}; for (const e of v.exp) if (isExp(e)) o[e.cat] = (o[e.cat] || 0) + e.amt; return Object.entries(o).sort((a, b) => b[1] - a[1]) };
/* My money: private, never leaves this phone except inside your own encrypted backup */
function money() {
  const M = S.money, me = S.me.id, left = {}, spentTrip = {};
  for (const k in SRC) left[k] = M.start[k] || 0;
  for (const t of Object.values(S.trips)) {
    const v = view(t); let sp = 0;
    for (const e of v.exp) {
      const src = M.src[t.id + ':' + e.id];
      if (e.by === me && e.cat !== 'adj') { left[src || 'cash'] -= e.amt }
      if (e.cat === 'settle' && e.shares[me]) left[src || 'esewa'] += e.amt;
      if (isExp(e) && e.shares[me]) sp += e.shares[me];
    }
    spentTrip[t.id] = sp;
  }
  for (const x of M.moves) { left[x.from] -= x.amt + (x.fee || 0); left[x.to] += x.amt }
  for (const x of M.personal) left[x.src] -= x.amt;
  return { left, spentTrip };
}
