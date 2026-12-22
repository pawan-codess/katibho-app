/* ───────── taps ───────── */
const A = {};
A.back = el => { stopCam(); stopFrames(); go(el.dataset.to || 'trips', {}, true) };
A.demo = el => busy(el, async () => { if (!S.me) { if (!$('#nm').value.trim()) return errSet('Type your name first, then load the demo trip'); await FM.start() } await loadDemo() });
A.demodel = () => deleteDemo();
A.go = el => go(el.dataset.to);
A.open = el => { S.cur = el.dataset.id; save(); tab = 'home'; go('trip'); kick(S.cur, 50) };
A.tab = el => { tab = el.dataset.v; go('trip', { tab }, true) };
A.add = () => openAdd(null);
const codeErr = e => e.status === 404 ? "That code doesn't work. It may have expired or been turned off, so ask your friend for a new one." : e.message;
A.joincode = () => { go('trips'); const c = $('#code'); if (c) c.focus() };
A.homehow = () => { R.homeHow = 1; render() };
A.sheet = () => { R.sheet = 1; render() };
A.unsheet = () => { R.sheet = 0; render() };
A.noop = () => { };
A.nav = el => { const k = el.dataset.v, t = T(); if (k === 'you') return go('profile'); if (!t) { if (k !== 'money') { toast('Open a trip or start a new one first'); if (R.s !== 'trips') go('trips'); return } tab = 'money'; return go('money') } tab = k === 'trip' ? 'home' : k; go('trip', { tab }) };
A.exp = el => { if (V().exp.some(x => x.id === el.dataset.id)) openAdd(el.dataset.id) };
A.who = el => { pick(el, '[data-a=who]'); $('#kitRow').hidden = el.dataset.v === 'solo' };
A.pre = el => { keepForm(); const p = PRESETS[+el.dataset.i]; F.desc = p.t; F.cat = p.c; F.flags = new Set(p.f || []); render() };
A.cat = el => { F.cat = el.dataset.k; keepForm(); render() };
A.by = el => { F.by = el.dataset.id; keepForm(); render() };
A.src = el => { F.src = el.dataset.k; keepForm(); render() };
A.mode = el => { F.mode = el.dataset.v; keepForm(); render() };
A.who2 = el => { const id = el.dataset.id; F.who.has(id) ? F.who.delete(id) : F.who.add(id); keepForm(); render() };
function keepForm() { const a = $('#fa'), d = $('#fd'), dt = $('#fdt'); if (a) F.amt = a.value; if (d) F.desc = d.value; if (dt && realDate(dt.value)) F.date = dt.value }
A.expdel = async () => { if (!R.del) { R.del = 1; render(); return } const t = T(); await addOp(t, 'del', { id: F.id }); delete S.money.src[t.id + ':' + F.id]; save(); toast('Deleted'); go('trip', {}, true) };
A.tag = el => el.setAttribute('aria-pressed', !pressed(el));
A.qrdel = async () => { S.me.qr = ''; save(); await pushProfile(); render() };
A.rec = async el => { if (!R.showRec) { R.showRec = 1; render(); return } try { await navigator.clipboard.writeText(S.me.rec); toast('Recovery code copied') } catch { toast('Select the code and copy it') } };
A.bkfile = async () => { const { blob } = await sealBackup(S, true); const f = new File([JSON.stringify({ katibho: 'backup', v: 1, blob })], `KatiBho backup ${today()}.katibho`, { type: 'application/octet-stream' }); if (await shareOrSave(f)) { S.fileAt = Date.now(); save(); render() } };
A.showrec = () => go('profile', { showRec: 1 });
A.recok = () => { S.me.recOk = 1; save(); render() };
A.homeno = () => { S.homeNo = 1; save(); render() };
async function shareOrSave(file) { try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: file.name }); return true } } catch (e) { if (e.name === 'AbortError') return false } const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true }
A.adv = () => { R.adv = 1; render() };
A.srv = async el => { CFG.server = el.dataset.v; saveCfg(); apiState.checked = 0; await detectApi(true); render(); syncAll() };
A.slot = async el => { let s = el.dataset.s; if (s === 'new') s = 'p' + rid(4); SLOT = s; ls.set(SLOT_KEY, s); RT.clear(); load(); go(S.me ? 'trips' : 'welcome', {}, true); syncAll() };
A.wipe = () => { if (!R.wipe) { R.wipe = 1; render(); return } ls.del(PKEY(SLOT)); load(); go('welcome', {}, true) };
A.copy = async el => { try { await navigator.clipboard.writeText(el.dataset.v); toast('Copied') } catch { toast(el.dataset.v) } };
A.share = async el => { const url = el.dataset.v, code = el.dataset.c; try { if (navigator.share) { await navigator.share({ title: 'Join my trip on KatiBho', text: `Join my trip on KatiBho. Code: ${code}`, url }); return } } catch (e) { if (e.name === 'AbortError') return } try { await navigator.clipboard.writeText(url); toast('Link copied') } catch { toast(url) } };
A.newcode = el => busy(el, async () => { await makeInvite(T()); render() });
A.stopcode = el => busy(el, async () => { await stopInvite(T()); render() });
A.let = el => busy(el, async () => { const t = T(), q = (t.reqs || []).find(x => x.id === el.dataset.id); await answerReq(t, q, true); toast(`${q.name} is in`); render() });
A.deny = el => busy(el, async () => { const t = T(), q = (t.reqs || []).find(x => x.id === el.dataset.id); await answerReq(t, q, false); render() });
A.ask = el => busy(el, async () => { const j = await askJoin(R.code, R.info.title, R.info.owner); go('wait', { id: j.reqId }, true) });
A.waitjoin = el => go('wait', { id: el.dataset.id });
A.canceljoin = async el => { const j = S.joins.find(x => x.reqId === el.dataset.id); if (j) await cancelJoin(j); go('trips', {}, true) };
A.dropjoin = el => { S.joins = S.joins.filter(x => x.reqId !== el.dataset.id); save(); go('trips', {}, true) };
A.qmode = el => { stopCam(); stopFrames(); go('qrsync', { mode: el.dataset.v }, true) };
A.fileout = async () => { const t = T(), data = await packTrip(t); await shareOrSave(new File([`KB1|${t.id}|${data}`], `${fileName(view(t))} sync.katibho`, { type: 'application/octet-stream' })) };
A.rd = el => { pick(el, '#srd button') };
A.rm = async el => { if (R.rm !== el.dataset.id) { R.rm = el.dataset.id; render(); return } await addOp(T(), 'rm', { id: el.dataset.id }); R.rm = null; render() };
A.leave = async () => { if (!R.leave) { R.leave = 1; render(); return } const t = T(); await detectApi(true); if (!online()) throw new Error('Leaving needs internet, so the group gets your entries and sees that you left.'); await addOp(t, 'rm', { id: S.me.id }); await syncTrip(t.id); if ((t.up || []).length) throw new Error("Couldn't reach the server. Try again when the signal is better."); delete S.trips[t.id]; S.cur = null; save(); go('trips', {}, true) };
A.forget = () => { if (!R.forget) { R.forget = 1; render(); return } S.gone = [...(S.gone || []), S.cur]; delete S.trips[S.cur]; S.cur = null; save(); go('trips', {}, true) };
A.cw = el => el.setAttribute('aria-pressed', !pressed(el));
A.psrc = A.pysrc = el => { R.src = el.dataset.k; pick(el, `[data-a=${el.dataset.a}]`) };
A.dupok = el => { (S.okDup = S.okDup || {})[el.dataset.k] = 1; save(); render() };
A.flag = el => { keepForm(); F.flags.has(el.dataset.k) ? F.flags.delete(el.dataset.k) : F.flags.add(el.dataset.k); render() };
A.rsrc = el => { S.money.src[S.cur + ':' + R.id] = el.dataset.k; save(); render() };
A.medit = el => { const id = el.dataset.id; go(S.money.moves.some(m => m.id === id) ? 'mmove' : 'mpers', { id }) };
A.pdel = el => { const id = el.dataset.id, mv = S.money.moves.find(x => x.id === id), pe = S.money.personal.find(x => x.id === id); S.gone = [...(S.gone || []), id]; S.money.moves = S.money.moves.filter(x => x.id !== id); S.money.personal = S.money.personal.filter(x => x.id !== id); save(); render(); toast('Deleted', () => { S.gone = S.gone.filter(x => x !== id); if (mv) S.money.moves.push(mv); if (pe) S.money.personal.push(pe); save(); render() }) };
A.more = () => { keepForm(); F.more = 1; render() };
A.paid = el => go('paid', { p: { from: el.dataset.from, to: el.dataset.to, amt: +el.dataset.amt }, src: 'esewa' });
A.csv = async () => { const t = T(), v = view(t), q = s => '"' + String(s).replace(/"/g, '""') + '"'; const rows = [['Date', 'B.S.', 'What', 'Type', 'Paid by', 'Amount', ...v.members.map(m => m.name)]]; for (const e of [...v.exp].reverse()) rows.push([e.date, bsTxt(e.date), e.desc, CATS[e.cat].n, nm(v, e.by), plain(e.amt), ...v.members.map(m => e.shares[m.id] ? plain(e.shares[m.id]) : '')]); await shareOrSave(new File([rows.map(r => r.map(q).join(',')).join('\n')], `${fileName(v)}.csv`, { type: 'text/csv' })) };
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || !A[el.dataset.a]) return; e.preventDefault(); Promise.resolve(A[el.dataset.a](el)).catch(err => toast(err.message || 'Something went wrong')) });

