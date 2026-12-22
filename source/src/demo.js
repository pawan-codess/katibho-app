/* ───────── demo trip: lives on this phone only, never sent to the server or the backup ───────── */
const DEMO_NAME = 'Demo Annapurna Trek';
const signAs = async (sk, s) => b64u(await crypto.subtle.sign(ECS, await imp('sk', sk), TE.encode(s)));
async function loadDemo() {
  const old = Object.values(S.trips).find(t => t.demo); if (old) { S.cur = old.id; save(); tab = 'home'; go('trip', {}, true); return }
  const me = { id: S.me.id, sk: S.me.sk, pk: S.me.pk, n: S.me.name };
  const P = [me]; for (const n of ['Sita', 'Ramesh', 'Pooja']) P.push({ id: 'u' + rid(12), n, ...(await newSignKeys()) });
  const [, sita, ramesh, pooja] = P, d0 = new Date(); d0.setDate(d0.getDate() - 4);
  const date = day => { const d = new Date(d0); d.setDate(d.getDate() + day); return iso(d) };
  const base = d0.getTime(); let tick = 0; const recs = [];
  const op = async (who, k, d, day = 0) => { const o = JSON.stringify({ id: 'o' + rid(12), t: base + day * 864e5 + (tick++) * 60e3, by: who.id, k, d }); recs.push({ o, s: await signAs(who.sk, o) }) };
  await op(me, 'trip', { name: DEMO_NAME, start: date(0), end: date(6), solo: false, kitty: false, round: 10, ownerName: me.n, tr: me.id });
  for (const m of P) { if (m !== me) await op(me, 'mem', { id: m.id, name: m.n, pk: m.pk }); await op(m, 'prof', m === me ? profD() : { name: m.n, bank: '', esewa: '', qr: '', tags: m === pooja ? ['veg'] : [] }) }
  const all = P.map(m => m.id);
  const ex = (day, by, desc, rs, cat, ids = all, flags = []) => op(by, 'exp', { id: 'e' + rid(10), desc, amt: rs * 100, cat, by: by.id, date: date(day), shares: splitEq(rs * 100, ids), flags }, day);
  await ex(0, sita, 'Bus Kathmandu to Pokhara', 4400, 'transport');
  await ex(0, me, 'Dal bhat dinner, Lakeside', 2600, 'food');
  await ex(0, ramesh, 'Guest house, Pokhara', 3200, 'hotel');
  await ex(1, pooja, 'ACAP permits and TIMS cards', 12000, 'permit');
  await ex(1, me, 'Jeep Pokhara to Nayapul', 6000, 'transport');
  await ex(1, sita, 'Teahouse, Ulleri', 2400, 'hotel');
  await ex(2, ramesh, 'Chiya and khaja, Ghorepani', 1100, 'food');
  await ex(2, me, 'Sekuwa at Tadapani', 1800, 'food', all.filter(id => id !== pooja.id), ['meat']);
  await ex(3, pooja, 'Hot showers and Wi-Fi', 800, 'gear');
  await ex(3, sita, 'Teahouse, Chhomrong', 2800, 'hotel');
  const id = 't' + rid(15);
  S.trips[id] = { id, demo: 1, key: b64u(crypto.getRandomValues(new Uint8Array(32))), token: rid(24), owner: me.id, ownerPk: me.pk, title: DEMO_NAME, recs, up: [], seq: 0, ver: 1, made: Date.now() };
  S.cur = id; save(); tab = 'home'; go('trip', {}, true);
  toast('Demo trip loaded. Only on this phone, delete it any time.');
}
function deleteDemo() { const t = T(); if (!t || !t.demo) return; delete S.trips[t.id]; S.cur = null; save(); toast('Demo trip deleted'); go('trips', {}, true) }
