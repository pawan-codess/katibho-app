/* ───────── screens ───────── */
let R = { s: 'welcome' }, tab = 'home';
const V = () => view(T());
const FORMS = ['add', 'newtrip', 'profile', 'tripset', 'collect', 'mstart', 'mmove', 'mpers', 'paid', 'restore', 'welcome']; /* screens where someone may be typing */
let newVersion = false; /* a new version is ready: load it at the next screen change that's safe */
function go(s, p = {}, replace) { const ts = $('#toast'); if (ts && !ts.hidden && Date.now() - toastAt > 400) { clearTimeout(toastT); ts.hidden = true } if (newVersion && !FORMS.includes(s)) { R = { s, ...p }; try { history.replaceState({ R, tab }, '') } catch { } location.reload(); return } R = { s, ...p }; if (s === 'trip' && p.tab) tab = p.tab; try { history[replace ? 'replaceState' : 'pushState']({ R, tab }, '') } catch { } render(); window.scrollTo(0, 0) }
addEventListener('popstate', e => { if (e.state && e.state.R) { R = e.state.R; tab = e.state.tab || tab } else R = { s: S.me ? 'trips' : 'welcome' }; stopCam(); stopFrames(); render() });
const back = (to = 'trip') => `<button class="ib" data-a="back" data-to="${to}" aria-label="Back">${ico('back', 24)}</button>`;
const homeLogo = () => `<button class="tlogo" data-a="go" data-to="trips" aria-label="All trips">${LOGO(30)}</button>`;
const topBar = (title, to, right = '') => `<div class="top">${back(to)}<button class="tlogo" data-a="go" data-to="trips" aria-label="All trips">${LOGO(26)}</button><h1>${esc(title)}</h1>${right}</div>`;
/* the same bottom bar on every main screen, with one big add button in the middle */
function navHTML(cur) {
  const tab1 = ([k, n]) => `<button data-a="nav" data-v="${k}" ${cur === k ? 'aria-current="page"' : ''}>${n}</button>`;
  return `<nav class="nav" aria-label="Main"><div>${tab1(['trip', 'Trip'])}${tab1(['settle', 'Settle'])}<button class="fab" data-a="sheet" aria-label="Add" aria-haspopup="dialog">${ico('plus', 30, 2.8)}</button>${tab1(['money', 'My money'])}${tab1(['you', 'You'])}</div></nav>`;
}
/* what the add button offers */
function sheetHTML() {
  const t = T(), v = t && view(t);
  const row = (a, ic, title, sub, to = '') => `<button class="shr" data-a="${a}" ${to ? `data-to="${to}"` : ''}><span class="ic">${ico(ic, 22)}</span><span style="flex:1;min-width:0"><b>${title}</b><span>${sub}</span></span></button>`;
  return `<div class="sheet" data-a="unsheet"><div class="sh" role="dialog" aria-label="Add" data-a="noop">
  ${t ? row('add', isSolo(v) ? 'user' : 'users', 'Expense', esc(v.name) + (isSolo(v) ? '' : ' · split with the group')) : ''}
  ${row('go', 'lock', 'Personal expense', 'Only you see it, in My money', 'mpers')}
  ${row('go', 'plus', 'New trip', 'A trek or trip, alone or with friends', 'newtrip')}
  ${row('joincode', 'addp', 'Join a trip', 'Type the code a friend sent you')}
  <button class="lnk mt8" style="width:100%" data-a="unsheet">Close</button></div></div>`;
}
const chip = (t, on, attrs = '') => `<button type="button" class="chip" aria-pressed="${!!on}" ${attrs}>${t}</button>`;
const pressed = el => el.getAttribute('aria-pressed') === 'true';
const pick = (el, sel) => $$(sel).forEach(b => b.setAttribute('aria-pressed', b === el)); /* one choice out of a row */
const amtIn = (id, val = '') => `<div class="amt"><span>Rs.</span><input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(val)}" placeholder=""></div>`;
const srcChips = (cur, a) => `<div class="chips">${Object.entries(SRC).map(([k, n]) => chip(n, cur === k, `data-a="${a}" data-k="${k}"`)).join('')}</div>`;
const fileName = v => v.name.replace(/[^\w\- ]+/g, '').trim() || 'Trip';
let toastT;
let toastAt = 0;
function toast(msg, undo, label = 'Undo') { toastAt = Date.now(); let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el) } el.innerHTML = `<span style="flex:1">${esc(msg)}</span>${undo ? `<button>${esc(label)}</button>` : ''}`; el.hidden = false; if (undo) el.querySelector('button').onclick = () => { clearTimeout(toastT); el.hidden = true; undo() }; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, undo ? 6000 : 3500) }
const busy = async (btn, fn) => { if (btn) { btn.disabled = true; btn.dataset.t = btn.innerHTML; btn.innerHTML = 'One moment…' } try { return await fn() } catch (e) { const er = $('#err'); if (er) er.textContent = e.message || 'Something went wrong'; else toast(e.message || 'Something went wrong') } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = btn.dataset.t } } };
function chipHTML(t) {
  const st = t.demo ? `<span>${ico('lock', 14)} Demo, only on this phone</span>` : t.err === 'removed' ? `<span class="bad">${ico('x', 14, 2.6)} You're no longer in this trip</span>` : !t.reg && t.owner === S.me.id && apiState.mode === 'none' ? `<span>${ico('lock', 14)} On this phone only</span>` : (t.up || []).length ? `<span class="warn">${ico('cloud', 14)} ${(t.up || []).length} waiting to sync${t.err === 'offline' ? ' · offline' : ''}</span>` : t.synced ? `<span class="ok">${ico('check', 14, 2.8)} Synced ${ago(t.synced)}</span>` : `<span>${ico('cloud', 14)} Not synced yet</span>`;
  return st;
}
/* iPhone has no install button, and Safari and the Home Screen app keep separate data */
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const INAPP = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const HOW_ADD = `tap Share <span style="display:inline-block;vertical-align:-3px">${ico('share', 17)}</span> at the bottom of Safari, then <b>Add to Home Screen</b>`;
/* reminders that protect against the phone clearing KatiBho's data (iPhone does this to web apps left unopened) */
function nudgeHTML(full) {
  const slim = (txt, a, label, more = '') => full ? `<div class="nudge mt12"><span>${txt}</span><button class="lnk" data-a="${a}">${label}</button>${more}</div>` : '';
  const box = (txt, a, label, more = '') => `<div class="banner mt12" style="flex-wrap:wrap;gap:4px 16px"><span style="flex:1 1 100%;line-height:1.45">${txt}</span><button class="lnk" style="min-height:40px" data-a="${a}">${label}</button>${more}</div>`;
  if (!storageOK) return box("This phone won't let KatiBho save any more, so new entries will be lost when you close the app. Save a backup file now, then free up space on the phone.", 'bkfile', 'Save backup file');
  const h = onlyHere();
  if (h.n && Date.now() - h.since > 864e5) return box(`${h.n} entr${h.n > 1 ? 'ies' : 'y'} since ${dshort(iso(new Date(h.since)))} ${h.n > 1 ? 'are' : 'is'} only on this phone. Save a backup file in case the phone clears KatiBho's data.`, 'bkfile', 'Save backup file');
  if (S.vaultErr && !((S.fileAt || 0) > S.vaultErrAt) && Object.values(S.trips).some(t => t.recs.length > 2)) return box("KatiBho couldn't back up to the server just now. Save a backup file so a cleared phone can't lose your trips.", 'bkfile', 'Save backup file');
  if (!S.me.recOk && Object.values(S.trips).some(t => t.recs.length > 2)) return slim('Save your recovery code: it brings your trips back if this phone loses them.', 'showrec', 'Show it');
  if (IOS && !INAPP && !S.homeNo) return R.homeHow ? (full ? box(`Put KatiBho on your Home Screen, where Safari can't clear it: ${HOW_ADD}. Then bring your trips over with your recovery code.`, 'showrec', 'Show my code', '<button class="lnk" style="min-height:40px" data-a="homeno">Not now</button>') : '') : slim("Add KatiBho to your Home Screen so Safari can't clear it.", 'homehow', 'How', '<button class="lnk" data-a="homeno">Not now</button>');
  return '';
}
const unsent = () => Object.values(S.trips).reduce((n, t) => n + (t.up || []).length, 0);
function refreshChip() { const el = $('#chip'), t = T(); if (el && t) el.innerHTML = chipHTML(t) }
function refresh() { if (['trip', 'trips', 'invite', 'approve', 'wait', 'log'].includes(R.s)) render() }

