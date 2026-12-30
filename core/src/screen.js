// The screen: one page, one script, one style sheet. They are part of the product's one file, so that a release is one
// file too. The script itself is an ordinary function (screen/app.js), handed to the browser as text.
import { app } from './screen/app.js';
import { board } from './screen/board.js';
import { graph } from './screen/graph.js';
import { EVENTS, HUB, SAYS } from './screen/says.js';
import { view } from './screen/view.js';
import { VIEW, WORDS } from './screen/words.js';

export const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>·</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="app.css">
</head>
<body>
<div id="app"></div>
<script src="app.js"></script>
</body>
</html>
`;

// "__name" is what the bundler puts around functions; the browser does not know it.
export const APP_JS = `'use strict';\nconst __name = (f) => f;\n(${app})(${[WORDS, SAYS, EVENTS].map((x) => JSON.stringify(x)).join(', ')}, ${graph});\n`;

// The page for looking at values: a page of its own, next to the owner's screen. It uses the same style sheet.
export const VIEW_JS = `'use strict';\nconst __name = (f) => f;\n(${view})(${JSON.stringify(VIEW)}, ${graph});\n`;

// A device's own page, that shows what a Board puts on it (a trial).
export const BOARD_JS = `'use strict';\nconst __name = (f) => f;\n(${board})();\n`;

// Runs in the background of the browser, and only shows what arrives.
export const SW_JS = `'use strict';
const LANG = (navigator.language || 'en').startsWith('ja') ? 'ja' : 'en', HUB = ${JSON.stringify(HUB)}[LANG], SAY = ${JSON.stringify(Object.fromEntries(Object.entries(WORDS).map(([l, w]) => [l, [w.yes, w.no]])))}[LANG];
self.addEventListener('push', (event) => {
  let m = {};
  try { m = event.data.json(); } catch (e) { m = { body: event.data ? event.data.text() : '' }; }
  // The hub about itself: in the language of this browser.
  if (m.say && HUB[m.say[0]]) { m.title = HUB.title; m.body = HUB[m.say[0]].replace(/\\{(\\d)\\}/g, (_, i) => m.say[Number(i) + 1]); }
  // A trial: a Workflow asks, and the notice itself can say yes or no. Where a browser has no buttons there, it is a notice like any other.
  event.waitUntil(self.registration.showNotification(m.title || '\u00b7', { body: m.body || '', data: m.asks ? { ns: m.ns, asks: m.asks } : m.ns || (m.say ? 'all' : ''),
    ...(m.asks ? { actions: [{ action: 'yes', title: SAY[0] }, { action: 'no', title: SAY[1] }], requireInteraction: true } : {}) }));
});
self.addEventListener('notificationclick', (event) => {
  const { data } = event.notification, open = (hash) => self.clients.openWindow(self.registration.scope + hash);
  event.notification.close();
  if (!data || !data.asks) { event.waitUntil(open(data === 'all' ? '#/all' : data ? '#/' + data + '/log' : '')); return; }
  const flow = data.asks.split(' ', 1)[0], run = data.asks.slice(flow.length + 1), here = '#/' + data.ns;
  if (!event.action) { event.waitUntil(open(here)); return; }
  // It is this browser that is signed in, and so this person who answers. If that did not work (signed out, too late), the page says how things stand.
  event.waitUntil(fetch(self.registration.scope + 'api/namespaces/' + data.ns + '/flows/' + flow + '/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ run, yes: event.action === 'yes' }) })
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); }).catch(() => open(here)));
});
`;

export const APP_CSS = `:root { color-scheme: light dark; font-family: system-ui, sans-serif; line-height: 1.6;
  --bg: #f4f5f7; --card: #fff; --ink: #1c2128; --soft: #59636e; --line: #dfe3e8; --main: #1f6feb; --good: #1a7f37; --bad: #c2242e; --badbg: #fdecec; --chip: #e9eef6; --s0: #257de0; --s1: #f47230; --s2: #00b894; --s3: #f2a600; }
@media (prefers-color-scheme: dark) { :root { --bg: #14171c; --card: #1d2127; --ink: #e6e9ee; --soft: #9aa4b0; --line: #30363d; --main: #4c8dff; --good: #4ac26b; --bad: #ff7b80; --badbg: #3a1d20; --chip: #283142; --s0: #338ced; --s1: #e76624; --s2: #00a888; --s3: #d28e05; } }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin: 0; background: var(--bg); color: var(--ink); }
header { background: var(--card); border-bottom: 1px solid var(--line); position: sticky; top: 0; z-index: 2; }
header .in, main { max-width: 60rem; margin: 0 auto; padding: 0 1rem; }
header .top { display: flex; align-items: center; gap: .75rem; padding: .6rem 0; }
header .top strong { font-size: 1.05rem; }
header .top select { margin-left: auto; max-width: 14rem; }
nav { display: flex; gap: .25rem; overflow-x: auto; scrollbar-width: none; }
nav a { padding: .5rem .7rem .55rem; white-space: nowrap; color: var(--soft); text-decoration: none; border-bottom: 3px solid transparent; }
nav a.here { color: var(--ink); border-color: var(--main); font-weight: 600; }
main { padding-top: 1rem; padding-bottom: 4rem; }
section { background: var(--card); border: 1px solid var(--line); border-radius: .75rem; padding: 1rem; margin: 0 0 1rem; }
section.alert { background: var(--badbg); border-color: var(--bad); }
h1 { font-size: 1.25rem; margin: .25rem 0 1rem; }
h2 { font-size: 1rem; margin: 0 0 .5rem; }
h3 { font-size: .9rem; margin: 1rem 0 .25rem; color: var(--soft); }
a { color: var(--main); }
button, a.button { font: inherit; padding: .45rem .9rem; border-radius: .5rem; border: 1px solid var(--line); background: var(--card); color: inherit; cursor: pointer; min-height: 2.6rem; text-decoration: none; display: inline-flex; align-items: center; }
button.main { background: var(--main); border-color: var(--main); color: #fff; }
button.small { min-height: 2rem; padding: .15rem .6rem; font-size: .85rem; }
button:disabled { opacity: .45; cursor: default; }
input, select, textarea { font: inherit; padding: .45rem .55rem; border-radius: .5rem; border: 1px solid var(--line); background: var(--bg); color: inherit; min-width: 0; }
input[type=checkbox] { width: 1.15rem; height: 1.15rem; }
textarea { width: 100%; font-family: ui-monospace, monospace; font-size: .85rem; }
.row { display: flex; flex-wrap: wrap; gap: .5rem; align-items: end; margin: .5rem 0; }
label.field { display: flex; flex-direction: column; font-size: .8rem; color: var(--soft); flex: 1 1 9rem; }
label.field > input, label.field > select { color: var(--ink); font-size: 1rem; width: 100%; }
label.tick { display: flex; gap: .4rem; align-items: center; min-height: 2.6rem; }
p { margin: .25rem 0 .5rem; }
p.note, .soft { color: var(--soft); font-size: .88rem; }
p.bad, .bad { color: var(--bad); }
p.good, .good { color: var(--good); }
#said { position: fixed; left: 0; right: 0; bottom: 1rem; z-index: 3; display: flex; justify-content: center; pointer-events: none; padding: 0 1rem; }
#said p { background: var(--card); border: 1px solid currentColor; border-radius: .6rem; padding: .6rem 1rem; margin: 0; box-shadow: 0 2px 12px #0003; max-width: 40rem; }
table { border-collapse: collapse; width: 100%; font-size: .92rem; }
td, th { text-align: left; padding: .4rem .6rem .4rem 0; border-bottom: 1px solid var(--line); vertical-align: top; }
tr:last-child td { border-bottom: 0; }
td.long { word-break: break-word; color: var(--soft); }
td.end { text-align: right; padding-right: 0; white-space: nowrap; }
.scroll { overflow-x: auto; } img.seen { display: block; max-width: min(100%, 24rem); border-radius: .5rem; margin: .3rem 0; }
pre { white-space: pre-wrap; word-break: break-all; font-size: .85rem; padding: .6rem; border-radius: .5rem; background: var(--bg); margin: .25rem 0; }
.chip { display: inline-block; background: var(--chip); border-radius: 1rem; padding: .05rem .6rem; font-size: .8rem; margin: 0 .25rem .15rem 0; border: 0; min-height: 0; color: inherit; }
button.chip, a.chip { cursor: pointer; padding: .3rem .8rem; margin: 0; text-decoration: none; color: inherit; }
.chip.here, .chip[aria-pressed=true] { background: var(--main); color: #fff; }
.chips { display: flex; flex-wrap: wrap; gap: .4rem; margin: .25rem 0; }
.whom > .field { flex: 0 1 12rem; } .whom .chips { margin: 0; } .whom > .soft { padding-bottom: .5rem; }
section.once { border-color: var(--good); } section.once pre { flex: 1 1 16rem; margin: 0; }
.person { border-top: 1px solid var(--line); padding: .5rem 0; }
.door { padding-top: 3rem; max-width: 32rem; }
.dot { display: inline-block; width: .6rem; height: .6rem; border-radius: 50%; background: var(--soft); margin-right: .4rem; }
.dot.talking { background: var(--good); } .dot.silent { background: transparent; border: 2px solid var(--bad); border-radius: 0; transform: rotate(45deg); }
body.board { min-height: 100vh; padding: 3vw; } body.board main { max-width: none; padding: 0; } body.board h1 { font-size: 5vw; margin: 0 0 2vw; } body.board section { padding: 2vw 3vw; margin-bottom: 2vw; }
body.board table { font-size: 5vw; } body.board td { padding: 1vw 0; } body.board td:last-child { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; } body.board #app > p { color: var(--soft); font-size: max(1.6vw, .85rem); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: .6rem; }
.cards a, .cards > div { border: 1px solid var(--line); border-radius: .6rem; padding: .6rem .75rem; text-decoration: none; color: inherit; display: block; }
.cards b { font-size: 1.35rem; font-variant-numeric: tabular-nums; }
.cards b, .figureNow b { font-variant-numeric: proportional-nums; }
.figure { position: relative; } .figureNow { margin: 0 0 .25rem; } .figureNow b { font-size: 1.6rem; }
svg.graph { width: 100%; height: auto; display: block; touch-action: pan-y; }
svg.graph text { font-size: 11px; fill: var(--soft); font-variant-numeric: tabular-nums; } svg.graph .grid { stroke: var(--line); } svg.graph .hair { stroke: var(--soft); }
.line { fill: none; stroke: var(--c); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; } .span { fill: var(--c); opacity: .12; } .end-dot { fill: var(--c); stroke: var(--card); stroke-width: 2; }
.s0 { --c: var(--s0); } .s1 { --c: var(--s1); } .s2 { --c: var(--s2); } .s3 { --c: var(--s3); } .other { --c: var(--soft); }
.key { display: inline-block; width: .9rem; height: 3px; border-radius: 2px; background: var(--c); margin-right: .35rem; vertical-align: middle; }
.legend { display: flex; flex-wrap: wrap; gap: .25rem 1rem; font-size: .85rem; margin: .4rem 0; }
.tip { position: absolute; top: 0; background: var(--card); border: 1px solid var(--line); border-radius: .5rem; padding: .35rem .6rem; font-size: .85rem; pointer-events: none; max-width: 16rem; box-shadow: 0 2px 8px #0003; }
details > summary { cursor: pointer; font-weight: 600; padding: .25rem 0; }
details + details { margin-top: .5rem; }
`;

// What does not change until the next version is asked for by a name that carries a mark of what is in it, and so the
// browser may keep it: opening the page again then asks for the page alone.
const mark = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
export const MARKS = { view: mark(VIEW_JS), css: mark(APP_CSS) };

export const BOARD_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>\u00b7</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="screen.css">
</head>
<body>
<div id="app"></div>
<script src="screen.js"></script>
</body>
</html>
`;

export const VIEW_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>\u00b7</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="../app.css?v=${MARKS.css}">
</head>
<body>
<div id="app"></div>
<script src="view.js?v=${MARKS.view}"></script>
</body>
</html>
`;
