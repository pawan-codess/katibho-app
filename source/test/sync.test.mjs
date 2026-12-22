/* Offline sync: several phones add, edit and delete while offline, then sync in
   every order (server, QR, file). Nothing may be lost or counted twice, and every
   phone must end up showing exactly the same trip.
   Each phone runs the real app code (core.js + sync.js) in its own sandbox with
   its own storage and clock, against one shared copy of the real server. */
import fs from 'node:fs'; import vm from 'node:vm'; import { kbHandle, sqliteDB } from './devserver.mjs';
const code = ['core.js', 'sync.js'].map(f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).join('\n');
let pass = 0, fail = 0; const ok = (c, m, info) => { c ? pass++ : (fail++, console.log('FAIL', m, info === undefined ? '' : JSON.stringify(info).slice(0, 300))) };

let DB = sqliteDB();
function phone(name, { clock = 0 } = {}) {
  const store = {}, P = { name, online: true, dropReply: false };
  class PDate extends Date { constructor(...a) { a.length ? super(...a) : super(Date.now() + P.clock) } static now() { return Date.now() + P.clock } }
  P.clock = clock;
  const ctx = vm.createContext({
    crypto, TextEncoder, TextDecoder, Response, Request, Blob, URL, AbortSignal, AbortController, CompressionStream, DecompressionStream, btoa, atob, console, Date: PDate,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { if (P.full) throw new Error('QuotaExceededError'); store[k] = String(v) }, removeItem: k => { delete store[k] }, key: i => Object.keys(store)[i], get length() { return Object.keys(store).length } },
    navigator: { onLine: true }, location: { protocol: 'https:', origin: 'https://kb.test', href: 'https://kb.test/' },
    setTimeout: () => 0, clearTimeout: () => { }, /* no background syncs: the test decides when each phone syncs */
    async fetch(url, init) {
      if (!P.online) throw new TypeError('Load failed');
      if (P.fail && String(url).includes(P.fail)) return new Response(JSON.stringify({ error: 'server error' }), { status: 500 });
      const r = await kbHandle(new Request(url, init), { DB });
      if (P.dropReply && init && init.method === 'POST') throw new TypeError('connection lost'); /* server got it, phone never heard back */
      return r;
    },
    toast() { }, refresh() { }, refreshChip() { }, go() { }
  });
  ctx.window = ctx;
  vm.runInContext(code + ';load()', ctx);
  P.run = js => vm.runInContext(`(async () => { ${js} })()`, ctx);
  P.store = store;
  return P;
}
/* the trip as this phone shows it: everything that matters for money */
async function seen(P) {
  return JSON.parse(await P.run(`const v = view(T()); return JSON.stringify({
    exp: v.exp.map(e => [e.id, e.desc, e.amt, e.by, JSON.stringify(e.shares)]).sort(),
    total: total(v), bal: bal(v), members: v.live.map(m => m.name).sort(), plan: plan(v).map(p => [p.from, p.to, p.amt]) })`));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sync = P => P.run(`apiState.checked = 0; await detectApi(true); for (const id of Object.keys(S.trips)) await syncTrip(id); await pollJoins()`);
async function syncAll(ps, rounds = 2) { for (let r = 0; r < rounds; r++) for (const p of ps) await sync(p) }
async function start(P) { await P.run(`const k = await newSignKeys(); S = blankState(); S.me = { id: 'u' + rid(12), name: ${JSON.stringify(P.name)}, ...k, rec: newRecovery(), tags: [], bank: '', esewa: '', qr: '' }; save()`) }
const add = (P, desc, rs, opt = {}) => P.run(`const t = T(), v = view(t), id = ${JSON.stringify(opt.id || '')} || 'e' + rid(10), amt = ${rs * 100};
  const who = ${JSON.stringify(opt.who || null)} || v.live.map(m => m.id);
  await addOp(t, 'exp', { id, desc: ${JSON.stringify(desc)}, amt, cat: ${JSON.stringify(opt.cat || 'food')}, by: ${opt.by ? JSON.stringify(opt.by) : 'S.me.id'}, date: today(), shares: splitEq(amt, who), flags: [] }); return id`);
const edit = (P, id, rs, desc) => P.run(`const t = T(), v = view(t), e = v.exp.find(x => x.id === ${JSON.stringify(id)}); if (!e) return 'missing';
  const amt = ${rs * 100}; await addOp(t, 'exp', { id: e.id, desc: ${JSON.stringify(desc)} || e.desc, amt, cat: e.cat, by: e.by, date: e.date, shares: splitEq(amt, Object.keys(e.shares)), flags: e.flags }); return 'ok'`);
const del = (P, id) => P.run(`await addOp(T(), 'del', { id: ${JSON.stringify(id)} })`);
const myId = P => P.run('return S.me.id');
const expOf = async (P, desc) => (await seen(P)).exp.filter(e => e[1] === desc);

/* a group: owner A creates the trip, the others join by code and are let in */
async function group(names, { clocks = {} } = {}) {
  DB = sqliteDB();
  const ps = names.map(n => phone(n, { clock: clocks[n] || 0 }));
  for (const p of ps) await start(p);
  const [A, ...rest] = ps;
  await A.run(`await detectApi(true); await createTrip({ name: 'Annapurna Circuit', start: today(), end: '', solo: false, kitty: true }); await syncTrip(S.cur)`);
  const inv = JSON.parse(await A.run(`return JSON.stringify(await makeInvite(T()))`));
  for (const p of rest) {
    await p.run(`await detectApi(true); const i = await lookCode(${JSON.stringify(inv.code)}); await askJoin(${JSON.stringify(inv.code)}, i.title, i.owner)`);
    await A.run(`await syncTrip(S.cur); const t = T(); for (const q of [...t.reqs]) await answerReq(t, q, true)`);
    await sync(p);
  }
  await syncAll(ps);
  return ps;
}
const offline = (...ps) => ps.forEach(p => p.online = false), online = (...ps) => ps.forEach(p => p.online = true);
async function converged(ps, label) {
  const views = await Promise.all(ps.map(seen));
  ok(views.every(v => same(v, views[0])), label + ': every phone shows the same trip', views.map(v => [v.exp.length, v.total]));
  ok(Object.values(views[0].bal).reduce((a, b) => a + b, 0) === 0, label + ': balances add up to zero', views[0].bal);
  return views[0];
}

/* 1. everyone adds offline, then syncs in different orders */
{
  const ps = await group(['Sita', 'Ramesh', 'Pooja']), [A, B, C] = ps;
  ok((await seen(B)).members.length === 3 && (await seen(C)).members.length === 3, 'three people in the trip');
  offline(A, B, C);
  await add(A, 'Jeep to Besisahar', 6000); await add(A, 'Dal bhat, Bhulbhule', 1500);
  await add(B, 'Teahouse, Chame', 4500); await add(B, 'Apple pie, Manang', 900);
  await add(C, 'ACAP permit', 9000); await add(C, 'Hot shower', 300);
  ok((await seen(A)).exp.length === 2, 'offline: each phone sees only its own entries');
  ok(JSON.parse(await B.run('return JSON.stringify(onlyHere())')).n === 2, 'phone knows 2 entries are only on it');
  online(C); await sync(C); online(A); await sync(A); online(B); await syncAll([B, A, C]);
  const v = await converged(ps, 'offline adds');
  ok(JSON.parse(await B.run('return JSON.stringify(onlyHere())')).n === 0, 'after syncing nothing is only on the phone');
  ok(v.exp.length === 6 && v.total === (6000 + 1500 + 4500 + 900 + 9000 + 300) * 100, 'all 6 entries arrive once', v.exp.length);
}

/* 2. the same expense edited on two phones while offline */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps;
  const id = await add(B, 'Jeep to Jomsom', 15000); await syncAll(ps);
  offline(A, B);
  await edit(B, id, 16000); /* Ramesh fixes the amount */
  await new Promise(r => setTimeout(r, 5));
  await edit(A, id, 15500, 'Jeep to Jomsom (shared)'); /* the owner edits it too, a little later */
  online(A, B); await syncAll(ps);
  const v = await converged(ps, 'two edits');
  const e = v.exp.filter(x => x[0] === id);
  ok(e.length === 1 && e[0][2] === 1550000, 'one expense remains, with the later edit', e);
}

