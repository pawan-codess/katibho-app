/* KatiBho offline cache: the app opens with no signal; sync calls are never cached. */
const VERSION = 'katibho-2c178bc2'; /* set by the build to match the app, so a new version replaces the old cache */
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Mukta:wght@600;700;800&display=swap';
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(VERSION); await c.addAll(CORE);
  try { const r = await fetch(FONT_CSS); if (r.ok) { const css = await r.clone().text(); await c.put(FONT_CSS, r); const urls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g)].map(m => m[1]); await Promise.all(urls.map(u => fetch(u, { mode: 'cors' }).then(x => x.ok && c.put(u, x)).catch(() => { }))) } } catch { }
  self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('katibho-') && k !== VERSION) await caches.delete(k); await self.clients.claim() })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api')) return;
  if (e.request.mode === 'navigate') {
    /* newest app when there's signal (3 s at most), the saved copy when not; only a good page replaces the saved one */
    e.respondWith((async () => { const ac = new AbortController(), to = setTimeout(() => ac.abort(), 3000); try { const r = await fetch(e.request, { signal: ac.signal }); if (r.ok) (await caches.open(VERSION)).put('./index.html', r.clone()); return r } catch { return (await caches.match('./index.html')) || Response.error() } finally { clearTimeout(to) } })());
    return;
  }
  e.respondWith((async () => { const hit = await caches.match(e.request); const net = fetch(e.request).then(async r => { if (r.ok && (u.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) (await caches.open(VERSION)).put(e.request, r.clone()); return r }).catch(() => hit || Response.error()); return hit || net })());
});