/* ───────── forms ───────── */
const FM = {};
const errSet = m => { const e = $('#err'); if (e) e.textContent = m; return false };
FM.start = async () => { const n = $('#nm').value.trim().replace(/\s+/g, ' '); if (!n) return errSet('Type your name'); const k = await newSignKeys(); S = blankState(); S.me = { id: 'u' + rid(12), name: n.slice(0, 40), ...k, rec: newRecovery(), tags: [], bank: '', esewa: '', qr: '' }; save(); vaultPush(); const j = pendingJoin; pendingJoin = null; if (j) go('join', { code: j }, true); else go('trips', {}, true) };
FM.restore = async () => { const c = normRec($('#rc').value); if (!c) return errSet('That code should look like KATI-XXXX-XXXX-XXXX'); await detectApi(true); if (!online()) return errSet('Restoring by code needs internet. You can restore from a backup file instead.'); const r = await recKeys(c); let j; try { j = await api('GET', '/vault/' + r.id) } catch (e) { return errSet(e.status === 404 ? 'No backup found for that code. Check it, or use a backup file.' : e.message) } let o; try { o = await openBackup(c, j.blob) } catch { return errSet("That code doesn't open this backup.") } await restoreFrom(o, c); S.vaultRev = j.at; save(); await syncAll(); toast('Welcome back, ' + S.me.name); go('trips', {}, true) };
FM.code = async () => { const c = normCode($('#code').value); if (c.length !== 6) return errSet('Codes have 6 letters and numbers, like 7QM-4PH'); let info; try { info = await lookCode(c) } catch (e) { return errSet(codeErr(e)) } go('join', { code: c, info }) };
FM.newtrip = async () => { const name = $('#tn').value.trim(); if (!name) return errSet('Give the trip a name'); const solo = $('[data-a=who][data-v=solo]').getAttribute('aria-pressed') === 'true', s = $('#d1').value, e = $('#d2').value; if (s && e && e < s) return errSet('The end is before the start'); await createTrip({ name, start: realDate(s) ? s : today(), end: realDate(e) ? e : '', solo, kitty: !solo && $('#kit').checked }); tab = 'home'; if (solo) go('trip', {}, true); else { await detectApi(); go(apiState.mode === 'none' ? 'trip' : 'invite', {}, true); if (apiState.mode !== 'none') makeInvite(T()).then(render).catch(() => { }) } };
FM.prof = async () => { const n = $('#pn').value.trim().replace(/\s+/g, ' '); if (!n) return errSet('Type a name'); S.me.name = n.slice(0, 40); S.me.esewa = $('#pe').value.replace(/[^\d+]/g, '').slice(0, 20); S.me.bank = $('#pb').value; S.me.tags = $$('[data-a=tag]').filter(b => pressed(b)).map(b => b.dataset.k); save(); await pushProfile(); toast('Saved'); render() };
FM.url = async () => { const u = $('#su').value.trim(); if (!/^https:\/\/[^\s/]+/.test(u)) return toast('Use an https:// address'); CFG.url = u; saveCfg(); await detectApi(true); render(); syncAll() };
FM.exp = async () => {
  keepForm(); const t = T(), v = view(t), me = S.me.id, amt = pa(F.amt), solo = isSolo(v);
  if (!(amt > 0) || amt > MAXAMT) return errSet('Type how much it cost');
  if (!realDate(F.date)) return errSet('Pick a date');
  if (F.id && !v.exp.some(x => x.id === F.id)) return errSet('Someone deleted this on another phone, so it can\'t be changed.');
  if (F.kind === 'settle' || F.kind === 'topup') { const to = [...F.who][0]; await addOp(t, 'exp', { id: F.id, desc: F.desc, amt, cat: F.kind, by: F.by, date: F.date, shares: { [to]: amt }, flags: [] }); if (F.src && (F.by === me || to === me)) { S.money.src[t.id + ':' + F.id] = F.src; save() } toast('Saved'); go('trip', {}, true); return }
  if (F.mode === 'me' && !solo) { S.money.personal.push({ id: 'p' + rid(8), desc: F.desc.trim(), amt, src: F.src || 'cash', date: F.date, cat: F.cat }); save(); toast('Added to My money'); tab = 'money'; go('trip', { tab: 'money' }, true); return }
  const ids = solo ? [me] : splitIds(v); if (!ids.length) return errSet('Pick at least one person');
  const id = F.id || 'e' + rid(10), d = { id, desc: F.desc.trim().slice(0, 80), amt, cat: F.cat, by: solo ? me : F.by, date: F.date, shares: splitEq(amt, ids), flags: [...F.flags] };
  await addOp(t, 'exp', d);
  if (d.by === me && F.src) { S.money.src[t.id + ':' + id] = F.src; S.lastSrc = F.src } else delete S.money.src[t.id + ':' + id];
  save(); const was = F.id; toast(was ? 'Saved' : `Added ${fmt(amt)}`, was ? null : async () => { await addOp(t, 'del', { id }); render() }); go('trip', {}, true);
};
FM.tripset = async () => { const t = T(), v = view(t), name = $('#sn').value.trim(); if (!name) return errSet('Give the trip a name'); const rd = $$('#srd button').find(b => pressed(b)); const d = { name, start: realDate($('#s1').value) ? $('#s1').value : v.start, end: realDate($('#s2').value) ? $('#s2').value : '', kitty: $('#sk').checked, round: rd ? +rd.dataset.v : v.round }; const tr = $('#str'); if (tr) d.tr = tr.value; await addOp(t, 'trip', d); t.title = name; save(); toast('Saved'); go('trip', {}, true) };
FM.collect = async () => { const t = T(), a = pa($('#ca').value); if (!(a > 0)) return errSet('Enter an amount'); const ids = $$('[data-a=cw]').filter(b => pressed(b)).map(b => b.dataset.id); if (!ids.length) return errSet('Pick who paid in'); for (const id of ids) await addOp(t, 'exp', { id: 'k' + rid(10), desc: 'Kitty', amt: a, cat: 'topup', by: id, date: today(), shares: { POOL: a }, flags: [] }); toast(`Collected ${fmt(a * ids.length)}`); go('trip', {}, true) };
FM.mstart = async () => { for (const k in SRC) { const v = pa($('#ms_' + k).value); S.money.start[k] = v > 0 ? v : 0 } save(); go('trip', { tab: 'money' }, true) };
FM.mmove = async () => { const a = pa($('#mva').value), f = $('#mvf').value, to = $('#mvt').value, fx = $('#mvx').value.trim(), fee = fx ? pa(fx) : 0; if (!(a > 0)) return errSet('Enter an amount'); if (!(fee >= 0)) return errSet('The fee should be a number, or leave it empty'); if (f === to) return errSet('Pick two different pockets'); const x = { from: f, to, amt: a, fee: fee > 0 ? fee : 0 }, old = S.money.moves.find(m => m.id === R.id); if (old) Object.assign(old, x); else S.money.moves.push({ id: 'm' + rid(8), ...x, date: today() }); save(); toast(old ? 'Saved' : `Moved ${fmt(a)}`); go('trip', { tab: 'money' }, true) };
FM.mpers = async () => { const a = pa($('#pa').value); if (!(a > 0)) return errSet('Enter an amount'); const old = S.money.personal.find(m => m.id === R.id), x = { desc: $('#pd').value.trim().slice(0, 80), amt: a, src: R.src || (old && old.src) || 'cash' }; if (old) Object.assign(old, x); else S.money.personal.push({ id: 'p' + rid(8), ...x, date: today() }); save(); toast(old ? 'Saved' : `Saved ${fmt(a)}`); go('trip', { tab: 'money' }, true) };
FM.paid = async () => {
  const t = T(), v = view(t), p = R.p, me = S.me.id, a = pa($('#pya').value); if (!(a > 0)) return errSet('Enter an amount');
  const id = 's' + rid(10); await addOp(t, 'exp', { id, desc: 'Payment', amt: a, cat: 'settle', by: p.from, date: today(), shares: { [p.to]: a }, flags: [] });
  const diff = p.amt - a; /* rounding: write off a small gap so nobody owes paisa */
  if (diff && Math.abs(diff) < Math.max(100, (v.round || 0) * 100)) { if (diff > 0) await addOp(t, 'exp', { id: 'a' + rid(10), desc: 'Rounding', amt: diff, cat: 'adj', by: p.from, date: today(), shares: { [p.to]: diff }, flags: [], of: id }); else await addOp(t, 'exp', { id: 'a' + rid(10), desc: 'Rounding', amt: -diff, cat: 'adj', by: p.to, date: today(), shares: { [p.from]: -diff }, flags: [], of: id }) }
  S.money.src[t.id + ':' + id] = R.src || 'esewa'; save(); toast('Payment saved'); go('trip', { tab: 'settle' }, true);
};
document.addEventListener('submit', e => { const f = e.target.closest('[data-f]'); if (!f || !FM[f.dataset.f]) return; e.preventDefault(); const b = f.querySelector('button:not([type=button])'); busy(b, () => FM[f.dataset.f]()) });
document.addEventListener('input', e => { const id = e.target.id; if (id === 'd1' || id === 'd2') { const b = $('#' + id + 'b'); if (b) b.textContent = realDate(e.target.value) ? bsTxt(e.target.value) : '' } if (id === 'fdt') { const b = $('#fdb'); if (b) b.textContent = realDate(e.target.value) ? bsTxt(e.target.value) : '' } if (id === 'code' || id === 'rc') e.target.value = e.target.value.toUpperCase() });
document.addEventListener('change', async e => {
  if (e.target.id === 'sk') { const r = $('#trRow'); if (r) r.hidden = !e.target.checked }
  const id = e.target.id, f = e.target.files && e.target.files[0]; if (!f) return; e.target.value = '';
  if (id === 'qrF') { const er = $('#qrErr'); er.textContent = 'Reading…'; try { const bm = await createImageBitmap(f), txt = await decodeImg(bm); if (!txt) { er.textContent = "Couldn't find a QR in that picture. Try a clearer screenshot."; return } if (txt.length > 1200) { er.textContent = "That QR holds too much to share."; return } S.me.qr = txt; save(); await pushProfile(); render(); toast('Payment QR saved') } catch { er.textContent = "Couldn't read that picture." } }
  if (id === 'syncF') { try { const s = (await f.text()).trim(), [, trip, data] = s.match(/^KB1\|([^|]+)\|(.+)$/s) || []; if (!trip) throw new Error("That isn't a KatiBho sync file."); const n = await unpackInto(trip, data); const t = tripOf(trip); t.lastPeer = { txt: n ? `Got ${n} new entr${n > 1 ? 'ies' : 'y'} from a file` : 'Already up to date', at: Date.now() }; save(); toast(t.lastPeer.txt); render() } catch (er) { errSet(er.message) } }
  if (id === 'rsF') { let o; try { o = JSON.parse(await f.text()) } catch { } if (!o || o.katibho !== 'backup') return errSet("That isn't a KatiBho backup file."); try { const c = normRec(($('#rc') || {}).value || ''); if (!c) return errSet('Type your recovery code above first, then pick the file.'); let b; try { b = await openBackup(c, o.blob) } catch { return errSet("That code doesn't open this backup.") } await restoreFrom(b, c); syncAll(); toast('Welcome back, ' + S.me.name); go('trips', {}, true) } catch (er) { errSet(er.message) } }
});