/* 3. deleted on one phone while another phone edits it offline */
{
  const ps = await group(['Sita', 'Ramesh', 'Pooja']), [A, B, C] = ps;
  const id = await add(B, 'Sekuwa', 2400); await syncAll(ps);
  offline(A, B);
  await del(B, id); /* Ramesh deletes his entry */
  await new Promise(r => setTimeout(r, 5));
  await edit(A, id, 2600); /* the owner, offline, edits it afterwards without knowing */
  online(A, B); await syncAll(ps);
  const v = await converged(ps, 'delete vs edit');
  ok(!v.exp.some(x => x[0] === id), 'a deleted expense stays deleted', v.exp);
  /* and nobody else can bring someone's deleted entry back under their own name */
  const id2 = await add(B, 'Raksi', 1200); await syncAll(ps); await del(B, id2); await syncAll(ps);
  await C.run(`const t = T(); await addOp(t, 'exp', { id: ${JSON.stringify(id2)}, desc: 'Raksi', amt: 120000, cat: 'food', by: S.me.id, date: today(), shares: { [S.me.id]: 120000 }, flags: [] })`);
  await syncAll(ps);
  ok(!(await seen(A)).exp.some(x => x[0] === id2), "a deleted entry can't be brought back by someone else");
}

/* 4. the same entries arrive several times: server, QR and file */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps;
  offline(A, B);
  await add(A, 'Chiya, Tatopani', 400); await add(A, 'Jeep, Ghasa', 3000);
  const pack = await A.run(`const t = T(); return t.id + '|' + await packTrip(t)`);
  const into = p => p.run(`const [id, data] = ${JSON.stringify(pack)}.split('|'); return await unpackInto(id, data)`);
  ok(await into(B) === 2, 'QR: friend gets 2 new entries');
  ok(await into(B) === 0, 'same QR again: nothing new');
  ok(await into(B) === 0, 'and once more by file: nothing new');
  ok((await seen(B)).exp.length === 2, 'no duplicates after three deliveries');
  online(A, B); await syncAll(ps);
  const v = await converged(ps, 'repeated delivery');
  ok(v.exp.length === 2 && v.total === 340000, 'server copy does not double them either', v.exp.length);
  const rows = await DB.prepare('SELECT COUNT(*) AS c FROM ops').bind().first();
  const recs = JSON.parse(await A.run('return T().recs.length'));
  ok(rows.c === recs, 'the server holds each entry exactly once', [rows.c, recs]);
}