const SC = {};
SC.welcome = () => `<div class="scr">
  <div style="margin-top:56px">${LOGO(64)}</div>
  <p class="kati mt24" style="font-size:60px">कति भो?</p>
  <p class="mt4 xb s17 mu" style="font-family:Mukta,sans-serif;font-size:20px">हिसाब किताब अब सजिलो</p>
  <p class="mt16 s17" style="line-height:1.45">Split trips with friends, or keep your own spending straight.</p>
  ${unreadable ? `<div class="banner mt16" style="background:#FBEAE6;line-height:1.45">KatiBho couldn't read what was saved on this phone. A copy is kept. If you had trips here, tap "I have a recovery code" below to get them back.</div>` : ''}
  ${IOS && !INAPP ? `<p class="banner mt16" style="display:block;line-height:1.45">On iPhone, add KatiBho to your Home Screen before you start: ${HOW_ADD}, and open it from there. Trips you start here in Safari stay in Safari.</p>` : IOS ? `<p class="banner mt16" style="display:block;line-height:1.45">Used KatiBho in Safari before? Those trips don't move here by themselves. Tap "I have a recovery code" below to bring them over.</p>` : ''}
  <button class="btn2 mt20" data-a="demo">See it working: load the demo trip</button>
  <p class="hint" style="text-align:center">An Annapurna trek with three pretend friends. It stays on this phone and you can delete it any time.</p>
  <div class="grow" style="min-height:32px"></div>
  <form data-f="start"><label class="lbl" for="nm">What should friends call you?</label>
  <input class="inp" id="nm" maxlength="40" autocomplete="nickname" required placeholder="Your name">
  <p class="err" id="err"></p>
  <button class="btn mt12" style="width:100%">Start</button></form>
  <p class="mt12 s14 mu" style="text-align:center">No sign-up. <button class="lnk" style="display:inline-flex;vertical-align:middle;padding:0 2px" data-a="go" data-to="restore">I have a recovery code</button></p>
</div>`;
SC.restore = () => `<div class="scr">${topBar('Restore', S.me ? 'profile' : 'welcome')}
  <p class="s16" style="line-height:1.5">Type the recovery code from your old phone. Your trips and your private money tracker come back.</p>
  <form data-f="restore" class="mt20"><label class="lbl" for="rc">Recovery code</label><input class="inp code" id="rc" placeholder="KATI-XXXX-XXXX-XXXX" autocomplete="off" required>
  <p class="err" id="err"></p><button class="btn mt12" style="width:100%">Restore</button></form>
  <p class="mt24 s14 mu">No internet, or saved a backup file instead?</p>
  <label class="btn2 mt8" style="cursor:pointer">${ico('file')} Restore from a backup file<input type="file" id="rsF" accept=".katibho,application/json,text/plain" class="sr"></label>
  <p class="hint">Type the recovery code above first; it unlocks the file.</p>
</div>`;
function tripRow(t) {
  const v = view(t), me = S.me.id, tot = total(v), solo = isSolo(v);
  let st = '', sc = 'mu';
  if (t.err === 'removed') { st = 'Removed'; sc = 'bad' }
  else if (solo) st = 'Only you';
  else { const p = plan(v), o = p.filter(x => x.from === me).reduce((a, x) => a + x.amt, 0), g = p.filter(x => x.to === me).reduce((a, x) => a + x.amt, 0); if (o) { st = 'You owe ' + num(o); sc = 'warn' } else if (g) { st = 'You get ' + num(g); sc = 'ok' } else if (v.exp.length) { st = 'Settled'; sc = 'ok' } else st = v.live.length + ' people' }
  const meta = t.demo ? 'Demo, only on this phone' : solo ? 'Just me' + (v.start ? ' · ' + dshort(v.start) : '') : `${v.live.length} people${v.start ? ' · ' + dshort(v.start) + (v.end && v.end !== v.start ? '–' + dshort(v.end) : '') : ''}`;
  return `<button class="tr" data-a="open" data-id="${esc(t.id)}"><span class="ic">${ico(solo ? 'user' : 'users', 22)}</span><span style="flex:1;min-width:0"><span class="b s17" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v.name)}</span><span class="s14 mu" style="display:block">${esc(meta)}</span></span><span style="text-align:right"><span class="xb s17" style="display:block">${num(tot)}</span><span class="s13 b ${sc}" style="display:block">${esc(st)}</span></span></button>`;
}
SC.trips = () => {
  const ts = Object.values(S.trips).sort((a, b) => (b.made || 0) - (a.made || 0));
  const waits = S.joins.map(j => `<div class="tr"><span class="ic">${ico('clock', 22)}</span><span style="flex:1"><span class="b s17" style="display:block">${esc(j.title)}</span><span class="s14 ${j.declined ? 'bad' : 'mu'}">${j.declined ? esc(j.owner) + " didn't let you in" : j.gone ? 'This request has expired' : 'Waiting for ' + esc(j.owner)}</span></span><button class="lnk" data-a="${j.declined || j.gone ? 'dropjoin' : 'waitjoin'}" data-id="${esc(j.reqId)}">${j.declined || j.gone ? 'Remove' : 'Open'}</button></div>`).join('');
  return `<div class="scr hasnav">
  ${CFG.server === 'demo' ? `<div class="banner demo mt4" style="margin-bottom:12px">${ico('gear', 18)}<span style="flex:1">Test server in this browser · <b>${esc(S.me.name)}'s phone</b></span><button class="lnk" style="min-height:32px" data-a="go" data-to="profile">Switch</button></div>` : ''}
  <div class="row">${LOGO(32)}<p class="xb" style="flex:1;font-size:18px">Namaste, ${esc(S.me.name)}</p></div>
  <form data-f="code" class="mt24 row" style="gap:10px"><label for="code" class="sr">Join code</label><input class="inp code" id="code" placeholder="Have a code? 7QM-4PH" autocomplete="off" style="flex:1"><button class="gbtn" style="padding:0 20px">Join</button></form>
  <p class="err" id="err"></p>${nudgeHTML(true)}
  ${ts.length || waits ? `<h2 class="s14 b mu mt24">Your trips</h2><div>${waits}${ts.map(tripRow).join('')}</div>` : `<div class="grow" style="display:grid;place-items:center;text-align:center"><p class="mu s16" style="max-width:280px;line-height:1.5">No trips yet. Start one, or type the code a friend sent you.</p></div>`}
  <div class="grow"></div>
  <button class="btn mt20" data-a="go" data-to="newtrip">${ico('plus')} New trip</button>
  ${ts.some(t => t.demo) ? '' : `<button class="lnk mt8" style="align-self:center" data-a="demo">Load demo trip</button>`}
</div>${navHTML('')}`;
};
SC.newtrip = () => `<div class="scr">${topBar('New trip', 'trips')}
  <form data-f="newtrip" style="display:flex;flex-direction:column;flex:1">
  <label class="lbl" for="tn">Trip name</label><input class="inp" id="tn" maxlength="60" required placeholder="e.g. Mustang Road Trip">
  <label class="lbl mt20" for="d1">Starts</label><input class="inp" type="date" id="d1" value="${today()}"><p class="hint" id="d1b">${bsTxt(today())}</p>
  <label class="lbl mt12" for="d2">Ends (if you know)</label><input class="inp" type="date" id="d2"><p class="hint" id="d2b"></p>
  <p class="lbl mt20">Who's it for?</p>
  <div class="g2"><button type="button" class="chip" style="min-height:76px;border-radius:16px;flex-direction:column;align-items:flex-start;justify-content:center;padding:10px 14px" data-a="who" data-v="solo" aria-pressed="false">Just me<span class="s13 mu" style="font-weight:500">Track my spending</span></button>
  <button type="button" class="chip" style="min-height:76px;border-radius:16px;flex-direction:column;align-items:flex-start;justify-content:center;padding:10px 14px" data-a="who" data-v="group" aria-pressed="true">With friends<span class="s13" style="font-weight:500;opacity:.85">Split and settle</span></button></div>
  <label class="tog mt12" id="kitRow"><span style="flex:1"><span class="b s16" style="display:block">Shared kitty (chanda)</span><span class="s13 mu">Everyone puts cash in one pool you hold</span></span><input type="checkbox" id="kit"></label>
  <div class="grow"></div>
  <p class="err" id="err"></p>
  <p class="s14 mu mt16">You can invite friends any time, even to a "just me" trip.</p>
  <button class="btn mt12">Create trip</button></form>
