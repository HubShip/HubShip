// The console: one page, one script, one style sheet. The script is an ordinary function (screen/app.js), handed to the browser as text.
import { fits } from './rules.js';
import { app } from './screen/app.js';
import { CHARS } from './screen/font.js';
import { graph } from './screen/graph.js';
import { csvLine, heads, sheet } from './sheet.js';
import { PICTURES } from './screen/pictures.js';
import { store } from './screen/store.js';
import { columns, trace } from './screen/trace.js';
import { APP_CSS } from './screen/style.js';
import { WORDS } from './screen/words.js';

export { APP_CSS };
export { LOGO } from './screen/pictures.js';
// The words hold functions, so they are written out as script, not as JSON. "__name" is what the bundler puts around functions; the browser does not know it.
const source = (x) => (typeof x === 'function' ? String(x) : Array.isArray(x) ? `[${x.map(source)}]` : x && typeof x === 'object' ? `{${Object.entries(x).map(([k, v]) => `${JSON.stringify(k)}:${source(v)}`)}}` : JSON.stringify(x));
export const APP_JS = `'use strict';\nconst __name = (f) => f;\n(${app})(${source(WORDS)}, ${graph}, ${JSON.stringify(CHARS)}, ${store}, ${fits}, ${sheet}, ${heads}, ${csvLine}, ${columns}, ${trace});\n`;
/** What the two files are: it changes when one of them does, so that the browser may keep them as long as it is the same. */
export const MARK = (() => { const all = APP_JS + APP_CSS; let h = 2166136261; for (let i = 0; i < all.length; i++) h = Math.imul(h ^ all.charCodeAt(i), 16777619) >>> 0; return h.toString(36); })();
export const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>·</title>
<link rel="icon" href="icon">
<link rel="apple-touch-icon" href="icon.png">
<link rel="manifest" href="manifest.json">
<link rel="stylesheet" href="app.css?v=${MARK}">
</head>
<body>
${PICTURES}
<div id="app"></div>
<script src="app.js?v=${MARK}"></script>
</body>
</html>
`;

// Runs in the background of the browser, and only shows what arrives.
export const SW_JS = `'use strict';
const __name = (f) => f, SAY = ${source(Object.fromEntries(Object.entries(WORDS).map(([l, w]) => [l, w.say])))}[(navigator.language || 'en').startsWith('ja') ? 'ja' : 'en'];
self.addEventListener('push', (event) => {
  let m = {}; try { m = event.data.json(); } catch { /* shown as it is */ }
  const say = m.say && SAY[m.say[0]] ? SAY[m.say[0]](...m.say.slice(1)) : m.body || '';
  event.waitUntil(self.registration.showNotification(m.title || 'HubShip', { body: say, icon: 'icon.png' }));
});
self.addEventListener('notificationclick', (event) => { event.notification.close(); event.waitUntil(self.clients.openWindow(self.registration.scope + '#/notifications')); });
`;