/* 5. upload reaches the server but the reply is lost (bad signal on a pass) */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps;
  await add(B, 'Dal bhat, Thorong Phedi', 1800);
  B.dropReply = true; await sync(B); B.dropReply = false;
  ok(JSON.parse(await B.run('return (T().up || []).length')) > 0, 'phone still thinks it has to upload');
  await syncAll(ps);
  const v = await converged(ps, 'lost reply');
  ok(v.exp.filter(x => x[1] === 'Dal bhat, Thorong Phedi').length === 1, 'retried upload is not counted twice');
  ok(JSON.parse(await B.run('return (T().up || []).length')) === 0, 'nothing left waiting to upload');
}

/* 6. a new member's entries reach a phone before the owner's "let in" does */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps;
  const C = phone('Pooja'); await start(C);
  const inv = JSON.parse(await A.run(`return JSON.stringify(await makeInvite(T()))`));
  await C.run(`await detectApi(true); const i = await lookCode('${inv.code}'); await askJoin('${inv.code}', i.title, i.owner)`);
  await A.run(`await syncTrip(S.cur); const t = T(); for (const q of [...t.reqs]) await answerReq(t, q, true)`);
  await sync(C);
  const cId = await myId(C); offline(A, B, C);
  await add(C, 'Momo, Manang', 1200);
  /* Ramesh gets only Pooja's own entries by QR first (not the owner's) */
  const cRecs = await C.run(`return JSON.stringify(T().recs.filter(r => JSON.parse(r.o).by === S.me.id))`);
  const got = await B.run(`return await ingest(T(), ${cRecs})`);
  ok(got === 0 && JSON.parse(await B.run('return T().pend.length')) > 0, 'entries from someone not yet known are kept aside, not dropped');
  online(A, B, C); await syncAll([A, B, C]);
  const v = await converged([A, B, C], 'out of order');
  ok(v.exp.some(x => x[1] === 'Momo, Manang' && x[3] === cId), "Pooja's entry shows up once her 'let in' arrives");
}