/* ───────── start ───────── */
let pendingJoin = null;
function readHash() { const m = location.hash.match(/join=([A-Za-z0-9-]{6,8})/); if (m) { try { history.replaceState(null, '', location.pathname + location.search) } catch { } return normCode(m[1]) } return null }
/* phones that were inside the old pretend-phones demo go back to their own data */
if (CFG.demo) { for (const x of slots()) if (x.s.startsWith('demo-')) ls.del(PKEY(x.s)); ls.del(DEMO_DB); CFG.server = CFG.realServer && CFG.realServer !== 'demo' ? CFG.realServer : 'auto'; SLOT = CFG.realSlot && !String(CFG.realSlot).startsWith('demo-') ? CFG.realSlot : 'a'; ls.set(SLOT_KEY, SLOT); delete CFG.demo; delete CFG.realSlot; delete CFG.realServer; saveCfg() }
load();
pendingJoin = readHash();
if (!S.me) go('welcome', {}, true); else if (pendingJoin) { const c = pendingJoin; pendingJoin = null; go('join', { code: c }, true) } else if (S.cur && S.trips[S.cur]) go('trip', {}, true); else go('trips', {}, true);
{ const sp = $('#splash'); if (sp) { sp.classList.add('out'); setTimeout(() => sp.remove(), 400) } } /* first screen is drawn: fade the loading screen */
detectApi(true).then(() => { if (R.s === 'profile' || R.s === 'trip') render(); syncAll() });
setInterval(() => { if (document.visibilityState === 'visible' && S.me) { if (R.s === 'trip' || R.s === 'invite' || R.s === 'approve') { if (S.cur) syncTrip(S.cur) } if (S.joins.length) pollJoins() } }, 8000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.me) syncAll() });
addEventListener('online', () => { apiState.checked = 0; syncAll() });
addEventListener('offline', () => { apiState.checked = 0; refreshChip() });
addEventListener('pageshow', e => { if (e.persisted && S.me) { apiState.checked = 0; syncAll() } }); /* iPhone brought the page back from memory */
addEventListener('storage', e => { if (e.key === PKEY(SLOT)) { load(); RT.clear(); if (!FORMS.includes(R.s)) render() } });
addEventListener('hashchange', () => { const c = readHash(); if (c && S.me) go('join', { code: c }) });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); /* ask the browser not to clear our data */
/* updates: iPhone wakes a Home Screen app from memory instead of restarting it, so look for a new
   version every time the app comes to the front, and switch to it as soon as nobody is typing */
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }) })).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { newVersion = true; if (!FORMS.includes(R.s)) location.reload() } });
}