</div>`;
function recCard(me) {
  return `<div class="card"><p class="row b s15" style="gap:8px">${ico('lock', 18)} Recovery code</p>
  <p class="xb mt8" style="font-size:22px;letter-spacing:.04em" id="recCode">${R.showRec ? esc(me.rec) : 'KATI-••••-••••-••••'}</p>
  <p class="s14 mu mt4" style="line-height:1.4">The only way back into your trips on a new phone. Keep it somewhere safe and don't share it.</p>
  <div class="g2 mt12"><button class="btn2 sm" data-a="rec">${R.showRec ? 'Copy' : 'Show'}</button><button class="btn2 sm" data-a="bkfile">Save backup file</button></div>
  <p class="hint">${S.vaultErr ? `<span class="bad">The last server backup failed (${esc(S.vaultErr)}). Save a backup file to be safe.</span>${S.vaultAt ? ' Last good one ' + ago(S.vaultAt) + '.' : ''}` : S.vaultAt ? 'Backed up to the server ' + ago(S.vaultAt) : apiState.mode === 'none' ? 'No server: save a backup file now and then.' : 'Backs up to the server automatically.'}</p>
  ${R.showRec && !me.recOk ? `<button class="btn sm mt12" style="width:100%" data-a="recok">I've written it down</button>` : ''}</div>`;
}
SC.profile = () => {
  const me = S.me, sv = CFG.server || 'auto';
  return `<div class="scr hasnav"><div class="top" style="margin-left:0">${homeLogo()}<h1>You</h1></div>
  ${recCard(me)}
  <form data-f="prof" class="mt24">
  <label class="lbl" for="pn">Your name (friends see this)</label><input class="inp" id="pn" maxlength="40" value="${esc(me.name)}" required>
  <h2 class="s14 b mu mt24">How friends pay you</h2>
  <div class="g2 mt8"><div><label class="lbl" for="pe">eSewa / Khalti ID</label><input class="inp" id="pe" inputmode="tel" maxlength="20" value="${esc(me.esewa || '')}" placeholder="98XXXXXXXX"></div>
  <div><label class="lbl" for="pb">Bank</label><select class="inp" id="pb" style="padding:0 10px"><option value="">—</option>${BANKS.map(b => `<option ${me.bank === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div></div>
  <div class="row mt16" style="align-items:flex-start">${me.qr ? `<div class="qrbox" style="padding:8px">${qrSvg(me.qr, 96)}</div>` : ''}<div style="flex:1"><p class="b s15">Payment QR</p><p class="s13 mu mt4">${me.qr ? 'Friends scan this to pay you.' : 'Add a photo or screenshot of your eSewa, Khalti or bank QR.'}</p>
  <div class="row mt8" style="gap:8px"><label class="btn2 sm" style="cursor:pointer">${me.qr ? 'Replace' : 'Add QR'}<input type="file" accept="image/*" id="qrF" class="sr"></label>${me.qr ? '<button type="button" class="lnk" data-a="qrdel">Remove</button>' : ''}</div><p class="err" id="qrErr"></p></div></div>
  <p class="lbl mt20">Tags</p><div class="chips">${Object.entries(TAGS).map(([k, n]) => chip(n, (me.tags || []).includes(k), `data-a="tag" data-k="${k}"`)).join('')}</div>
  <p class="hint">Vegetarian leaves you out of meat dishes, Doesn't drink leaves you out of drinks.</p>
  <button class="btn mt16" style="width:100%">Save</button></form>
  ${R.adv || sv !== 'auto' ? `  <h2 class="s14 b mu mt24">Sync server</h2>
  <div class="seg mt8">${[['auto', 'Normal'], ['demo', 'Test here'], ['url', 'Custom']].map(([k, n]) => `<button aria-pressed="${sv === k}" data-a="srv" data-v="${k}">${n}</button>`).join('')}</div>
  ${sv === 'url' ? `<form data-f="url" class="row mt8" style="gap:8px"><label for="su" class="sr">Server address</label><input class="inp" id="su" value="${esc(CFG.url || '')}" placeholder="https://katibho.example.workers.dev" style="flex:1"><button class="gbtn sm">Use</button></form>` : ''}
  <p class="s14 mt8 ${apiState.mode === 'none' ? 'warn' : 'ok'}">${apiState.mode === 'net' ? 'Connected to ' + esc(apiState.base.replace(/\/api$/, '')) : apiState.mode === 'demo' ? 'Test server: works only inside this browser, for trying invites and sync with pretend phones.' : sv === 'off' ? 'Sync is off.' : 'No server found. Trips stay on this phone; use Sync by QR to share with friends nearby.'}</p>
  ${sv === 'demo' ? `<h2 class="s14 b mu mt24">Pretend phones (testing)</h2><div class="chips mt8">${slots().map(x => chip(esc(x.n), x.s === SLOT, `data-a="slot" data-s="${esc(x.s)}"`)).join('')}${chip(ico('plus', 16) + ' Another phone', false, 'data-a="slot" data-s="new"')}</div><p class="hint">Each pretend phone has its own name, trips and keys, like a friend's phone.</p>` : ''}` : ''}
  <button class="lnk mt24 bad" style="align-self:flex-start;color:var(--bad)" data-a="wipe">${R.wipe ? (unsent() ? `${unsent()} entries haven't reached anyone else. Tap again to delete everything anyway` : 'Tap again to delete everything on this phone') : 'Delete everything on this phone'}</button>
  <p class="s13 mu mt16" data-a="adv">Version ${BUILD}</p>
</div>${navHTML('you')}`;
};
/* ── trip ── */
function ringSVG(v) { const ct = catTotals(v), tot = ct.reduce((a, x) => a + x[1], 0), S2 = 100, r = 42, C = 2 * Math.PI * r; let off = 0, h = ''; if (!tot) return `<svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="#F1F4F1" stroke-width="13"/></svg>`; for (const [k, x] of ct) { const L = C * x / tot, g = ct.length > 1 ? 2.5 : 0; h += `<circle cx="50" cy="50" r="${r}" fill="none" style="stroke:${CATS[k].c}" stroke-width="13" stroke-dasharray="${Math.max(.5, L - g).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 50 50)"/>`; off += L } return `<svg width="${S2}" height="${S2}" viewBox="0 0 100 100" aria-hidden="true">${h}</svg>` }
function homeHTML(t, v) {
  const me = S.me.id, solo = isSolo(v), tot = total(v), ct = catTotals(v), pl = plan(v);
  let box = '';
  if (!v.solo && v.live.length < 2 && t.owner === me) {
    box = `<div class="owe"><p class="l">Invite your friends</p><p class="s15 mt4" style="color:#CFE3D7;line-height:1.45">It's only you in this trip so far. Once friends join, everyone adds what they paid and KatiBho works out who owes whom.</p><button class="btn sm mt12" style="width:100%" data-a="go" data-to="invite">Invite friends</button></div>`;
  } else if (solo) {
    const td = v.exp.filter(e => isExp(e) && e.date === today()).reduce((a, e) => a + e.amt, 0), days = new Set(v.exp.filter(isExp).map(e => e.date)).size;
    box = `<div class="owe"><p class="l">Spent today</p><p class="n">${fmt(td)}</p><p class="s14" style="color:#CFE3D7">${days > 1 ? `About ${fmt(Math.round(tot / days / 100) * 100)} a day over ${days} days` : v.exp.length ? 'Your first day of spending' : 'Add the first expense to get started.'}</p></div>`;
  } else {
    const mine = pl.filter(p => p.from === me), get = pl.filter(p => p.to === me), out = pl.reduce((a, p) => a + p.amt, 0);
    let L, N, S2, act = '';
    if (!pl.length) { L = 'Still to settle'; N = 'All square'; S2 = v.exp.length ? 'Nobody owes anything.' : 'Add the first expense to get started.' }
    else if (mine.length) { L = mine.length > 1 ? 'You owe' : 'You owe ' + esc(nm(v, mine[0].to)); N = fmt(mine.reduce((a, p) => a + rnd(v, p.amt), 0)); S2 = pays(pl.length); act = `Pay ${esc(nm(v, mine[0].to))} ${num(rnd(v, mine[0].amt))}` }
    else if (get.length) { L = 'You get back'; N = fmt(get.reduce((a, p) => a + rnd(v, p.amt), 0)); S2 = pays(pl.length); act = 'See who pays you' }
    else { L = 'Still to settle'; N = fmt(out); S2 = `You're square. ${pays(pl.length)}`; act = 'See who pays whom' }
    box = `<div class="owe"><p class="l">${L}</p><p class="n">${N}</p><p class="s14" style="color:#CFE3D7">${S2}</p>${act ? `<div class="row mt12" style="gap:10px"><button class="btn sm" style="flex:1" data-a="tab" data-v="settle">${act}</button>${pl.length > 1 ? `<button class="all" data-a="tab" data-v="settle">All ${pl.length}</button>` : ''}</div>` : ''}</div>`;
  }
  const P = poolStats(v), kit = v.kitty ? `<div class="soft mt16 row"><span style="flex:1"><span class="s14 mu" style="display:block">Kitty · held by ${esc(nm(v, v.tr))}</span><span class="xb ${P.left < 0 ? 'bad' : ''}" style="font-size:22px">${P.left < 0 ? '−' : ''}${fmt(Math.abs(P.left))}</span><span class="s13 mu" style="display:block">collected ${num(P.col)} · spent ${num(P.spent)}</span></span>${[v.tr, v.owner].includes(me) ? `<button class="btn sm" data-a="go" data-to="collect">+ Collect</button>` : ''}</div>` : '';
  const ex = v.exp.filter(e => e.cat !== 'adj'), d0 = ex.filter(isExp).map(e => e.date).sort()[0] || today(), dn = d => Math.round((pd(d) - pd(d0)) / 864e5) + 1;
  let list = '', last = '', first = true; const dsum = {}; for (const e of ex) if (isExp(e)) dsum[e.date] = (dsum[e.date] || 0) + e.amt;
  for (const e of ex) {
    if (e.date !== last) { list += `${last ? '</div>' : ''}<div class="day${first ? ' now' : ''}"><div class="dh"><b>${dn(e.date) >= 1 ? 'Day ' + dn(e.date) : 'Before'}</b>${dsum[e.date] ? `<b>${num(dsum[e.date])}</b>` : ''}</div><p class="dd">${dlong(e.date)} · ${bsTxt(e.date, false)}</p>`; last = e.date; first = false }
    const to = Object.keys(e.shares)[0], n = Object.keys(e.shares).length, live = v.live.length;
    const who = e.cat === 'settle' ? `${esc(nm(v, e.by))} → ${esc(nm(v, to))}` : e.cat === 'topup' ? `${esc(nm(v, e.by))} into the kitty` : `${esc(nm(v, e.by))}${solo ? '' : ' · ' + (n >= live ? 'everyone' : n + ' of ' + live)}`;
    list += `<button class="ex" data-a="exp" data-id="${esc(e.id)}" style="--c:${CATS[e.cat].c}"><span class="ci">${catIco(e.cat)}</span><span class="t"><b>${esc(e.desc || CATS[e.cat].n)}</b><span>${who}</span></span><span class="a">${num(e.amt)}</span></button>`;
  }
  if (last) list += '</div>';
  return `<div class="row mt12" style="gap:12px;align-items:center"><div style="flex:1;min-width:0"><p class="kati">कति भो?</p><p class="bigN">${fmt(tot)}</p></div>${tot ? ringSVG(v) : ''}</div>
  ${ct.length ? `<p class="leg">${ct.slice(0, 5).map(([k]) => `<span><i style="background:${CATS[k].c}"></i>${CATS[k].n}</span>`).join('')}</p>` : ''}
  ${box}${kit}${dupHTML(t, v)}
  ${ex.length ? `<div class="mt24">${list}</div>` : `<div class="mt24 soft"><p class="b s16">Nothing added yet</p><p class="s14 mu mt4">Tap + to add the first expense${solo ? '' : '. Everyone in the trip sees it.'}</p></div>`}`;
}
function dupHTML(t, v) {
  const me = S.me.id;
  return dupes(v).filter(d => !(S.okDup || {})[d.map(e => e.id).join()] && (t.owner === me || d.some(e => e.author === me))).map(d => {
    const e = d[d.length - 1], names = [...new Set(d.map(x => nm(v, x.author)))];
    return `<div class="banner mt16" style="flex-wrap:wrap;gap:4px 16px"><span style="flex:1 1 100%;line-height:1.45">${esc(names.join(' and '))} both added <b>${esc(e.desc || CATS[e.cat].n)}</b>, ${fmt(e.amt)} on ${dshort(e.date)}. If it only happened once, delete one.</span><button class="lnk" style="min-height:40px" data-a="exp" data-id="${esc(e.id)}">Check it</button><button class="lnk" style="min-height:40px" data-a="dupok" data-k="${esc(d.map(x => x.id).join())}">Both are right</button></div>`;
  }).join('');
}
const pays = n => n === 1 ? 'One payment settles the whole group.' : `${n} payments settle the whole group.`;
function settleHTML(t, v) {
  const me = S.me.id, pl = plan(v), mine = pl.filter(p => p.from === me), get = pl.filter(p => p.to === me), rest = pl.filter(p => p.from !== me && p.to !== me);
  if (isSolo(v)) return `<h1 class="xb" style="font-size:26px">Settle up</h1><div class="soft mt16"><p class="b s16">Just you in this trip</p><p class="s14 mu mt4">Invite friends to split costs.</p></div>`;
  const payCard = p => { const to = mem(v, p.to) || {}, r = rnd(v, p.amt); return `<div class="card mt16"><p class="s14 mu">You pay</p><div class="row mt4" style="align-items:flex-start"><div style="flex:1;min-width:0"><p class="xb" style="font-size:22px">${esc(to.name || '?')}</p><p class="xb" style="font-size:32px;letter-spacing:-.02em">${fmt(r)}</p>${r !== p.amt ? `<p class="s13 mu">exact ${fmt(p.amt)}</p>` : ''}${p.same ? `<p class="s13 b ok mt4">Same bank (${esc(p.bank)}) · usually free</p>` : ''}${to.esewa ? `<p class="s14 mt4">eSewa/Khalti <b>${esc(to.esewa)}</b></p>` : ''}</div>${to.qr ? `<div class="qrbox" style="padding:6px">${qrSvg(to.qr, 108)}</div>` : ''}</div>${!to.qr && !to.esewa ? `<p class="s13 mu mt8">${esc(to.name || 'They')} hasn't added payment details yet.</p>` : ''}<div class="g2 mt12"><button class="btn sm" data-a="paid" data-from="${esc(p.from)}" data-to="${esc(p.to)}" data-amt="${p.amt}">I've sent it</button>${to.esewa ? `<button class="btn2 sm" data-a="copy" data-v="${esc(to.esewa)}">Copy number</button>` : '<span></span>'}</div></div>` };
  const getCard = p => { const r = rnd(v, p.amt); return `<div class="soft mt12 row"><span style="flex:1"><span class="s14 mu" style="display:block">${esc(nm(v, p.from))} pays you</span><span class="xb" style="font-size:22px">${fmt(r)}</span></span><button class="btn2 sm" data-a="paid" data-from="${esc(p.from)}" data-to="${esc(p.to)}" data-amt="${p.amt}">I've received it</button></div>` };
  const paid = v.exp.filter(e => e.cat === 'settle').slice(0, 6);
  return `<h1 class="xb" style="font-size:26px">Settle up</h1>
  <p class="s15 mu mt4">${pl.length ? `${pays(pl.length)}${v.round ? ' Rounded to the nearest Rs. ' + v.round + '.' : ''}` : 'Everyone is square.'}</p>
  ${mine.map(payCard).join('')}${get.map(getCard).join('')}
  ${rest.length ? `<h2 class="s14 b mu mt24">Everyone else</h2><div>${rest.map(p => `<div class="row line" style="padding:13px 0;gap:10px"><span style="flex:1;font-size:15px"><b>${esc(nm(v, p.from))}</b> pays <b>${esc(nm(v, p.to))}</b></span><span class="xb">${num(rnd(v, p.amt))}</span></div>`).join('')}</div>` : ''}
  ${whoPaidHTML(v)}
  ${paid.length ? `<h2 class="s14 b mu mt24">Paid</h2><div>${paid.map(e => `<button class="ex" data-a="exp" data-id="${esc(e.id)}" style="--c:var(--ok)"><span class="ci">${ico('check', 20, 2.6)}</span><span class="t"><b>${esc(nm(v, e.by))} → ${esc(nm(v, Object.keys(e.shares)[0]))}</b><span>${dlong(e.date)}</span></span><span class="a">${num(e.amt)}</span></button>`).join('')}</div>` : ''}`;
}
SC.money = () => `<div class="scr hasnav"><div class="top" style="margin-left:0">${homeLogo()}<h1>My money</h1></div>${moneyHTML(null)}</div>${navHTML('money')}`;
/* each person's paid vs share, so anyone can check the transfers */
function whoPaidHTML(v) {
  const b = bal(v), ex = v.exp.filter(isExp), sum = (f) => v.live.map(m => [m.id, ex.reduce((a, e) => a + f(e, m.id), 0)]), paid = Object.fromEntries(sum((e, id) => e.by === id ? e.amt : 0)), share = Object.fromEntries(sum((e, id) => e.shares[id] || 0));
  return `<h2 class="s14 b mu mt24">How it adds up</h2><div>${v.live.map(m => `<div class="row line" style="padding:11px 0;gap:10px"><span style="flex:1;min-width:0"><b class="s15">${esc(nm(v, m.id))}</b><span class="s13 mu" style="display:block">paid ${num(paid[m.id])} · share ${num(share[m.id])}</span></span><span class="s14 b ${b[m.id] > 0 ? 'ok' : b[m.id] < 0 ? 'bad' : 'mu'}" style="text-align:right">${b[m.id] > 0 ? 'gets back ' + num(b[m.id]) : b[m.id] < 0 ? 'owes ' + num(-b[m.id]) : 'square'}</span></div>`).join('')}</div>
  <p class="hint">Paid and share count the trip's expenses. What's left also counts payments already made${v.kitty ? ' and the kitty' : ''}.</p>`;
}
function moneyHTML(t) {
  const m = money(), sum = Object.values(m.left).reduce((a, b) => a + b, 0), st = S.money.start, has = Object.values(st).some(x => x);
  const share = t ? `<p class="s14 mu mt4">Your share of ${esc(view(t).name)}: <b style="color:var(--k)">${fmt(m.spentTrip[t.id] || 0)}</b></p>` : '';
  const mine = [...S.money.personal, ...S.money.moves].sort((a, b) => b.date.localeCompare(a.date) || (b.id < a.id ? -1 : 1));
  return `${t ? '<h1 class="xb" style="font-size:26px">My money</h1>' : ''}<p class="s14 mu mt4 row" style="gap:6px">${ico('lock', 15)} Only you can see this</p>
  ${has ? `<p class="s14 mu mt16">Left in all pockets</p><p class="xb" style="font-size:40px;letter-spacing:-.03em">${fmt(sum)}</p>${share}` : `${share}<div class="soft mt16"><p class="b s16">How much did you bring?</p><p class="s14 mu mt4">Add what's in your wallet, eSewa, Khalti and bank. ${t ? 'Spending comes off automatically.' : 'What you spend comes off automatically, here and in every trip you join.'}</p><button class="btn sm mt12" data-a="go" data-to="mstart">Add starting money</button></div>`}
  ${has ? `<div class="mt8">${Object.entries(SRC).map(([k, n]) => `<button class="pk" data-a="go" data-to="mstart" aria-label="${n}: set starting money"><div class="row" style="justify-content:space-between;align-items:baseline"><span class="b s17">${n}</span><span class="xb ${m.left[k] < 0 ? 'bad' : ''}" style="font-size:20px">${m.left[k] < 0 ? '−' : ''}${num(m.left[k])}</span></div><div class="bar"><i style="width:${st[k] ? Math.max(0, Math.min(100, m.left[k] / st[k] * 100)) : m.left[k] > 0 ? 100 : 0}%"></i></div><p class="s13 mu mt4">of ${num(st[k] || 0)} at the start</p></button>`).join('')}</div>` : ''}
  <div class="g2 mt16"><button class="btn2 sm" data-a="go" data-to="mmove">Move money</button><button class="btn2 sm" data-a="go" data-to="mpers">Personal expense</button></div>
  ${has ? `<button class="lnk mt8" style="align-self:flex-start" data-a="go" data-to="mstart">Set starting money</button>` : ''}
  ${mine.length ? `<h2 class="s14 b mu mt20">Your own entries</h2>${mine.map(x => `<div class="row" style="gap:4px"><button class="ex" style="flex:1;min-width:0" data-a="medit" data-id="${esc(x.id)}"><span class="t"><b>${x.from ? `${SRC[x.from]} to ${SRC[x.to]}` : esc(x.desc || 'Personal')}</b><span>${dlong(x.date)} · ${x.from ? (x.fee ? 'fee ' + num(x.fee) : 'moved') : SRC[x.src]}</span></span><span class="a">${num(x.amt)}</span></button><button class="ib" aria-label="Delete" data-a="pdel" data-id="${esc(x.id)}">${ico('x', 18)}</button></div>`).join('')}` : ''}`;
}
SC.trip = () => {
  const t = T(); if (!t) { if (tab === 'money') { R.s = 'money'; return SC.money() } R.s = 'trips'; return SC.trips() }
  const v = view(t), owner = t.owner === S.me.id, nreq = (t.reqs || []).length, solo = isSolo(v);
  const body = tab === 'settle' ? settleHTML(t, v) : tab === 'money' ? moneyHTML(t) : homeHTML(t, v);
  return `<div class="scr hasnav">
  <div class="row" style="gap:6px;margin:-4px -10px 0 0">${homeLogo()}<button style="flex:1;min-width:0;background:none;border:0;text-align:left;padding:0" data-a="go" data-to="trips"><span class="xb" style="display:block;font-size:20px;line-height:1.15;color:var(--g)">KatiBho</span><span class="b s14" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v.name)}</span><span class="sync" id="chip">${chipHTML(t)}</span></button>
  ${owner && !t.demo ? `<button class="ib" data-a="go" data-to="${nreq ? 'approve' : 'invite'}" aria-label="${nreq ? nreq + ' people want to join' : 'Invite friends'}">${ico('addp', 22)}${nreq ? '<span class="dot"></span>' : ''}</button>` : ''}
  <button class="ib" data-a="go" data-to="tripset" aria-label="Trip settings">${ico('menu', 22)}</button></div>
  ${owner && nreq ? `<button class="banner mt12" style="border:0;text-align:left;width:100%" data-a="go" data-to="approve">${ico('addp', 18)}<span style="flex:1"><b>${nreq} ${nreq > 1 ? 'people want' : 'person wants'} to join</b></span><span class="b" style="color:var(--g)">Review</span></button>` : ''}
  ${t.demo ? `<div class="banner mt12" style="flex-wrap:wrap;gap:4px 16px"><span style="flex:1 1 220px;line-height:1.45">This is a demo trip with pretend friends. It stays on this phone and never syncs.</span><button class="lnk" style="min-height:44px" data-a="demodel">Delete it</button></div>` : ''}
  ${t.err === 'removed' ? `<div class="banner mt12" style="background:#FBEAE6">${ico('x', 18)}<span>The owner removed you from this trip. You can still see what was on this phone.</span></div>` : ''}${nudgeHTML()}
  <div class="mt8">${body}</div></div>
  ${navHTML(tab === 'home' ? 'trip' : tab)}`;
};
/* ── add / edit expense ── */
let F = null;
function openAdd(id) {
  const t = T(), v = view(t), e = id ? v.exp.find(x => x.id === id) : null, me = S.me.id, solo = isSolo(v);
  if (e && e.author !== me && t.owner !== me) { go('expview', { id }); return }
  F = e ? { id: e.id, amt: plain(e.amt), desc: e.desc, cat: e.cat, by: e.by, date: e.date, mode: Object.keys(e.shares).length >= v.live.length ? 'all' : 'some', who: new Set(Object.keys(e.shares)), flags: new Set(e.flags), src: S.money.src[t.id + ':' + e.id] || (e.by === me ? 'cash' : e.cat === 'settle' ? 'esewa' : ''), kind: e.cat }
    : { id: null, amt: '', desc: '', cat: 'food', by: me, date: today(), mode: solo ? 'me' : 'all', who: new Set(v.live.map(m => m.id)), flags: new Set(), src: S.lastSrc || 'cash', kind: 'exp' };
  go('add'); if (!id) { const a = $('#fa'); if (a) a.focus() }
}
SC.add = () => {
  const t = T(), v = view(t), me = S.me.id, solo = isSolo(v), owner = t.owner === me, special = ['settle', 'topup'].includes(F.kind), fold = !F.id && !F.more && !special;
  const payers = [[me, 'You'], ...(v.kitty ? [['POOL', 'Kitty']] : []), ...(owner ? v.live.filter(m => m.id !== me).map(m => [m.id, esc(m.name)]) : [])];
  return `<div class="scr">${topBar(F.id ? 'Edit' : 'Add expense', 'trip', F.id ? `<button class="lnk" data-a="expdel" style="color:var(--bad)">${R.del ? 'Tap again' : 'Delete'}</button>` : '')}
  <form data-f="exp" style="display:flex;flex-direction:column;gap:18px;flex:1">
  <div><label class="lbl" for="fa">Amount</label>${amtIn('fa', F.amt)}</div>
  ${special ? '' : `<div><label class="lbl" for="fd">For</label><input class="inp" id="fd" maxlength="80" value="${esc(F.desc)}" placeholder="e.g. Dal bhat dinner"><div class="chips scroll mt8">${PRESETS.map((p, i) => chip(esc(p.t), F.desc === p.t, `data-a="pre" data-i="${i}"`)).join('')}</div></div>
  <div><p class="lbl">Type</p><div class="chips">${EXPCATS.map(k => chip(`<span class="ci" style="--c:${CATS[k].c}">${catIco(k)}</span>${CATS[k].n}`, F.cat === k, `data-a="cat" data-k="${k}"`)).join('')}</div></div>`}
  ${fold ? `<div><p class="s15" style="line-height:1.45">${esc(sumLine(v))}</p><button type="button" class="lnk" style="padding:0;align-self:flex-start;justify-content:flex-start" data-a="more">Change date, who paid or split</button>${skipNote(v) ? `<p class="hint">${skipNote(v)}</p>` : ''}</div>` : `
  <div><label class="lbl" for="fdt">Date</label><input class="inp" type="date" id="fdt" value="${esc(F.date)}"><p class="hint" id="fdb">${bsTxt(F.date)}</p></div>
  ${special || solo ? '' : `<div><p class="lbl">Paid by</p><div class="chips">${payers.map(([id, n]) => chip(n, F.by === id, `data-a="by" data-id="${esc(id)}"`)).join('')}</div></div>`}
  ${F.by === me || F.kind === 'settle' && F.who.has(me) ? `<div><p class="lbl">${F.by === me ? 'Paid from' : 'Received into'}</p>${srcChips(F.src, 'src')}<p class="hint">Only you see this. It keeps My money right.</p></div>` : ''}
  ${special || solo ? '' : `<div><p class="lbl">Split between</p><div class="chips">${chip('Everyone · ' + v.live.length, F.mode === 'all', 'data-a="mode" data-v="all"')}${chip('Choose', F.mode === 'some', 'data-a="mode" data-v="some"')}${F.id ? '' : chip('Just me', F.mode === 'me', 'data-a="mode" data-v="me"')}</div>
   ${F.mode === 'some' ? `<div class="chips mt8">${v.live.map(m => chip(esc(m.id === me ? 'You' : m.name), F.who.has(m.id), `data-a="who2" data-id="${esc(m.id)}"`)).join('')}</div>` : ''}
   ${Object.entries(FLAGS).filter(([, x]) => v.live.some(m => (m.tags || []).includes(x.skip))).length && F.mode !== 'me' ? `<div class="chips mt8">${Object.entries(FLAGS).filter(([, x]) => v.live.some(m => (m.tags || []).includes(x.skip))).map(([f, x]) => chip('Has ' + x.n, F.flags.has(f), `data-a="flag" data-k="${f}"`)).join('')}</div>` : ''}
   <p class="hint" id="skipNote">${skipNote(v)}</p></div>`}`}
  <div class="grow"></div><div class="stick"><p class="err" id="err"></p>
  <button class="btn" style="width:100%">${F.id ? 'Save changes' : 'Save'}</button>
  <p class="s13 mu mt8" style="text-align:center">${solo || F.mode === 'me' ? (F.mode === 'me' && !solo ? 'Goes to My money only, not the group.' : 'Saved on this phone.') : 'Saved on this phone first, then synced to everyone.'}</p></div>
  </form></div>`;
};
/* the folded part of Add expense, in one line */
function sumLine(v) {
  const me = S.me.id, solo = isSolo(v), n = splitIds(v).length;
  const who = F.by === me ? `${solo ? 'paid' : 'you paid'}${SRC[F.src] ? ' from ' + SRC[F.src] : ''}` : F.by === 'POOL' ? 'paid from the kitty' : nm(v, F.by) + ' paid';
  return [F.date === today() ? 'Today' : dlong(F.date), who, solo ? '' : F.mode === 'me' ? 'just for you' : F.mode === 'all' && n === v.live.length ? 'split with everyone' : `split ${n} ways`].filter(Boolean).join(', ') + '.';
}
function splitIds(v) { const me = S.me.id; let ids = F.mode === 'all' ? v.live.map(m => m.id) : F.mode === 'some' ? v.live.filter(m => F.who.has(m.id)).map(m => m.id) : [me]; if (F.mode !== 'me') { const sk = ids.filter(id => { const m = mem(v, id); return [...F.flags].some(f => FLAGS[f] && (m.tags || []).includes(FLAGS[f].skip)) }); if (sk.length < ids.length) ids = ids.filter(x => !sk.includes(x)) } return ids }
function skipNote(v) { if (F.mode === 'me') return ''; const base = F.mode === 'all' ? v.live : v.live.filter(m => F.who.has(m.id)), ids = splitIds(v), sk = base.filter(m => !ids.includes(m.id)); return sk.length ? `Skips ${sk.map(m => esc(m.id === S.me.id ? 'you' : m.name)).join(', ')} (${[...F.flags].map(f => FLAGS[f].n).join(', ')}).` : '' }
SC.expview = () => {
  const t = T(), v = view(t), e = v.exp.find(x => x.id === R.id); if (!e) return SC.trip();
  return `<div class="scr">${topBar(e.desc || CATS[e.cat].n, 'trip')}
  <p class="xb" style="font-size:40px">${fmt(e.amt)}</p><p class="s15 mu mt4">${dlong(e.date)} · ${bsTxt(e.date)}</p>
  <p class="s16 mt16">Paid by <b>${esc(nm(v, e.by))}</b> · ${CATS[e.cat].n}</p>
  <h2 class="s14 b mu mt20">Split</h2><div>${Object.entries(e.shares).map(([k, x]) => `<div class="row line" style="padding:12px 0"><span style="flex:1">${esc(nm(v, k))}</span><b>${num(x)}</b></div>`).join('')}</div>
  ${e.cat === 'settle' && e.shares[S.me.id] ? `<p class="lbl mt20">Received into</p>${srcChips(S.money.src[t.id + ':' + e.id] || 'esewa', 'rsrc')}<p class="hint">Only you see this. It keeps My money right.</p>` : ''}
  <p class="s14 mu mt20">Only ${esc(nm(v, e.author))} or the trip owner can change this.</p></div>`;
};
/* ── invite / approve / join ── */
SC.invite = () => {
  const t = T(), v = view(t), inv = t.invite && t.invite.expires > Date.now() ? t.invite : null, nreq = (t.reqs || []).length;
  if (apiState.mode === 'none') return `<div class="scr">${topBar('Invite friends')}<div class="soft"><p class="b s16">Inviting needs the KatiBho server</p><p class="s14 mu mt4" style="line-height:1.5">This copy of the app isn't connected to one yet, so friends can't join from their phones. Use Sync by QR when you're together instead.</p></div></div>`;
  const link = inv ? location.href.split('#')[0] + '#join=' + inv.code : '';
  return `<div class="scr">${topBar('Invite friends')}<p class="s15 mu">${esc(v.name)}</p>
  ${inv ? `<div class="qrbox mt16">${qrSvg(link, 200)}</div><p class="s14 mu mt16" style="text-align:center">or type the code</p><p class="xb" style="text-align:center;font-size:44px;letter-spacing:.06em" id="invCode">${fmtCode(inv.code)}</p>
  <div class="g2 mt12"><button class="btn" data-a="share" data-v="${esc(link)}" data-c="${esc(fmtCode(inv.code))}">${ico('share')} Share link</button><button class="btn2" data-a="copy" data-v="${esc(fmtCode(inv.code))}">Copy code</button></div>
  <div class="mt20" style="border-top:1px solid var(--ln)"><p class="row line s15" style="padding:14px 0;gap:10px">${ico('check', 18, 2.6)}<span style="flex:1">You'll approve each person who joins</span></p>
  <p class="row line s15" style="padding:14px 0;gap:10px">${ico('clock', 18)}<span style="flex:1">Code works for ${Math.max(1, Math.round((inv.expires - Date.now()) / 3600e3))} more hours</span><button class="lnk" data-a="newcode">New code</button></p>
  <p class="row line s15" style="padding:6px 0;gap:10px"><span style="flex:1"></span><button class="lnk" style="color:var(--bad)" data-a="stopcode">Turn the code off</button></p></div>`
      : `<div class="soft mt16"><p class="b s16">Make a join code</p><p class="s14 mu mt4" style="line-height:1.5">Friends type it or scan the QR. You let each person in, so a forwarded code alone gets nobody in.</p><button class="btn mt12" style="width:100%" data-a="newcode">Make a code</button><p class="err" id="err"></p></div>`}
  <div class="grow"></div>
  ${nreq ? `<button class="soft row mt16" style="border:0;width:100%;text-align:left" data-a="go" data-to="approve"><span class="b" style="flex:1">${nreq} ${nreq > 1 ? 'people want' : 'person wants'} to join</span><span class="xb" style="color:var(--g)">Review</span></button>` : `<p class="s14 mu mt16">${v.live.length} in the trip: ${v.live.map(m => esc(m.name)).join(', ')}</p>`}
  <button class="btn2 mt12" data-a="go" data-to="trip">Go to the trip</button>
</div>`;
};
SC.approve = () => {
  const t = T(), v = view(t), rq = t.reqs || [];
  return `<div class="scr">${topBar('Join requests', 'invite')}<p class="s15 mu">${esc(v.name)} · ${v.live.length} in</p>
  ${rq.length ? rq.map(q => { const known = v.members.some(m => m.name.toLowerCase() === q.name.toLowerCase()); return `<div class="line" style="padding:16px 0"><div class="row">${av(q.name)}<div style="flex:1"><p class="b s17">${esc(q.name)}</p><p class="s14 mu">Asked ${ago(q.at)}</p></div></div>
    ${!known ? '' : `<p class="s13 b warn mt8">Someone called ${esc(q.name)} is already in. Check it's really them.</p>`}
    <div class="g2 mt12"><button class="gbtn sm" data-a="let" data-id="${esc(q.id)}">Let in</button><button class="btn2 sm" data-a="deny" data-id="${esc(q.id)}">Decline</button></div></div>` }).join('') + `<p class="s13 mu mt12">Codes can be forwarded, so only let in people you know.</p>` : `<div class="soft mt16"><p class="b s16">No one is waiting</p><p class="s14 mu mt4">New requests show up here.</p></div>`}
  <p class="err" id="err"></p><div class="grow"></div>
  <h2 class="s14 b mu mt20">Already in</h2><div class="row mt8" style="gap:8px;flex-wrap:wrap">${v.live.map(m => av(m.name)).join('')}</div>
</div>`;
};
SC.join = () => `<div class="scr">${topBar('Join a trip', 'trips')}
  ${R.info ? `<div style="margin-top:8px">${LOGO(44)}</div><p class="s17 mu mt24">${esc(R.info.owner)} invited you to</p><p class="xb mt4" style="font-size:36px;line-height:1.1;letter-spacing:-.02em">${esc(R.info.title)}</p>
  <p class="s16 mt16" style="line-height:1.5">Once ${esc(R.info.owner)} lets you in, you'll see the trip, add what you paid and settle up.</p><div class="grow"></div>
  <p class="s14 mu">You'll join as <b style="color:var(--k)">${esc(S.me.name)}</b>. <button class="lnk" style="display:inline-flex;vertical-align:middle;padding:0 6px" data-a="go" data-to="profile">Change</button></p>
  <p class="err" id="err"></p><button class="btn mt12" data-a="ask">Ask to join</button>`
    : R.lookErr ? `<p class="s16" style="line-height:1.5">${esc(R.lookErr)}</p><button class="btn2 mt16" data-a="joincode">Type another code</button>` : `<p class="s16">Checking code <b>${esc(fmtCode(normCode(R.code)))}</b>…</p>`}
</div>`;
SC.wait = () => { const j = S.joins.find(x => x.reqId === R.id); if (!j) return SC.trips(); return `<div class="scr"><div class="grow" style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
  ${j.declined || j.gone ? `<p class="xb" style="font-size:26px">${j.declined ? esc(j.owner) + " didn't let you in" : 'This request expired'}</p><p class="s16 mu mt8">Ask them for a new code if this is a mistake.</p>` : `<div class="spin">${LOGO(56)}</div><p class="xb mt24" style="font-size:28px">Waiting for ${esc(j.owner)}</p><p class="s16 mu mt8" style="max-width:300px;line-height:1.5">They need to let you in. You can close this; the trip opens as soon as they do.</p>`}</div>
  <p class="row line s15" style="padding:14px 0;justify-content:space-between"><span>Asked to join <b>${esc(j.title)}</b> as <b>${esc(S.me.name)}</b></span></p>
  <button class="btn2 mt12" data-a="${j.declined || j.gone ? 'dropjoin' : 'canceljoin'}" data-id="${esc(j.reqId)}">${j.declined || j.gone ? 'OK' : 'Cancel request'}</button></div>` };