/* 7. phones with wrong clocks */
{
  /* Ramesh owns the trip and his clock is a day behind; Pooja's is 5 hours ahead */
  const H = 3600e3, ps = await group(['Ramesh', 'Sita', 'Pooja'], { clocks: { Ramesh: -26 * H, Pooja: 5 * H } }), [A, B, C] = ps;
  const id = await add(C, 'Teahouse, Yak Kharka', 3000); await syncAll(ps);
  await edit(A, id, 3300); await syncAll(ps);
  let v = await converged(ps, 'wrong clocks');
  ok(v.exp.find(x => x[0] === id)[2] === 330000, "an edit made after seeing an entry wins, even if the phone's clock is behind", v.exp);
  offline(...ps);
  await add(B, 'Yak cheese', 700); await add(C, 'Snickers', 250); await add(A, 'Porter tip', 2000);
  online(...ps); await syncAll(ps);
  v = await converged(ps, 'wrong clocks offline');
  ok(v.exp.length === 4, 'nothing lost because of wrong clocks', v.exp.length);
}

/* 8. two people both record the same settle-up while offline */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps, a = await myId(A), b = await myId(B);
  await add(A, 'Jeep', 4000); await syncAll(ps);
  const pl = (await seen(B)).plan; ok(pl.length === 1 && pl[0][0] === b && pl[0][2] === 200000, 'Ramesh owes Sita 2,000');
  offline(A, B);
  const pay = P => P.run(`await addOp(T(), 'exp', { id: 's' + rid(10), desc: 'Payment', amt: 200000, cat: 'settle', by: '${b}', date: today(), shares: { '${a}': 200000 }, flags: [] })`);
  await pay(B); await pay(A); /* Ramesh taps "Mark as paid", Sita taps "Got it" */
  online(A, B); await syncAll(ps);
  await converged(ps, 'double settle');
  const dups = JSON.parse(await A.run('return JSON.stringify(dupes(view(T())).map(d => d.length))'));
  ok(dups.length === 1 && dups[0] === 2, 'the app spots the payment recorded twice', dups);
}

/* 9. removing a member never drops what they had already added */
{
  const ps = await group(['Sita', 'Ramesh', 'Pooja']), [A, B, C] = ps, c = await myId(C);
  offline(C);
  await add(C, 'Porter, day 1', 2500);
  await new Promise(r => setTimeout(r, 5));
  await A.run(`await addOp(T(), 'rm', { id: '${c}' })`);
  online(C); await syncAll(ps);
  const v = await converged(ps, 'removed member');
  ok(v.exp.some(x => x[1] === 'Porter, day 1'), 'what Pooja added before she was removed still counts');
  ok(!v.members.includes('Pooja'), 'Pooja is out of the trip');
}

