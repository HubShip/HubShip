// Builds the public site: node site/build.mjs → build/site/
//   site/*.html, *.js   the pages made by hand, in English
//   site/lang/*.mjs     one file per language: the words the build adds, and the table from the English of the pages
//   docs/guide/*.md     the guides (x.md is English, x.ja.md is Japanese); the page of uses is made from the tables of uses.md
// English is at the root, another language in a folder of its own (ja/). It fails when a link leads nowhere.
import { readFileSync as read, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, inline, cells, esc, slug } from './md.mjs';
import { translate } from './lang/words.mjs';
import en from './lang/en.mjs';
import ja from './lang/ja.mjs';
import SCENES from './uses-scenes.mjs';

const LANGS = [en, ja];
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), guide = join(root, 'docs/guide');
const out = process.env.SITE_OUT || join(root, 'build/site');
const REPO = 'https://github.com/HubShip/HubShip';
const SITE = (process.env.SITE_URL || 'https://hubship.github.io/HubShip').replace(/\/$/, '').replace(/^http:/, 'https:');
const src = f => read(join(here, f), 'utf8');

/* ---- Guides: which file is in which language ---- */
const allFiles = readdirSync(guide).filter(f => f.endsWith('.md'));
const langOf = f => LANGS.find(l => l !== en && f.endsWith(l.md)) ?? en;
const nameOfFile = f => /^https:/.test(f) ? f : f.slice(0, -langOf(f).md.length);
// the drawings at the top of each guide
const ART = { uses: ['temp', 'door'], needs: ['board', 'temp'], try: ['pc'], 'make-room': ['temp', 'book'], 'make-button': ['button', 'lamp'], 'make-screen': ['screen'], tour: ['logo', 'board'], install: ['pc', 'logo'], start: ['temp', 'logo'], data: ['temp', 'book'], workflow: ['clock', 'fan'], control: ['phone', 'lamp'], connection: ['antenna', 'logo'], board: ['board', 'pc'], security: ['key'], fleet: ['board', 'board'], 'updating-devices': ['files', 'board'], reliable: ['silent', 'clock'], costs: ['book'], leaving: ['files', 'pc'], operate: ['person', 'clock'], recipes: ['clock', 'phone'], pitfalls: ['silent'], trace: ['book', 'clock'], words: ['files'], sensors: ['soil', 'weight'], library: ['files', 'board'], battery: ['battery', 'clock'], relay: ['antenna', 'antenna'], app: ['pc', 'key'], test: ['board', 'pc'], limits: ['level'], phone: ['phone', 'door'], invited: ['person', 'phone'], 'client-device': ['board'], 'client-app': ['pc'], 'how-it-works': ['clock', 'files'], 'build-your-own': ['pc', 'files'], 'cloudflare-parts': ['files'] };
const WAYS = ['socket', 'battery', 'wifi', 'radio', 'screen'], PAIRS = { A: ['socket', 'wifi'], B: ['battery', 'wifi'], C: ['battery', 'radio'] };
const HAND = new Set(['README', 'before']);   // the index and the first page are made by hand
/** The page of a guide, from the root of the site. */
const pageOf = f => { const l = langOf(f), n = nameOfFile(f); return l.dir + (n === 'before' ? 'index.html' : n === 'README' ? 'guide/index.html' : `guide/${n}.html`); };

/* ---- What every page has ---- */
const logo = src('logo.svg').replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');
/** Where a Japanese heading may break: after a mark or a particle. Chrome finds phrases by itself; Safari and Firefox use these (style.css). */
const phrases = t => t.replace(/([、。！？」）]|(?:から|まで|より|[をがにはでのへ]|(?<!ひ)と)(?=[\u4e00-\u9fff\u30a1-\u30faA-Za-z0-9「]))(?![、。！？」）]|$)/g, '$1<wbr>');
const icons = src('icons.svg').replace('</svg>\n', `<symbol id="logo" viewBox="0 0 64 64">${logo}</symbol></svg>`);
const mark = '<svg viewBox="0 0 64 64" aria-hidden="true"><use href="#logo"/></svg>';
const pages = {}, paths = new Set(LANGS.flatMap(l => ['index.html', 'overview.html', 'uses.html'].map(p => l.dir + p)).concat(allFiles.map(pageOf)));
const from = (page, to) => posix.relative(posix.dirname(page), to);
const plainPath = p => p.replace(/(^|\/)index\.html$/, '$1');
/** The same page in another language, or the index of its guides. */
const twin = (l, rest) => paths.has(l.dir + rest) ? l.dir + rest : l.dir + 'guide/index.html';