/* ── offline QR / file sync ── */
SC.qrsync = () => {
  const t = T(), m = R.mode || 'show';
  return `<div class="scr">${topBar('Sync by QR')}
  <p class="row s15 b ${online() && !t.err ? 'ok' : 'warn'}" style="gap:8px">${ico('cloud', 18)} ${online() && !t.err ? 'Online now: this happens by itself' : 'No internet' + (t.synced ? ' · last synced ' + ago(t.synced) : '')}</p>
  <div class="seg mt16">${[['show', 'Show mine'], ['scan', 'Scan theirs'], ['file', 'Use a file']].map(([k, n]) => `<button aria-pressed="${m === k}" data-a="qmode" data-v="${k}">${n}</button>`).join('')}</div>
  ${m === 'show' ? `<div class="qrbox mt20" id="qrShow" style="min-height:252px;min-width:252px"></div><p class="b s17 mt16" style="text-align:center" id="qrInfo">Getting ready…</p><p class="s15 mu mt4" style="text-align:center;line-height:1.45">Let a friend in this trip scan this, then scan theirs. Both phones catch up, and everything uploads once anyone has signal.</p>`
      : m === 'scan' ? `<div class="mt20" style="position:relative"><video class="cam" id="cam" playsinline muted></video></div><p class="b s17 mt16" style="text-align:center" id="scanInfo">Point at your friend's KatiBho QR</p><p class="err" id="err" style="text-align:center"></p>`
        : `<p class="s15 mt20" style="line-height:1.5">Send the trip as a small file over Bluetooth, Nearby Share, AirDrop or any chat app, then open it on the other phone. It's locked with the trip key, so only members can read it.</p><button class="btn mt16" data-a="fileout">${ico('share')} Share file</button><label class="btn2 mt12" style="cursor:pointer">${ico('file')} Open a file<input type="file" id="syncF" class="sr" accept=".katibho,text/plain,application/octet-stream"></label><p class="err" id="err"></p>`}
  <div class="grow"></div>${t.lastPeer ? `<p class="row line s15" style="padding:14px 0;justify-content:space-between;border-top:1px solid var(--ln)"><span>${esc(t.lastPeer.txt)}</span><span class="ok b">${new Date(t.lastPeer.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></p>` : ''}