/* 10. a phone wiped by iPhone comes back from the recovery code */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps;
  await add(B, 'Bus to Pokhara', 1200); await add(B, 'Lakeside dinner', 2600); await syncAll(ps);
  await B.run(`S.money.start.cash = 2000000; save(); await vaultPush()`);
  const rec = await B.run('return S.me.rec'), before = await seen(B);
  const B2 = phone('Ramesh (wiped)'); /* empty storage, like a wiped phone */
  await B2.run(`await detectApi(true); const c = normRec(${JSON.stringify(rec.toLowerCase())}), r = await recKeys(c), j = await api('GET', '/vault/' + r.id); await restoreFrom(await openBackup(c, j.blob), c)`);
  await sync(B2);
  ok(same(await seen(B2), before), 'everything comes back on the wiped phone');
  ok(JSON.parse(await B2.run('return S.money.start.cash')) === 2000000, 'My money comes back too');
}

/* 11. the disappearing trip: entries made offline, server backup taken before they uploaded, phone wiped */
{
  DB = sqliteDB(); const A = phone('Sita'); await start(A);
  await A.run(`await detectApi(true); await createTrip({ name: 'Langtang', start: today(), end: '', solo: true, kitty: false }); await syncTrip(S.cur)`);
  offline(A);
  for (const [d, rs] of [['Bus to Syabrubesi', 800], ['Dal bhat, Lama Hotel', 650], ['Teahouse, Langtang', 1500], ['Yak cheese', 400], ['Hot shower', 200]]) await add(A, d, rs);
  await A.run(`S.money.start.cash = 1000000; save()`);
  online(A); await A.run('await vaultPush()'); /* the backup gets out before the entries do */
  ok(!(await A.run('return S.vaultErr')), 'server backup worked');
  const rec = await A.run('return S.me.rec'), before = await seen(A);
  const A2 = phone('Sita (wiped)');
  const restore = P => P.run(`await detectApi(true); const c = normRec('${rec}'), r = await recKeys(c), j = await api('GET', '/vault/' + r.id); await restoreFrom(await openBackup(c, j.blob), c)`);
  await restore(A2); await sync(A2); /* the app syncs right after restoring */
  ok(same(await seen(A2), before), 'all 5 offline entries come back from the server backup', (await seen(A2)).exp.length);
  ok(JSON.parse(await A2.run('return S.money.start.cash')) === 1000000, 'My money comes back');
  await restore(A2); await sync(A2); ok(same(await seen(A2), before), 'restoring twice adds nothing twice');
  const rows = await DB.prepare('SELECT COUNT(*) AS c FROM ops').bind().first();
  ok(rows.c === JSON.parse(await A2.run('return T().recs.length')), 'restored phone uploads them, each once', rows.c);
  /* restoring onto a phone that already has someone else's trips is refused, and their trips stay */
  const B = phone('Ramesh'); await start(B); await B.run(`await createTrip({ name: 'Ramesh trek', start: today(), end: '', solo: true, kitty: false })`);
  let err = ''; try { await restore(B) } catch (e) { err = e.message }
  ok(/already has Ramesh's trips/.test(err) && (await B.run('return S.me.name')) === 'Ramesh' && JSON.parse(await B.run('return Object.keys(S.trips).length')) === 1, "restore won't wipe another person's trips", err);
}

/* 12. a failed server backup is noticed, not hidden */
{
  DB = sqliteDB(); const A = phone('Sita'); await start(A);
  A.fail = '/vault/'; await A.run('await vaultPush()');
  ok(!!(await A.run('return S.vaultErr')), 'failed backup is recorded');
  A.fail = ''; await A.run('await vaultPush()');
  ok(!(await A.run('return S.vaultErr')) && JSON.parse(await A.run('return S.vaultAt')) > 0, 'and cleared when the next backup works');
}

/* 13. the phone refuses to save (storage full) or the saved data can't be read */
{
  DB = sqliteDB(); const A = phone('Sita'); await start(A);
  await A.run(`await createTrip({ name: 'Rara Lake', start: today(), end: '', solo: true, kitty: false })`);
  A.full = true; await add(A, 'Flight to Talcha', 9000);
  await A.run('load()'); /* reading back after a failed save must give the newer copy */
  ok((await expOf(A, 'Flight to Talcha')).length === 1 && (await A.run('return storageOK')) === false, 'after a failed save the newer data is still what the app reads');
  A.full = false;
  const C = phone('Pooja'); C.store['kb2:p:a'] = '{"v":1,"me":{"name":"Poo'; /* cut off half way */
  await C.run('load()');
  ok((await C.run('return unreadable')) === true && C.store['kb2:unreadable:a'] === '{"v":1,"me":{"name":"Poo', 'unreadable saved data is kept aside, not overwritten');
}

/* 14. only the owner can make join codes and let people in */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps;
  let err = ''; try { await B.run('await makeInvite(T())') } catch (e) { err = e.message }
  ok(/only the trip owner/.test(err), "a member's phone can't make a join code", err);
  /* a trip made before owners had their own pass: the owner's next sync sets it up */
  await DB.prepare('DELETE FROM owners WHERE trip=?').bind(await A.run('return S.cur')).run().catch(() => { });
  await A.run('const t = T(); delete t.otok; delete t.oreg; save()'); await sync(A);
  ok(!!(await A.run('return (await makeInvite(T())).code')), 'older trip: owner can still make codes after syncing');
}

