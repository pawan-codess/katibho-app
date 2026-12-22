/* Builds the app and the server from src/:
   public/index.html (the whole app in one file) and worker/src/index.js (the sync server).
   Everything else in public/ and worker/ is a plain file you edit directly. */
import fs from 'node:fs'; import crypto from 'node:crypto';
const src = f => fs.readFileSync(new URL('src/' + f, import.meta.url), 'utf8');
const out = (f, s) => fs.writeFileSync(new URL('../' + f, import.meta.url), s);
const app = ['server.js', 'memdb.js', 'core.js', 'sync.js', 'ui.js', 'demo.js', 'act.js'].map(src).join('\n');
/* loading screen: the logo (same drawing as LOGO in core.js), shown until the app's first screen is ready.
   iPhone shows the matching picture from public/splash/ while it starts a Home Screen app:
   one per iPhone screen size [CSS width, height, pixel ratio]. */
const LOGO96 = '<svg width="96" height="80" viewBox="0 2 48 40"><path d="M27 40 37 21.5 47 40Z" fill="#57D68D"/><path d="M2 40 21 8 40 40Z" fill="#F5B82E"/><text x="21" y="36" text-anchor="middle" font-family="Mukta,sans-serif" font-weight="800" font-size="15" fill="#1A1D1B">रू</text></svg>';
const SPLASH = [[375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [440, 956, 3], [420, 912, 3]];
/* one version stamp for the app and its offline cache, so a phone can tell when it's out of date */
const ver = crypto.createHash('sha256').update(app + src('app.css')).digest('hex').slice(0, 8);
out('public/index.html', `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#FFFFFF">
<meta name="description" content="KatiBho: split trips with friends or track your own spending. Works offline.">
<title>KatiBho</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-192.png">
${SPLASH.map(([w, h, r]) => `<link rel="apple-touch-startup-image" media="screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="splash/${w * r}x${h * r}.png">`).join('\n')}
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="KatiBho">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Mukta:wght@600;700;800&display=swap">
<style>${src('app.css')}</style>
</head>
<body>
<div id="splash" aria-hidden="true">${LOGO96}</div>
<main id="app" aria-live="polite"></main>
<noscript><p style="padding:24px">KatiBho needs JavaScript.</p></noscript>
<script>${src('qrgen.min.js')}</script>
<script>${src('jsqr.min.js')}</script>
<script>
"use strict";
const BUILD = '${ver}';
${app}
</script>
</body>
</html>`);
const schema = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8').trim();
out('worker/src/index.js', src('server.js') + `
/* the database makes its own tables the first time, so setup needs no terminal */
const KB_TABLES = ${JSON.stringify(schema)};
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
`);
/* new app, new offline cache name */
const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
out('public/sw.js', sw.replace(/const VERSION = 'katibho-[^']*'/, `const VERSION = 'katibho-${ver}'`));
console.log('built public/index.html', fs.statSync(new URL('../public/index.html', import.meta.url)).size, 'bytes');
