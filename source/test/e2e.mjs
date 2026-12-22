/* Two (and more) phones through the whole flow in a real browser.
   Run: node test/e2e.mjs   (screenshots go to $SHOTS, default /tmp/katibho-shots)
   KB_URL=https://... node test/e2e.mjs runs it against a live copy instead of a local one. */
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { serve } from './devserver.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'); /* npm i -g playwright, if it isn't installed */
const PORT = 8790, U = process.env.KB_URL || `http://localhost:${PORT}/`, SHOTS = process.env.SHOTS || '/tmp/katibho-shots';
fs.mkdirSync(SHOTS, { recursive: true });
const results = []; const ck = (name, ok, info = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', '|', name, info ? '| ' + String(typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 140) : '') };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const txt = p => p.innerText('#app'), shot = (p, n) => p.screenshot({ path: `${SHOTS}/${n}.png` });
const pages = {};
async function phone(b, name) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e)));
  await p.goto(U); await p.waitForSelector('#nm'); await p.fill('#nm', name); await p.click('text=Start'); await p.waitForSelector('text=Namaste');
  pages[name] = p; return [c, p];
}
async function flow(b) {
  const [ca, A] = await phone(b, 'Sita'), [cb, B] = await phone(b, 'Bikash');
  ck('Welcome → trips', true); await shot(A, '01-trips-empty');
  // A creates a group trip with a kitty
  await A.click('text=New trip'); await A.fill('#tn', 'Mustang Road Trip'); await A.check('#kit'); await A.click('text=Create trip');
  await A.waitForSelector('#invCode', { timeout: 10000 }); const code = (await A.innerText('#invCode')).trim();
  ck('Owner gets a join code', /^[2-9A-Z]{3}-[2-9A-Z]{3}$/.test(code), code); await shot(A, '02-invite');
  // B joins by code
  await B.fill('#code', code.toLowerCase()); await B.click('button:has-text("Join")');
  await B.waitForSelector('text=Sita invited you to', { timeout: 8000 }); await shot(B, '03-join');
  let t = await txt(B); ck('Friend sees only trip name + inviter', t.includes('Mustang Road Trip') && !t.includes('Rs.'));
  await B.click('text=Ask to join'); await B.waitForSelector('text=Waiting for Sita'); await shot(B, '04-waiting');
  // wrong code
  const [, C] = await phone(b, 'Ram'); await C.fill('#code', 'ZZZ-ZZZ'); await C.click('button:has-text("Join")'); await C.waitForSelector("text=That code doesn't work", { timeout: 8000 }); ck('Bad code is refused', true);
  // A sees the request and lets B in
  await A.click('[aria-label=Back]'); await A.waitForSelector('text=wants to join', { timeout: 15000 }); await shot(A, '05-trip-request');
  await A.click('text=Review'); await A.waitForSelector('text=Let in'); await shot(A, '06-approve');
  await A.click('text=Let in'); await A.waitForSelector('text=No one is waiting', { timeout: 8000 }); ck('Owner lets friend in', true);
  await B.waitForSelector('text=कति भो?', { timeout: 15000 }); t = await txt(B); ck('Friend lands in the trip', t.includes('Mustang Road Trip')); await shot(B, '07-friend-in');
  // both add expenses
  await B.click('[aria-label=Add]'); await B.click('.sheet [data-a=add]'); await B.fill('#fa', '1800'); await B.click('button.chip:has-text("Sekuwa")'); await B.click('button:has-text("Save")');
  await B.waitForSelector('text=Sekuwa / Meat'); await shot(B, '08-friend-added');
  ck('Toast shows, then goes away', await B.isVisible('#toast')); await sleep(6500); ck('…and is gone after a few seconds', !(await B.isVisible('#toast')));
  await A.evaluate("go('trip')"); await A.waitForSelector('text=कति भो?');
  await A.click('[aria-label=Add]'); await A.click('.sheet [data-a=add]'); await A.fill('#fa', '6000'); await A.fill('#fd', 'Jeep to Jomsom'); await A.click('button.chip:has-text("Transport")'); await A.click('button:has-text("Save")');
  await A.waitForSelector('text=Jeep to Jomsom');
  ck('Trip screen stays clear of the recovery reminder', !(await txt(A)).includes('Save your recovery code'));
  await A.evaluate("go('trips')"); ck('Trip list shows a one-line recovery reminder', (await txt(A)).includes('Save your recovery code')); await shot(A, '08a-recovery-reminder');
  await A.click('.nudge >> text=Show it'); await A.waitForSelector("text=I've written it down"); ck('Show my code opens the code', /KATI-\w{4}-\w{4}-\w{4}/.test(await txt(A)));
  await A.click("text=I've written it down"); await A.evaluate("go('trips')");
  ck('Confirming removes the reminder', !(await txt(A)).includes('Save your recovery code')); await A.evaluate("go('trip')"); await A.waitForSelector('text=कति भो?');
  await sleep(1500); await A.evaluate('syncAll()'); await B.evaluate('syncAll()'); await A.evaluate('syncAll()'); await sleep(500);
  await A.evaluate('render()'); await B.evaluate('render()');
  let ta = await txt(A), tb = await txt(B);
  ck('Both phones see both expenses', ta.includes('Sekuwa') && tb.includes('Jeep to Jomsom'));
  ck('Totals match on both', ta.includes('Rs. 7,800') && tb.includes('Rs. 7,800'));
  ck('Owner: You get back 2,100', ta.includes('You get back') && ta.includes('Rs. 2,100'));
  ck('Friend: You owe 2,100', tb.includes('You owe') && tb.includes('Rs. 2,100'));
  await shot(A, '09-owner-home'); await shot(B, '10-friend-home');
  // permissions: B opens A's expense, read only
  await B.click('text=Jeep to Jomsom'); await B.waitForSelector('text=Only Sita or the trip owner'); ck("Friend can't edit others' entries", true); await shot(B, '11-readonly');
  await B.click('[aria-label=Back]');
  // B forges an edit of A's expense: A must ignore it
  await B.evaluate(`(async()=>{const t=T(),v=view(t),e=v.exp.find(x=>x.desc==='Jeep to Jomsom');await addOp(t,'exp',{...e,amt:100,shares:Object.fromEntries(Object.keys(e.shares).map(k=>[k,50]))});await syncTrip(t.id)})()`);
  await A.evaluate('syncAll()'); await sleep(600); await A.evaluate('render()'); ta = await txt(A);
  ck("Others' edits are ignored", ta.includes('Rs. 7,800'));
  const dropped = await A.evaluate(`(async()=>{const t=T();const o=JSON.stringify({id:'oFAKEFAKEFAKE1',t:Date.now(),by:t.recs.map(r=>JSON.parse(r.o).by).find(x=>x!==S.me.id),k:'exp',d:{id:'eFAKE',desc:'Fake',amt:99999,cat:'food',by:S.me.id,date:today(),shares:{[S.me.id]:99999}}});return await ingest(t,[{o,s:'AAAA'}])})()`);
  ck('Forged entries are dropped', dropped === 0, dropped);
  // settle: B pays A
  await B.click('button:has-text("Pay Sita")'); await B.waitForSelector("text=I've sent it"); await shot(B, '12-settle');
  t = await txt(B); ck('Settle shows how it adds up: paid vs share per person', t.includes('How it adds up') && /paid [\d,]+ · share [\d,]+/.test(t));
  await B.click("button:has-text(\"I've sent it\")"); await B.waitForSelector('text=Save payment'); ck('Payment screen says who you sent it to', (await txt(B)).includes('You sent Sita')); await shot(B, '12a-paid'); await B.click('text=Save payment'); await B.waitForSelector('text=Everyone is square');
  await B.evaluate('syncAll()'); await sleep(500); await A.evaluate('syncAll()'); await sleep(600); await A.evaluate('render()'); ta = await txt(A);
  ck('After paying, owner sees All square', ta.includes('All square'));
  // Sita also records the same payment (as if both tapped it while offline): the app points it out
  await A.evaluate(`(async()=>{const t=T(),v=view(t),p=v.exp.find(e=>e.cat==='settle');await addOp(t,'exp',{id:'s'+rid(10),desc:'Payment',amt:p.amt,cat:'settle',by:p.by,date:p.date,shares:p.shares,flags:[]});render()})()`);
  await A.waitForSelector('text=both added'); ta = await txt(A);
  ck('Payment recorded twice is pointed out', ta.includes('You and Bikash both added Payment') || ta.includes('Bikash and You both added Payment'), ta.match(/.{0,30}both added.{0,60}/)?.[0]); await shot(A, '09b-recorded-twice');
  await A.click('text=Check it'); ck('Receiver can choose which pocket a payment came into', (await txt(A)).includes('Received into')); await A.click('text=Delete'); await A.click('text=Tap again'); await A.waitForSelector('text=कति भो?');
  ta = await txt(A); ck('Deleting the extra one clears it', !ta.includes('both added') && ta.includes('All square'));
  // My money
  await B.click('nav >> text=My money'); await B.waitForSelector('text=Only you can see this'); await shot(B, '13-money');
  await B.click('text=Add starting money'); await B.fill('#ms_cash', '10000'); await B.fill('#ms_esewa', '5000'); await B.click('text=Save'); tb = await txt(B);
  ck('My money: cash 10,000−1,800 = 8,200, eSewa 5,000−2,100 = 2,900', tb.includes('8,200') && tb.includes('2,900')); await shot(B, '14-money-filled');
  await B.click('.pk:has-text("Khalti")'); ck('Tapping a pocket opens starting money', (await txt(B)).includes('Starting money')); await B.click('[aria-label=Back]');
  // offline: QR and file sync
  await ca.setOffline(true); await cb.setOffline(true);
  await A.evaluate('apiState.mode="none"'); await B.evaluate('apiState.mode="none"');
  await A.click('nav >> text=Trip'); await A.click('[aria-label=Add]'); await A.click('.sheet [data-a=add]'); await A.fill('#fa', '900'); await A.fill('#fd', 'Chiya at Kagbeni'); await A.click('button:has-text("Save")'); await A.waitForSelector('text=Chiya at Kagbeni');
  ck('Offline add shows waiting to sync', (await txt(A)).includes('waiting to sync'));
  // a day later, still offline: remind to save a backup file, and stop once it's saved
  await A.evaluate('window.realNow = Date.now; Date.now = () => realNow() + 2 * 864e5; render()');
  ck('Day-old entries only on this phone: backup reminder', (await txt(A)).includes('only on this phone')); await shot(A, '15a-backup-reminder');
  await Promise.all([A.waitForEvent('download'), A.click('text=Save backup file')]); await A.waitForSelector('text=only on this phone', { state: 'detached' });
  ck('Saving a backup file clears the reminder', !(await txt(A)).includes('only on this phone'));
  await A.evaluate('Date.now = realNow; render()');
  await A.click('[aria-label="Trip settings"]'); await A.click('text=Sync by QR'); await A.waitForSelector('#qrShow svg'); await shot(A, '15-qr-show');
  const dec = await A.evaluate(`(async()=>{const t=T(),d=await packTrip(t),fr=frames(t.id,d);const svg=qrSvg(fr[0],400);const img=new Image();img.src='data:image/svg+xml;base64,'+btoa(svg);await img.decode();const c=document.createElement('canvas');c.width=c.height=400;c.getContext('2d').drawImage(img,0,0,400,400);return {n:fr.length,ok:(await decodeImg(c))===fr[0]}})()`);
  ck('Sync QR decodes back exactly', dec.ok, dec);
  await A.click('text=Use a file');
  const [dl] = await Promise.all([A.waitForEvent('download'), A.click('text=Share file')]); const file = await dl.path();
  await B.click('nav >> text=Trip'); await B.click('[aria-label="Trip settings"]'); await B.click('text=Sync by QR'); await B.click('text=Use a file'); await B.setInputFiles('#syncF', file); await B.waitForSelector('text=new entr', { timeout: 5000 });
  await B.click('[aria-label=Back]'); ck('Friend gets offline entry by file', (await txt(B)).includes('Chiya at Kagbeni'));
  await B.click('[aria-label="Trip settings"]'); await B.click('text=Leave this trip'); await B.click('text=Tap again to leave'); await B.waitForSelector('text=Leaving needs internet');
  await B.evaluate("go('trips')"); ck('Leaving while offline keeps the trip and its entries', (await txt(B)).includes('Mustang Road Trip')); await B.click('text=Mustang Road Trip');
  await ca.setOffline(false); await cb.setOffline(false); await A.evaluate('apiState.checked=0;syncAll()'); await sleep(1000);
  await A.evaluate('render()'); ck('Back online, uploads clear', !(await txt(A)).includes('waiting to sync'));
  // recovery on a new phone
  const rec = await A.evaluate('S.me.rec'); await A.evaluate('vaultPush()'); await sleep(1500);
  const cd = await b.newContext({ viewport: { width: 390, height: 844 } }), D = await cd.newPage(); D.errs = []; D.on('pageerror', e => D.errs.push(String(e))); pages.restored = D;
  await D.goto(U); await D.click('text=I have a recovery code'); await D.fill('#rc', rec.toLowerCase()); await D.click('button:has-text("Restore")');
  await D.waitForSelector('text=Namaste, Sita', { timeout: 20000 }); await D.click('text=Mustang Road Trip'); await D.waitForSelector('text=कति भो?'); await sleep(1000); await D.evaluate('render()');
  const td = await txt(D); ck('New phone restores with recovery code', td.includes('Chiya at Kagbeni') && td.includes('Jeep to Jomsom'));
  // solo trip
  await A.goto(U); await A.evaluate("go('trips')"); await A.click('text=New trip'); await A.fill('#tn', 'Kathmandu, December'); await A.click('[data-v=solo]'); await A.click('text=Create trip'); await A.waitForSelector('text=कति भो?');
  t = await txt(A); ck('Solo trip: green box shows spending, nothing to owe', t.includes('Spent today') && !t.includes('You owe')); await shot(A, '16-solo');
  await A.click('[aria-label=Add]'); await A.click('.sheet [data-a=add]'); await A.fill('#fa', '500'); await A.fill('#fd', 'Momo'); await A.click('button:has-text("Save")'); await A.waitForSelector('text=Momo');
  await A.click('text=Momo'); await A.waitForSelector('text=Save changes'); ck('Edit screen shows the saved amount', (await A.inputValue('#fa')) === '500');
  await A.fill('#fa', '750'); await A.click('text=Save changes'); await A.waitForSelector('text=Momo'); ck('Edited amount updates the total', (await txt(A)).includes('Rs. 750'));
  await A.click('nav >> text=My money'); await A.click('text=Move money'); await A.fill('#mva', '3000'); await A.click('button:has-text("Save")'); await A.waitForSelector('text=Left in all pockets').catch(() => { });
  await A.click('text=Personal expense'); await A.fill('#pa', '250'); await A.fill('#pd', 'Souvenirs'); await A.click('[data-a=psrc][data-k=esewa]'); await A.click('button:has-text("Save")'); await A.waitForSelector('text=Souvenirs');
  t = await txt(A); ck('Personal expense shows in My money with its pocket', t.includes('Souvenirs') && t.includes('eSewa'));
  ck('Money moves are listed too', t.includes('Bank to Cash'));
  await A.click('.ex:has-text("Souvenirs")'); await A.waitForSelector('text=Edit personal expense'); ck('Tapping a personal expense opens it for editing', (await A.inputValue('#pa')) === '250');
  await A.fill('#pa', '300'); await A.click('text=Save changes'); await A.waitForSelector('.ex:has-text("Souvenirs")'); t = await txt(A);
  ck('…and saves the change in place', t.includes('300') && (t.match(/Souvenirs/g) || []).length === 1);
  await A.click('.row:has(.ex:has-text("Bank to Cash")) [aria-label=Delete]'); ck('…and can be deleted', !(await txt(A)).includes('Bank to Cash'));
  // back on the group trip: kitty collect and trip settings
  await A.evaluate("go('trips')"); await A.click('text=Mustang Road Trip'); await A.waitForSelector('text=+ Collect'); await A.click('text=+ Collect'); await A.fill('#ca', '1000'); await A.click('button:has-text("Save")');
  await A.waitForSelector('text=Kitty · held by'); ck('Kitty collect from 2 people shows Rs. 2,000', (await txt(A)).includes('collected 2,000'));
  await A.click('[aria-label="Trip settings"]'); await A.click('[data-a=rd][data-v="0"]'); await A.click('button:has-text("Save")'); await A.waitForSelector('text=कति भो?');
  await A.click('nav >> text=Settle'); t = await txt(A); ck('Rounding set to exact', !t.includes('Rounded to'));
  await A.evaluate("go('profile')"); await shot(A, '17-profile');
  await A.evaluate("go('trips')"); await shot(A, '18-trips');
  // iPhone: Safari shows the Home Screen hint, the Home Screen app points to the recovery code
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const ci = await b.newContext({ viewport: { width: 375, height: 667 }, userAgent: UA }), I = await ci.newPage(); I.errs = []; I.on('pageerror', e => I.errs.push(String(e))); pages.iphone = I;
  await I.goto(U); await I.waitForSelector('#nm'); t = await txt(I);
  ck('iPhone Safari: start screen says to add to Home Screen first', t.includes('Add to Home Screen') && t.includes('stay in Safari')); await shot(I, '20-iphone-welcome');
  await I.fill('#nm', 'Hari'); await I.click('button:text-is("Start")'); await I.waitForSelector('text=Namaste');
  ck('iPhone Safari: trips screen has a one-line Home Screen reminder', (await txt(I)).includes('Add KatiBho to your Home Screen')); await shot(I, '21-iphone-trips');
  await I.click('.nudge >> text=How'); ck('…and How shows the steps', (await txt(I)).includes('Put KatiBho on your Home Screen'));
  // the middle add button: with no trip yet it offers a new trip and a personal expense
  await I.click('[aria-label=Add]'); t = await I.innerText('.sheet'); ck('Add button offers New trip and Personal expense', t.includes('New trip') && t.includes('Personal expense') && !t.includes('Expense\n')); await shot(I, '23-add-menu');
  await I.click('.sheet >> text=Close'); await I.click('nav >> text=My money'); t = await txt(I);
  ck('My money works with no trip yet', t.includes('Only you can see this') && t.includes('How much did you bring?')); await shot(I, '24-money-no-trip');
  await I.click('nav >> text=You'); ck('You screen shows the version', /Version [0-9a-f]{8}/.test(await txt(I)));
  await I.click('[aria-label=Add]'); await I.click('.sheet >> text=New trip'); await I.waitForSelector('#tn'); ck('…and New trip opens from it', true);
  await I.fill('#tn', 'Annapurna Circuit'); await I.click('[data-v=solo]'); await I.click('text=Create trip'); await I.waitForSelector('text=कति भो?');
  t = await I.innerText('.scr > .row'); ck('Trip screen header: KatiBho on top, trip name under it', /KatiBho\nAnnapurna Circuit/.test(t), t);
  ck('A solo trip has the green box too', (await I.innerText('.owe')).includes('Spent today')); await shot(I, '25-solo-home');
  await I.click('[aria-label=Add]'); await I.click('.sheet [data-a=add]'); await I.waitForSelector('#fa');
  ck('Add expense opens with the amount box ready to type', await I.evaluate("document.activeElement.id === 'fa'"));
  ck('Add expense folds date and payer into one line', (await txt(I)).includes('Today, paid from Cash.') && !(await I.isVisible('#fdt'))); await shot(I, '26a-add-folded');
  await I.click('button:has-text("Save")'); ck('Empty amount gets our own message', (await txt(I)).includes('Type how much it cost'));
  await I.click('text=Change date, who paid or split'); await I.waitForSelector('#fdt'); await shot(I, '26-add-iphone');
  const bx = async sel => I.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom] });
  const [da, dn] = [await bx('#fdt'), await bx('#fdb')]; ck('Add expense: date box and Nepali date don\'t overlap', da[3] <= dn[2] && da[1] <= 375, [da, dn]);
  await I.click('[aria-label=Back]'); await I.click('nav >> text=Trip'); await I.evaluate("go('trips')");
  await I.click('[data-a=homeno]'); ck('…and "Not now" hides it for good', !(await txt(I)).includes('Home Screen'));
  await I.reload(); await I.waitForSelector('nav'); await I.evaluate("go('trips')"); ck('…even after reopening', !(await txt(I)).includes('Home Screen'));
  const ch = await b.newContext({ viewport: { width: 375, height: 667 }, userAgent: UA }); await ch.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  const H = await ch.newPage(); H.errs = []; H.on('pageerror', e => H.errs.push(String(e))); pages.homescreen = H;
  await H.goto(U); await H.waitForSelector('#nm'); t = await txt(H);
  ck('iPhone Home Screen app: no install hint, points to the recovery code', !t.includes('Add to Home Screen') && t.includes('Used KatiBho in Safari before?')); await shot(H, '22-iphone-homescreen');
  // a friends trip with only the owner so far, My money undo, trip settings
  const [, M] = await phone(b, 'Maya');
  await M.click('text=New trip'); await M.fill('#tn', 'Langtang'); await M.click('text=Create trip'); await M.waitForSelector('#invCode', { timeout: 10000 });
  t = await txt(M); ck('Invite screen: says you approve each person', t.includes("You'll approve each person who joins"));
  await M.click('text=Go to the trip'); await M.waitForSelector('text=कति भो?'); t = await txt(M);
  ck('Friends trip with only you: green box asks to invite friends', (await M.innerText('.owe')).includes('Invite your friends') && !t.includes('Spent today'));
  ck('No empty ring before any spending', !(await M.$('.scr svg[width="100"]'))); await shot(M, '27-alone-in-friends-trip');
  await M.click('[aria-label="Trip settings"]'); t = await txt(M); ck('Trip settings: clear title and one-line actions', t.includes('Trip settings') && t.includes('Remove this trip from my phone') && !!(await M.$('.rowl'))); await shot(M, '28-trip-settings');
  await M.click('[aria-label=Back]'); await M.click('nav >> text=My money'); await M.click('text=Personal expense'); await M.fill('#pa', '450'); await M.fill('#pd', 'Postcards'); await M.click('button:has-text("Save")');
  await M.waitForSelector('text=Postcards'); ck('Personal expense: says it was saved', (await M.innerText('#toast')).includes('Saved Rs. 450'));
  await M.click('[data-a=pdel]'); ck('My money: delete offers Undo', !(await txt(M)).includes('Postcards') && (await M.innerText('#toast')).includes('Deleted'));
  await M.click('#toast button'); await M.waitForSelector('text=Postcards'); ck('…and Undo brings it back', true);
  await M.click('nav >> text=You'); t = await txt(M); ck('You screen: recovery code first, no testing link', t.indexOf('Recovery code') < t.indexOf('Your name') && !t.includes('for testing')); await shot(M, '29-you');
  // demo trip: on this phone only, never sent to the server, easy to delete
  ck('Loading screen is gone once the app is ready', !(await M.$('#splash')));
  const sent = []; M.on('request', r => { if (r.url().includes('/api/')) sent.push(r.url()) });
  await M.evaluate("go('trips')"); await M.click('text=Load demo trip'); await M.waitForSelector('text=Demo Annapurna Trek');
  const demo = await M.evaluate("(() => { const t = T(), v = view(t); return { id: t.id, people: v.live.length, exp: v.exp.length, up: (t.up || []).length, inBackup: !!backupObj(S, true).trips[t.id] } })()");
  t = await txt(M); ck('Demo trip: 4 people, 10 expenses, clearly marked', demo.people === 4 && demo.exp === 10 && t.includes('This is a demo trip') && t.includes('Demo, only on this phone'), demo); await shot(M, '30-demo-trip');
  await M.click('[aria-label=Add]'); await M.click('.sheet [data-a=add]'); await M.fill('#fa', '500'); await M.click('button:has-text("Save")'); await M.waitForSelector('text=कति भो?');
  await M.evaluate('syncAll()'); await sleep(800);
  ck('Demo trip never goes to the server or the backup', !demo.inBackup && !sent.some(u => u.includes(demo.id)) && (await M.evaluate('(T().up || []).length')) === 0, sent.filter(u => u.includes(demo.id)));
  await M.click('[data-a=demodel]'); await M.waitForSelector('text=Namaste'); ck('Demo trip: one tap deletes it', !(await txt(M)).includes('Demo Annapurna Trek'));
  for (const [n, p] of Object.entries(pages)) ck(`No page errors (${n})`, !p.errs.length, p.errs.slice(0, 2));
}
const srv = process.env.KB_URL ? null : await serve(PORT), b = await chromium.launch();
try { await flow(b) } catch (e) {
  console.log('EXC', String(e).slice(0, 300)); results.push(false);
  for (const [n, p] of Object.entries(pages)) { try { await shot(p, 'fail-' + n); console.log(n, p.errs.slice(0, 3), (await txt(p)).slice(0, 300).replace(/\n/g, ' | ')) } catch { } }
}
await b.close(); if (srv) srv.close();
const f = results.filter(x => !x).length; console.log(`${results.length - f}/${results.length} passed`); process.exit(f ? 1 : 0);