/* 15. the money maths */
{
  const P = phone('Maths');
  const pa = JSON.parse(await P.run(`return JSON.stringify(['1,250.5', '19.99', '0.1', '100', '1.005', '100abc', '', '-5', '12.'].map(pa))`));
  ok(same(pa, [125050, 1999, 10, 10000, null, null, null, null, 1200]), 'typed amounts become exact paisa, junk is refused', pa);
  const sp = JSON.parse(await P.run(`return JSON.stringify([splitEq(1000, ['a', 'b', 'c']), splitEq(1, ['a', 'b'])])`));
  ok(same(sp, [{ a: 334, b: 333, c: 333 }, { a: 1, b: 0 }]), 'equal split never loses a paisa', sp);
  /* random trips of 3, 9 and 20 people: paying the plan leaves everyone square */
  for (const n of [3, 9, 20]) {
    const res = JSON.parse(await P.run(`
      const ids = Array.from({ length: ${n} }, (_, i) => 'p' + i), v = { tr: 'p0', members: ids.map(id => ({ id, name: id, bank: ['Nabil', 'NIC Asia', ''][id.length % 3] })), exp: [] };
      let seed = ${n}; const rnd = k => (seed = (seed * 16807) % 2147483647) % k;
      for (let i = 0; i < ${n} * 4; i++) { const amt = 100 + rnd(500000), who = ids.filter(() => rnd(3)); if (!who.length) continue; v.exp.push({ cat: 'food', amt, by: ids[rnd(${n})], shares: splitEq(amt, who) }) }
      const b = bal(v), pl = plan(v); for (const p of pl) { b[p.from] += p.amt; b[p.to] -= p.amt }
      return JSON.stringify({ square: Object.values(b).every(x => x === 0), transfers: pl.length })`));
    ok(res.square && res.transfers < n, `${n} people: paying the plan settles everyone, in fewer than ${n} transfers`, res);
  }
  /* rounding write-off goes away with its payment */
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps, a = await myId(A), b = await myId(B);
  await add(A, 'Jeep', 4010); await syncAll(ps);
  await B.run(`const t = T(); await addOp(t, 'exp', { id: 's1paymentxx', desc: 'Payment', amt: 200000, cat: 'settle', by: '${b}', date: today(), shares: { '${a}': 200000 }, flags: [] }); await addOp(t, 'exp', { id: 'a1roundingx', desc: 'Rounding', amt: 500, cat: 'adj', by: '${b}', date: today(), shares: { '${a}': 500 }, flags: [], of: 's1paymentxx' })`);
  ok((await seen(B)).plan.length === 0, 'paid 2,000 of 2,005 with rounding: square');
  await del(B, 's1paymentxx'); await syncAll(ps);
  const v = await converged(ps, 'rounding');
  ok(v.plan.length === 1 && v.plan[0][2] === 200500, 'deleting the payment also removes its rounding, so 2,005 is owed again', v.plan);
}