function page(l, rest, html) {
  const path = l.dir + rest, to = p => from(path, l.dir + p), g = f => paths.has(`${l.dir}guide/${f}.html`) ? `<li><a href="${to(`guide/${f}.html`)}">` : '';
  const others = LANGS.filter(o => o !== l), lang = (o, t) => `<a href="${from(path, twin(o, rest))}" lang="${o.code}" hreflang="${o.code}" aria-label="${o.name}">${t}</a>`;
  const nav = k => {
    const a = (h, t, x, c = '') => `<a href="${h}"${x === k ? ' aria-current="page"' : ''}${c}>${t}</a>`;
    return `<header class="top"><nav aria-label="${l.nav}"><a class="logo" href="${to('index.html')}">${mark}HubShip</a>${a(to('index.html'), l.top, 'index', ' class="wide"')}${a(to('overview.html'), l.how, 'how')}${a(to('uses.html'), l.uses, 'uses')}${a(to('guide/index.html'), l.guide, 'guide')}${a(REPO, 'GitHub', '-', ' class="repo"')}${others.map(o => lang(o, o.short)).join('')}</nav></header>`;
  };
  const li = (f, t) => g(f) && `${g(f)}${t}</a></li>`;
  const foot = () => `<footer class="band foot"><div class="in"><div><a class="logo" href="${to('index.html')}">${mark}HubShip</a><p>${l.about}</p></div>
<div><h2>${l.learn}</h2><ul><li><a href="${to('index.html')}">${l.does}</a></li><li><a href="${to('overview.html')}">${l.glance}</a></li><li><a href="${to('uses.html')}">${l.uses}</a></li>${li('needs', l.needs)}</ul></div>
<div><h2>${l.use}</h2><ul>${li('try', l.try)}<li><a href="${to('guide/index.html')}">${l.guide}</a></li>${li('sensors', l.sensors)}</ul></div>
<div><h2>${l.build}</h2><ul><li><a href="${REPO}">GitHub</a></li>${li('build-your-own', l.own)}<li><a href="${REPO}/blob/main/LICENSE">MIT License</a></li>${others.map(o => `<li>${lang(o, o.name)}</li>`).join('')}</ul></div></div></footer>`;
  const un = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const title = esc(un(html.match(/<title>(.*?)<\/title>/)[1])), desc = esc(un(html.match(/name="description" content="(.*?)"/)[1]));
  const same = LANGS.filter(o => paths.has(o.dir + rest)), url = o => `${SITE}/${plainPath(o.dir + rest)}`;
  const alt = same.length > 1 ? same.map(o => `<link rel="alternate" hreflang="${o.code}" href="${url(o)}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${url(en)}">` : '';
  const og = `img/og${l === en ? '' : '.' + l.code}.png`;
  const head = () => `<link rel="icon" href="${from(path, 'favicon.ico')}" sizes="32x32">
<link rel="icon" href="${from(path, 'logo.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${from(path, 'apple-touch-icon.png')}">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${url(l)}">${alt}
<meta property="og:type" content="website"><meta property="og:site_name" content="HubShip"><meta property="og:locale" content="${l.locale}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta property="og:url" content="${url(l)}"><meta property="og:image" content="${SITE}/${og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${l.card}">
<meta name="twitter:card" content="summary_large_image">`;
  // Styles, pictures and typefaces are shared: in the folder of a language they are one step further up.
  if (l.dir) html = html.replace(/(\s(?:href|src)=")(?!https?:|#)([^"]+\.(?:css|png|svg))"/g, (_, a, u) => `${a}${'../'.repeat(l.dir.split('/').length - 1)}${u}"`);
  if (l === ja) html = html.replace(/<(h[123]|legend)[ >][\s\S]*?<\/\1>/g, h => h.replace(/>[^<]+/g, phrases));
  pages[path] = html.replace(/<html lang="\w+">/, `<html lang="${l.code}">`).replace('<!--head-->', head)
    .replace('<!--icons-->', () => icons).replace(/<!--nav:(\w+)-->/, (_, k) => nav(k)).replace('<!--foot-->', foot);
}

/* ---- The pages made by hand, in the words of a language ---- */
const used = Object.fromEntries(LANGS.map(l => [l.code, new Set()])), leftOver = {};
function hand(l, f) {
  let s = src(f).replace('<!--whole-->', () => src('part-whole.html')); if (l === en) return s;
  const left = []; s = translate(s, f.endsWith('.js'), l.words, used[l.code], left); (leftOver[l.code] ??= []).push(...left);
  // a picture that has a version in this language
  return s.replace(/(src=")(img\/[\w-]+)(\.\w+")/g, (a, x, n, y) => existsSync(join(guide, `${n}.${l.code}${y.slice(0, -1)}`)) ? `${x}${n}.${l.code}${y}` : a);
}

let count, kindsOfEn;
for (const l of LANGS) {
  const files = allFiles.filter(f => langOf(f) === l), file = n => n + l.md;
  /** Where a link of a guide leads, seen from the folder of the guides of this language. */
  const link = u => {
    if (u.startsWith(SITE + '/')) return from(`${l.dir}guide/x.html`, u.slice(SITE.length + 1));
    if (/^(https?:|mailto:)/.test(u)) return u;
    const [p, h] = u.split('#'), hash = h ? '#' + h : '';
    if (!p) return hash;
    if (allFiles.includes(p)) return from(`${l.dir}guide/x.html`, pageOf(p)) + hash;
    if (p.startsWith('img/')) return '../' + p;
    const full = posix.join('docs/guide', p);
    if (!existsSync(join(root, full))) throw new Error(`a link of a guide leads nowhere: ${u}`);
    return `${REPO}/${/\.[a-z]+$/.test(full) ? 'blob' : 'tree'}/main/${full.replace(/\/$/, '')}${hash}`;
  };

  /* ---- Guides. The order and the descriptions come from the tables of README ---- */
  const groups = []; let g2 = '';
  for (const s of read(join(guide, file('README')), 'utf8').split('\n')) {
    let m;
    if ((m = s.match(/^## (.*)/))) { g2 = m[1]; groups.push({ title: g2, items: [] }); }
    else if ((m = s.match(/^### (.*)/))) groups.push({ title: m[1], items: [] });
    else if (s.startsWith('|') && (m = s.match(/\[([^\]]+)\]\(([\w-]+(?:\.\w+)?\.md|https:[^)]+overview\.html)\)/)) && groups.length) { const c = cells(s), k = c.findIndex(x => x.includes(m[2])); groups.at(-1).items.push({ t: m[1], f: m[2], d: c[k + 1] ?? '' }); }
  }
  const menu = groups.filter(g => g.items.length && !(l.skip && g.title.startsWith(l.skip)));
  const items = menu.flatMap(g => g.items), listed = new Set(items.map(i => i.f));
  const missing = files.filter(f => !HAND.has(nameOfFile(f)) && !listed.has(f));
  if (missing.length) throw new Error(`${file('README')} does not list: ${missing.join(' ')}`);
  const side = f => `<ul>${menu.map(g => `<li><details${g.items.some(i => i.f === f) ? ' open' : ''}><summary>${esc(g.title.replace(/（.*?）/, ''))}</summary><ul>${g.items.map(i => `<li><a href="${link(i.f)}"${i.f === f ? ' aria-current="page"' : ''}>${esc(i.t)}</a></li>`).join('')}</ul></details></li>`).join('')}</ul>`;
  const order = [...listed].filter(f => files.includes(f) && !HAND.has(nameOfFile(f)));
  const nameOf = Object.fromEntries(items.map(i => [i.f, i.t]));
  const plain = s => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '');
  const tpl = hand(l, 'guide.html').replace('<!--more-icons-->', () => src('more-icons.svg'));
  for (const f of order) {
    const text = read(join(guide, f), 'utf8');
    const title = plain(text.match(/^# (.*)/m)[1]);
    const first = plain(text.split('\n').slice(1).find(s => s.trim() && !/^[#>|!\-`]/.test(s.trim())) ?? title).slice(0, l === en ? 200 : 120);
    // The list "On this page" stands at the side, so it is taken out of the text.
    const body = text.replace(/^# .*\n/, '').replace(new RegExp(`\\n${l.onThis}\\n\\n(?:\\s*- .*\\n)+`), '\n');
    const { html, heads } = render(body, link);
    const toc = heads.filter(h => h.n === 2).map(h => `<li><a href="#${h.id}">${esc(plain(h.text))}</a></li>`).join('');
    const k = order.indexOf(f), pn = (x, t, c) => x ? `<a class="${c}" href="${link(x)}"><span>${t}</span>${esc(nameOf[x])}</a>` : '<i></i>';
    const about = plain(items.find(i => i.f === f)?.d ?? '');
    const fill = { title: esc(title), desc: esc(first), about: about ? `<p class="about">${esc(about)}</p>` : '', art: `<svg viewBox="0 0 200 110" aria-hidden="true">${(ART[nameOfFile(f)] ?? ['book']).map((i, n, a) => `<use href="#${i === 'logo' ? 'logo' : 'i-' + i}" x="${a.length === 1 ? 55 : n * 102 + 5}" y="10" width="90" height="90"/>`).join('')}</svg>`, side: side(f), toc: toc ? `<nav class="toc" aria-label="${l.onThis}"><details><summary>${l.onThis}</summary><ul>${toc}</ul></details></nav>` : '', body: html, next: pn(order[k - 1], l.prev, 'prev') + pn(order[k + 1], l.next, 'nxt'), edit: `${REPO}/blob/main/docs/guide/${f}` };
    page(l, `guide/${nameOfFile(f)}.html`, tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k]));
  }
  const rows = g => g.items.filter(i => nameOfFile(i.f) !== 'before').map(i => `<li><a href="${link(i.f)}"${langOf(i.f) === l || /^https:/.test(i.f) ? '' : ` hreflang="${langOf(i.f).code}"`}><b>${esc(i.t)}</b><span>${esc(plain(i.d))}</span></a></li>`).join('');
  const lists = menu.filter(g => !g.title.startsWith(l.makes)), first = lists.filter(g => l.shown.some(t => g.title.startsWith(t)));
  const sect = lists.map(g => `<details id="${slug(g.title)}"${first.includes(g) ? ' open' : ''}><summary><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${l.groupArt.find(([t]) => g.title.startsWith(t))?.[1] ?? 'book'}"/></svg><h2>${esc(g.title.replace(/（.*?）/, ''))}</h2><span>${l.pages(g.items.filter(i => nameOfFile(i.f) !== 'before').length)}</span></summary><ul class="list">${rows(g)}</ul></details>`).join('');
  page(l, 'guide/index.html', hand(l, 'guide-index.html').replace('<!--more-icons-->', () => src('more-icons.svg')).replace('<!--sections-->', () => sect));

  /* ---- Uses: a page made from the tables of the guide ---- */
  const usesText = read(join(guide, file('uses')), 'utf8'), kinds = [];
  const L = u => { const x = link(u); return /^(https?:|#)/.test(x) ? x : posix.join('guide', x); };
  const usesHtml = Object.entries(l.places).map(([id, name], n) => {
    const part = usesText.split(new RegExp(`^## ${n + 2}\\. .*$`, 'm'))[1].split(/^## /m)[0];
    const list = part.split('\n').filter(s => s.startsWith('|')).slice(2).map(cells).map(([what, parts, type, num, care]) => {
      const kind = type === 'D' ? 'screen' : (l.icons.find(([w]) => parts.toLowerCase().includes(w.toLowerCase())) ?? [, 'pc'])[1]; kinds.push(kind);
      const types = [...new Set(type.match(/[A-E]/g))], at = kinds.length - 1, scene = SCENES[at];
      if (!scene || (l === en && !what.startsWith(scene[0]))) throw new Error(`uses-scenes.mjs: number ${at + 1} is not "${what}"`);
      const short = type === 'D' ? l.onlyScreen : type === 'E' ? l.onlyProgram : parts.replace(/\s*[（(][^）)]*[）)]/g, '');
      const by = [...new Set(types.flatMap(t => ({ A: ['socket', 'wifi'], B: ['battery', 'wifi'], C: ['battery', 'radio'] })[t] ?? ['screen']))].sort((a, b) => WAYS.indexOf(a) - WAYS.indexOf(b)), how = types.map(t => l.power[t]).join(l.or);
      const device = by[0] === 'screen' ? '' : `<path class="wire" d="M166 96Q190 128 214 104"/><rect x="212" y="72" width="80" height="60" rx="11" fill="#20242c"/><rect x="222" y="82" width="42" height="40" rx="4" fill="#46a85f"/><rect x="229" y="90" width="18" height="18" rx="2" fill="#d9dde2"/><circle cx="286" cy="66" r="25" fill="#fff" stroke="#20242c" stroke-width="4"/><use href="#i-${kind}" x="269" y="49" width="34" height="34"/>`;
      return `<li data-kind="${kind}"${scene[4] ? ' data-look' : ''}><svg class="shot" viewBox="0 0 320 170" aria-hidden="true"><rect class="ground" y="132" width="320" height="38"/><use href="#s-${scene[1]}" x="${device ? 34 : 98}" y="22" width="126" height="126"/>${device}</svg><h3>${inline(what, L)}</h3>${scene[4] ? `<p class="only"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-book"/></svg>${l.look}</p>` : ''}<p class="gain">${scene[l === en ? 2 : 3]}</p><dl class="bits"><dt>${l.takes}</dt><dd>${device ? `${l.board}${l.plus}${inline(l.lower(short), L)}` : inline(short, L)}</dd>${device ? `<dt>${l.powerBy}</dt><dd class="by">${types.filter(t => PAIRS[t]).map(t => `<span>${PAIRS[t].map(w => `<svg viewBox="0 0 40 24" aria-hidden="true"><use href="#p-${w}"/></svg>`).join('')}${l.pair[t]}</span>`).join(`<i>${l.either}</i>`)}</dd>` : ''}</dl><details><summary>${l.more}</summary><dl><dt>${l.part}</dt><dd>${inline(parts, L)}</dd><dt>${l.many}</dt><dd>${inline(num, L)}</dd><dt>${l.connect}</dt><dd>${how}</dd>${care ? `<dt>${l.care}</dt><dd>${inline(care.replace(...l.box), L)}</dd>` : ''}</dl></details></li>`;
    });
    const warn = part.split('\n').filter(s => s.startsWith('> ')).map(s => s.slice(2));
    return `<section class="band place ${id}" id="${id}"><div class="in"><h2>${name}</h2>${warn.length ? `<aside class="warn">${warn.map(s => `<p>${inline(s, L)}</p>`).join('')}</aside>` : ''}<ul class="uses">${list.join('')}</ul>${list.length > 4 ? `<p class="rest"><button class="btn two" type="button">${l.all(list.length)}</button></p>` : ''}</div></section>`;
  }).join('');
  if (l === en) { count = kinds.length; kindsOfEn = kinds; }
  else kindsOfEn.forEach((k, i) => { if (kinds[i] !== k || kinds.length !== count) throw new Error(`${file('uses')}: use ${i + 1} is ${kinds[i]}, in English ${k} (${kinds.length} and ${count} uses)`); });
  const chips = `<button type="button" id="look" data-kind="look" aria-pressed="false"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-book"/></svg>${l.look}</button>` + Object.entries(l.kinds).filter(([k]) => kinds.includes(k)).map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="false"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${k}"/></svg>${t}</button>`).join('');
  page(l, 'uses.html', hand(l, 'uses.html').replace('<!--scenes-->', () => src('scenes.svg')).replace('<!--places-->', () => usesHtml).replace('<!--chips-->', () => chips).replace('{{count}}', count));

  page(l, 'index.html', hand(l, 'index.html'));
  page(l, 'overview.html', hand(l, 'overview.html').replace('{{count}}', count));
}
pages['404.html'] = src('404.html').replaceAll('{{SITE}}', SITE);

/* ---- Writing ---- */
rmSync(out, { recursive: true, force: true });
for (const l of LANGS) { mkdirSync(join(out, l.dir, 'guide'), { recursive: true }); for (const f of ['top.js', 'overview.js', 'uses.js']) writeFileSync(join(out, l.dir, f), hand(l, f)); }
for (const [p, h] of Object.entries(pages)) writeFileSync(join(out, p), h);
for (const f of ['style.css', 'top.css', 'overview.css', 'uses.css', 'guide.css', 'logo.svg', 'favicon.ico', 'apple-touch-icon.png', 'font', 'img']) cpSync(join(here, f), join(out, f), { recursive: true });
cpSync(join(guide, 'img'), join(out, 'img'), { recursive: true });
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(pages).filter(p => p !== '404.html').map(p => `<url><loc>${SITE}/${plainPath(p)}</loc></url>`).join('')}</urlset>\n`);

/* ---- Looking for what is wrong ---- */
let bad = 0; const say = m => { bad++; console.error(m); };
for (const l of LANGS) if (l.words) for (const w of Object.keys(l.words)) if (!used[l.code].has(w)) say(`lang/${l.code}.mjs: no longer used: ${w}`);
for (const [c, w] of Object.entries(leftOver)) { const s = [...new Set(w)].filter(x => /[a-z]{2,} [a-z]{2,}/i.test(x) && !/^[MmLl]?[\d.]|[={}#;]|^[\w-]+( [a-z][\w-]*)+$/.test(x)); if (s.length) say(`lang/${c}.mjs: no words for: ${s.join(' | ')}`); }
const ids = Object.fromEntries(Object.entries(pages).map(([p, h]) => [p, new Set([...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))]));
for (const [p, h] of Object.entries(pages)) for (const m of h.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
  const u = m[1]; if (/^(https?:|mailto:)/.test(u) || p === '404.html') continue;
  const [t, a] = u.split('#'), to = t ? posix.join(posix.dirname(p), t) : p;
  if (!existsSync(join(out, to))) say(`${p}: leads nowhere: ${u}`);
  else if (a && ids[to] && !ids[to].has(decodeURIComponent(a))) say(`${p}: no such heading: ${u}`);
}
// characters that the typeface of the headings does not have
const need = new Set([...'0123456789:°.%'].concat(...LANGS.flatMap(l => ['index.html', 'overview.html', 'uses.html', 'guide-index.html', 'top.js', 'overview.js', 'uses.js'].map(f => [...hand(l, f)]))));
for (const h of Object.values(pages)) for (const m of h.matchAll(/<(h[123]|legend)[ >][\s\S]*?<\/\1>/g)) for (const c of m[0].replace(/<[^>]*>/g, '').replace(/&\w+;/g, '')) need.add(c);
if (process.env.CHARS) writeFileSync(process.env.CHARS, [...need].filter(c => c > ' ').sort().join(''));
else { const have = new Set(src('font/chars.txt')), lack = [...need].filter(c => c > '~' && !have.has(c)); if (lack.length) console.error(`not in the typeface of the headings (shown in another one): ${lack.join('')} → site/README.md, "Typeface"`); }
console.log(`${Object.keys(pages).length} pages, ${count} uses. Broken: ${bad}. → ${out}`);
if (bad) process.exit(1);