</div>`;
};
let frameT = 0, camStream = null, camT = 0;
function stopFrames() { clearInterval(frameT); frameT = 0 }
function stopCam() { clearTimeout(camT); camT = 0; if (camStream) { camStream.getTracks().forEach(x => x.stop()); camStream = null } }
async function startShow() { const t = T(), data = await packTrip(t), fr = frames(t.id, data), box = $('#qrShow'); if (!box) return; let i = 0; const n = fr.length; const tick = () => { if (!$('#qrShow')) return stopFrames(); box.innerHTML = qrSvg(fr[i % n], 240); $('#qrInfo').textContent = n > 1 ? `Hold steady: code ${i % n + 1} of ${n}` : `${t.recs.length} entries, ready to scan`; i++ }; tick(); if (n > 1) frameT = setInterval(tick, 450) }
async function startScan() {
  const vid = $('#cam'), parts = {}; let want = null;
  try { camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); vid.srcObject = camStream; await vid.play() } catch { $('#err').textContent = "Couldn't open the camera. Allow camera access, or use a file instead."; return }
  const loop = async () => {
    if (!$('#cam')) return stopCam();
    try {
      const txt = await decodeImg(vid);
      if (txt && txt.startsWith('KB1|')) {
        const [, trip, sid, i, n, data] = txt.split('|'); if (!want || want.sid !== sid) { want = { trip, sid, n: +n }; for (const k in parts) delete parts[k] } parts[i] = data;
        const got = Object.keys(parts).length; $('#scanInfo').textContent = want.n > 1 ? `Got ${got} of ${want.n} parts… keep pointing` : 'Got it';
        if (got >= want.n) { stopCam(); const all = Array.from({ length: want.n }, (_, k) => parts[k + 1]).join(''); try { const added = await unpackInto(trip, all); const t = tripOf(trip); t.lastPeer = { txt: added ? `Got ${added} new entr${added > 1 ? 'ies' : 'y'}` : 'Already up to date', at: Date.now() }; save(); toast(t.lastPeer.txt); S.cur = trip; go('qrsync', { mode: 'show' }, true); } catch (e) { $('#err').textContent = e.message } return }
      } else if (txt) $('#scanInfo').textContent = "That's not a KatiBho sync code";
    } catch { }
    camT = setTimeout(loop, 180);
  };
  loop();
}
/* ── trip settings, log, kitty, money ── */
SC.tripset = () => {
  const t = T(), v = view(t), me = S.me.id, owner = t.owner === me;
  return `<div class="scr">${topBar('Trip settings', 'trip')}
  ${owner ? `<form data-f="tripset"><label class="lbl" for="sn">Name</label><input class="inp" id="sn" maxlength="60" value="${esc(v.name)}" required>
  <label class="lbl mt16" for="s1">Starts</label><input class="inp" type="date" id="s1" value="${esc(v.start)}">
  <label class="lbl mt12" for="s2">Ends</label><input class="inp" type="date" id="s2" value="${esc(v.end)}">
  <label class="tog mt12"><span style="flex:1"><span class="b s16" style="display:block">Shared kitty (chanda)</span><span class="s13 mu">One pool of cash for the group</span></span><input type="checkbox" id="sk" ${v.kitty ? 'checked' : ''}></label>
  ${v.live.length > 1 ? `<div id="trRow" ${v.kitty ? '' : 'hidden'}><label class="lbl mt16" for="str">Kitty held by</label><select class="inp" id="str">${v.live.map(m => `<option value="${esc(m.id)}" ${m.id === v.tr ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>` : ''}
  <p class="lbl mt16">Round payments to</p><div class="seg" id="srd">${[0, 5, 10, 50].map(n => `<button type="button" aria-pressed="${(v.round || 0) === n}" data-a="rd" data-v="${n}">${n ? 'Rs. ' + n : 'Exact'}</button>`).join('')}</div>
  <p class="err" id="err"></p><button class="btn mt16" style="width:100%">Save</button></form>` : `<p class="s16">Owner: <b>${esc(nm(v, t.owner))}</b></p>`}
  <h2 class="s14 b mu mt24">People</h2><div>${v.members.filter(m => !m.gone).map(m => `<div class="row line" style="padding:12px 0">${av(m.name, 'sm')}<span style="flex:1">${esc(m.name)}${m.id === t.owner ? ' <span class="s13 mu">· owner</span>' : ''}${m.id === me ? ' <span class="s13 mu">· you</span>' : ''}${(m.tags || []).map(k => ` <span class="s13 mu">${TAGS[k]}</span>`).join('')}</span>${owner && m.id !== me ? `<button class="lnk" style="color:var(--bad)" data-a="rm" data-id="${esc(m.id)}">${R.rm === m.id ? 'Tap again' : 'Remove ' + esc(m.name)}</button>` : ''}</div>`).join('')}</div>
  <div class="mt20" style="border-top:1px solid var(--ln)">${isSolo(v) || t.demo ? '' : `<button class="rowl" data-a="go" data-to="qrsync">${ico('qr', 20)}<span>Sync by QR, no internet needed</span></button>`}
  <button class="rowl" data-a="go" data-to="log">${ico('clock', 20)}<span>Activity</span></button>
  <button class="rowl" data-a="csv">${ico('file', 20)}<span>Download as spreadsheet (CSV)</span></button></div>
  ${owner ? '' : `<button class="lnk mt16" style="align-self:flex-start;color:var(--bad)" data-a="leave">${R.leave ? 'Tap again to leave' : 'Leave this trip'}</button>`}
  ${t.demo ? `<button class="lnk mt8" style="align-self:flex-start;color:var(--bad)" data-a="demodel">Delete the demo trip</button>` : `<button class="lnk mt8" style="align-self:flex-start;color:var(--bad)" data-a="forget">${R.forget ? ((t.up || []).length ? `${t.up.length} entries haven't reached anyone else. Tap again to remove anyway` : 'Tap again to remove it from this phone') : 'Remove this trip from my phone'}</button>`}
</div>`;
};
SC.log = () => { const t = T(), v = view(t); return `<div class="scr">${topBar('Activity', 'tripset')}${v.log.slice().reverse().slice(0, 200).map(x => `<div class="line" style="padding:12px 0"><p class="s15">${esc(x.txt)}</p><p class="s13 mu">${new Date(x.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>`).join('')}</div>` };
SC.collect = () => { const t = T(), v = view(t); return `<div class="scr">${topBar('Collect for the kitty')}<form data-f="collect" style="display:flex;flex-direction:column;flex:1;gap:18px">
  <div><label class="lbl" for="ca">Each person puts in</label>${amtIn('ca')}</div>
  <div><p class="lbl">Who paid in</p><div class="chips">${v.live.map(m => chip(esc(m.id === S.me.id ? 'You' : m.name), true, `data-a="cw" data-id="${esc(m.id)}"`)).join('')}</div></div>
  <div class="grow"></div><p class="err" id="err"></p><button class="btn">Save</button></form></div>` };
SC.mstart = () => `<div class="scr">${topBar('Starting money', 'trip')}<form data-f="mstart" style="display:flex;flex-direction:column;flex:1;gap:14px">${Object.entries(SRC).map(([k, n]) => `<div><label class="lbl" for="ms_${k}">${n}</label><input class="inp" id="ms_${k}" inputmode="decimal" value="${S.money.start[k] ? plain(S.money.start[k]) : ''}" placeholder="0"></div>`).join('')}<div class="grow"></div><p class="err" id="err"></p><button class="btn">Save</button></form></div>`;
SC.mmove = () => { const x = S.money.moves.find(m => m.id === R.id) || { from: 'bank', to: 'cash' }; return `<div class="scr">${topBar(x.id ? 'Edit money move' : 'Move money', 'trip')}<p class="s15 mu">ATM withdrawal, loading eSewa, and so on.</p><form data-f="mmove" style="display:flex;flex-direction:column;flex:1;gap:16px;margin-top:12px">
  <div><label class="lbl" for="mva">Amount</label>${amtIn('mva', x.amt ? plain(x.amt) : '')}</div>
  <div class="g2"><div><label class="lbl" for="mvf">From</label><select class="inp" id="mvf">${Object.entries(SRC).map(([k, n]) => `<option value="${k}" ${k === x.from ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div><label class="lbl" for="mvt">To</label><select class="inp" id="mvt">${Object.entries(SRC).map(([k, n]) => `<option value="${k}" ${k === x.to ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
  <div><label class="lbl" for="mvx">Fee (optional)</label><input class="inp" id="mvx" inputmode="decimal" placeholder="0" value="${x.fee ? plain(x.fee) : ''}"></div>
  <div class="grow"></div><p class="err" id="err"></p><button class="btn">${x.id ? 'Save changes' : 'Save'}</button></form></div>` };
SC.mpers = () => { const x = S.money.personal.find(m => m.id === R.id) || {}; return `<div class="scr">${topBar(x.id ? 'Edit personal expense' : 'Personal expense', 'trip')}<p class="s15 mu">Just for you. Nobody else sees it.</p><form data-f="mpers" style="display:flex;flex-direction:column;flex:1;gap:16px;margin-top:12px">
  <div><label class="lbl" for="pa">Amount</label>${amtIn('pa', x.amt ? plain(x.amt) : '')}</div>
  <div><label class="lbl" for="pd">For</label><input class="inp" id="pd" maxlength="80" placeholder="e.g. Souvenirs" value="${esc(x.desc || '')}"></div>
  <div><p class="lbl">Paid from</p>${srcChips((R.src || x.src || 'cash'), 'psrc')}</div>
  <div class="grow"></div><p class="err" id="err"></p><button class="btn">${x.id ? 'Save changes' : 'Save'}</button></form></div>` };
SC.paid = () => {
  const t = T(), v = view(t), p = R.p, me = S.me.id, r = rnd(v, p.amt), iPay = p.from === me;
  return `<div class="scr">${topBar(iPay ? 'You sent ' + nm(v, p.to) : nm(v, p.from) + ' sent you', 'trip')}
  <form data-f="paid" style="display:flex;flex-direction:column;flex:1;gap:18px;margin-top:12px">
  <div><label class="lbl" for="pya">Amount</label>${amtIn('pya', num(r))}${r !== p.amt ? `<p class="hint">Exact amount ${fmt(p.amt)}. The small difference is written off so nobody owes paisa.</p>` : ''}</div>
  <div><p class="lbl">${iPay ? 'Paid from' : 'Received into'}</p>${srcChips((R.src || 'esewa'), 'pysrc')}<p class="hint">Only you see this.</p></div>
  <div class="grow"></div><p class="err" id="err"></p><button class="btn">Save payment</button></form></div>`;
};

function render() {
  if (!S.me && !['welcome', 'restore'].includes(R.s)) R = { s: 'welcome' };
  const f = SC[R.s] || SC.trips; $('#app').innerHTML = f() + (R.sheet ? sheetHTML() : '');
  $$('form').forEach(x => x.noValidate = true); /* our own messages, not Safari's bubbles */
  document.title = 'KatiBho';
  stopFrames(); if (R.s !== 'qrsync') stopCam();
  if (R.s === 'qrsync') { if ((R.mode || 'show') === 'show') startShow().catch(e => { const i = $('#qrInfo'); if (i) i.textContent = e.message }); else if (R.mode === 'scan') startScan() }
  if (R.s === 'join' && !R.info && !R.looking) { R.looking = 1; lookCode(R.code).then(i => { R.info = i; render() }).catch(e => { R.lookErr = codeErr(e); render() }) }
  const af = $('[autofocus]'); if (af) af.focus();
}