/* 19. two copies with the same recovery code (Safari and the Home Screen app) never overwrite each other's backup */
{
  DB = sqliteDB(); const A = phone('Sita in Safari'); await start(A);
  const pers = (P, id) => P.run(`S.money.personal.push({ id: '${id}', desc: '${id}', amt: 50000, src: 'cash', date: today() }); save(); await vaultPush()`);
  await A.run('await detectApi(true)'); await pers(A, 'pA');
  const rec = await A.run('return S.me.rec');
  const restore = P => P.run(`await detectApi(true); const c = normRec('${rec}'), r = await recKeys(c), j = await api('GET', '/vault/' + r.id); await restoreFrom(await openBackup(c, j.blob), c); S.vaultRev = j.at; save()`);
  const H = phone('Sita on the Home Screen'); await restore(H);
  await H.run(`await createTrip({ name: 'Poon Hill', start: today(), end: '', solo: true, kitty: false })`); await pers(H, 'pH');
  await pers(A, 'pA2'); /* Safari is out of date and saves again */
  ok(!(await A.run('return S.vaultErr')), 'the out-of-date copy still backs up', await A.run('return S.vaultErr'));
  const W = phone('Sita, wiped'); await restore(W);
  const ids = P => P.run('return JSON.stringify(S.money.personal.map(x => x.id).sort())');
  ok(await ids(W) === JSON.stringify(['pA', 'pA2', 'pH']), "the backup has both copies' private entries", await ids(W));
  ok((await W.run('return JSON.stringify(Object.values(S.trips).map(t => t.title))')).includes('Poon Hill'), 'and the trip made in the Home Screen app');
  await H.run(`S.gone = [...(S.gone || []), 'pA']; S.money.personal = S.money.personal.filter(x => x.id !== 'pA'); save(); await vaultPush()`);
  await pers(A, 'pA3'); const W2 = phone('Sita, wiped again'); await restore(W2);
  ok(await ids(W2) === JSON.stringify(['pA2', 'pA3', 'pH']), 'an entry deleted on one copy stays deleted', await ids(W2));
}

/* 20. a member can't edit their own expense into someone else's payment */
{
  const ps = await group(['Sita', 'Ramesh']), [A, B] = ps;
  const sita = await A.run('return S.me.id'), ram = await B.run('return S.me.id');
  await B.run(`await addOp(T(), 'exp', { id: 'e1', desc: 'Momo', amt: 60000, cat: 'food', by: '${ram}', date: today(), shares: { '${sita}': 30000, '${ram}': 30000 }, flags: [] })`);
  await B.run(`await addOp(T(), 'exp', { id: 'e1', desc: 'Momo', amt: 60000, cat: 'food', by: '${sita}', date: today(), shares: { '${sita}': 30000, '${ram}': 30000 }, flags: [] })`);
  await B.run(`await addOp(T(), 'exp', { id: 'e1', desc: 'Momo', amt: 60000, cat: 'settle', by: '${ram}', date: today(), shares: { '${sita}': 60000 }, flags: [] })`);
  await syncAll(ps); const v = await seen(A), e = v.exp.find(x => x[0] === 'e1');
  ok(e && e[3] === ram && e[1] === 'Momo' && JSON.parse(e[4])[ram] === 30000, 'the edits that change who paid, or turn it into a payment, are ignored', e);
}

console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
