// 公開ページを組み立てる。node site/build.mjs → build/site/
//   site/*.html        手で作ったページ
//   docs/guide/*.md    ガイド。同じ文を、読みやすい見た目のページにする
//   docs/guide/uses.ja.md の表 → 使い道のページ（uses.html）。二重に書かない
// 切れたリンクがあれば、失敗で終わる。
import { readFileSync as read, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, inline, cells, esc, slug } from './md.mjs';
import EN from './en.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), guide = join(root, 'docs/guide');
const out = process.env.SITE_OUT || join(root, 'build/site');
const REPO = 'https://github.com/hubship/hubship';
const SITE = (process.env.SITE_URL || 'https://hubship.github.io/hubship').replace(/\/$/, '').replace(/^http:/, 'https:');
const src = f => read(join(here, f), 'utf8');

/* ---- どのページにも入るもの ---- */
const logo = src('logo.svg').replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');
const icons = src('icons.svg').replace('</svg>\n', `<symbol id="logo" viewBox="0 0 64 64">${logo}</symbol></svg>`);
const mark = '<svg viewBox="0 0 64 64" aria-hidden="true"><use href="#logo"/></svg>';
const nav = (up, here) => {
  const a = (h, t, k, c = '') => `<a href="${h}"${k === here ? ' aria-current="page"' : ''}${c}>${t}</a>`;
  return `<header class="top"><nav aria-label="全体"><a class="logo" href="${up}index.html">${mark}HubShip</a>${a(up + 'index.html#touch', 'できること', '-', ' class="wide"')}${a(up + 'uses.html', '使い道', 'uses')}${a(up + 'guide/index.html', 'ガイド', 'guide')}${a(REPO, 'GitHub', '-')}${here === 'index' ? `<a href="${up}en/index.html" lang="en" hreflang="en" aria-label="English">EN</a>` : ''}</nav></header>`;
};
const foot = up => `<footer class="band foot"><div class="in"><div><a class="logo" href="${up}index.html">${mark}HubShip</a><p>自分の Cloudflare に置いて使う、自分専用のしくみ。作っている途中で、まだ配っていません。</p></div>
<div><h2>知る</h2><ul><li><a href="${up}index.html">できること</a></li><li><a href="${up}uses.html">使い道</a></li><li><a href="${up}guide/needs.html">要るものと、お金</a></li></ul></div>
<div><h2>使う</h2><ul><li><a href="${up}guide/try.html">手元で試す</a></li><li><a href="${up}guide/index.html">ガイド</a></li><li><a href="${up}guide/sensors.html">センサーのつなぎ方</a></li></ul></div>
<div><h2>作る</h2><ul><li><a href="${REPO}">GitHub</a></li><li><a href="${up}guide/build-your-own.html">似たものを作る</a></li><li><a href="${REPO}/blob/main/LICENSE">MIT License</a></li><li><a href="${up}en/index.html" lang="en" hreflang="en">English</a></li></ul></div></div></footer>`;
// 英語のはじめのページの、上の帯と下の帯
const navEn = up => `<header class="top"><nav aria-label="Main"><a class="logo" href="index.html">${mark}HubShip</a><a href="#touch" class="wide">What it does</a><a href="#places">Uses</a><a href="${REPO}">GitHub</a><a href="${up}index.html" lang="ja" hreflang="ja">日本語</a></nav></header>`;
const footEn = up => `<footer class="band foot"><div class="in"><div><a class="logo" href="index.html">${mark}HubShip</a><p>A system of your own, placed on your own Cloudflare account. Still being made, not yet released.</p></div>
<div><h2>Learn</h2><ul><li><a href="#touch">What it does</a></li><li><a href="${up}uses.html" hreflang="ja">Uses (Japanese)</a></li></ul></div>
<div><h2>Use</h2><ul><li><a href="${up}guide/try.html" hreflang="ja">Try it (Japanese)</a></li><li><a href="${up}guide/index.html" hreflang="ja">Guides (Japanese)</a></li></ul></div>
<div><h2>Build</h2><ul><li><a href="${REPO}">GitHub</a></li><li><a href="${REPO}/blob/main/LICENSE">MIT License</a></li><li><a href="${up}index.html" lang="ja" hreflang="ja">日本語</a></li></ul></div></div></footer>`;
const head = (up, path, title, desc) => `<link rel="icon" href="${up}favicon.ico" sizes="32x32">
<link rel="icon" href="${up}logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${SITE}/${path}">
<meta property="og:type" content="website"><meta property="og:site_name" content="HubShip"><meta property="og:locale" content="${path === 'en/' ? 'en_US' : 'ja_JP'}">${path === '' || path === 'en/' ? `<link rel="alternate" hreflang="ja" href="${SITE}/"><link rel="alternate" hreflang="en" href="${SITE}/en/">` : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}/${path}"><meta property="og:image" content="${SITE}/img/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${path === 'en/' ? 'HubShip. A greenhouse, a house and a shop at the foot of the mountains' : 'HubShip。山のふもとの、ビニールハウスと家と店の絵'}">
<meta name="twitter:card" content="summary_large_image">`;
const pages = {};
function page(path, html) {
  const up = '../'.repeat(path.split('/').length - 1);
  const title = html.match(/<title>(.*?)<\/title>/)[1], desc = html.match(/name="description" content="(.*?)"/)[1];
  const un = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  pages[path] = html.replace('<!--head-->', () => head(up, path.replace(/(^|\/)index\.html$/, '$1'), un(title), un(desc)))
    .replace('<!--icons-->', () => icons).replace(/<!--nav:(\w+)-->/, (_, k) => k === 'en' ? navEn(up) : nav(up, k)).replace('<!--foot-->', () => (path === 'en/index.html' ? footEn : foot)(up));
}

/* ---- ガイド ---- */
const files = readdirSync(guide).filter(f => f.endsWith('.ja.md'));
const DROP = new Set(['README.ja.md', 'before.ja.md']);   // 入口とはじめのページは、手で作ったものがある
function link(u) {
  if (/^(https?:|mailto:)/.test(u)) return u;
  const [p, h] = u.split('#'), hash = h ? '#' + h : '';
  if (!p) return hash;
  if (p === 'before.ja.md') return '../index.html';
  if (p === 'README.ja.md') return 'index.html' + hash;
  if (files.includes(p)) return p.replace('.ja.md', '.html') + hash;
  if (p.startsWith('img/')) return '../' + p;
  const full = posix.join('docs/guide', p);
  if (!existsSync(join(root, full))) throw new Error(`ガイドの中の、行き先のないリンク: ${u}`);
  return `${REPO}/${/\.[a-z]+$/.test(full) ? 'blob' : 'tree'}/main/${full.replace(/\/$/, '')}${hash}`;
}
// 入口の文書の表から、並びと説明を取る
const groups = []; let g2 = '';
for (const l of read(join(guide, 'README.ja.md'), 'utf8').split('\n')) {
  let m;
  if ((m = l.match(/^## (.*)/))) { g2 = m[1]; groups.push({ title: g2, id: g2, items: [], about: '' }); }
  else if ((m = l.match(/^### (.*)/))) groups.push({ title: m[1], id: m[1], items: [], about: '', under: g2 });
  else if (l.startsWith('|') && (m = l.match(/\[([^\]]+)\]\(([\w-]+\.ja\.md)\)/)) && groups.length) { const c = cells(l), k = c.findIndex(x => x.includes(m[2])); groups.at(-1).items.push({ t: m[1], f: m[2], d: c[k + 1] ?? '' }); }
}
const menu = groups.filter(g => g.items.length && !g.title.startsWith('突き合わせ'));
const listed = new Set(menu.flatMap(g => g.items.map(i => i.f)));
const missing = files.filter(f => !DROP.has(f) && !listed.has(f));
if (missing.length) throw new Error('ガイドの入口に載っていないページ: ' + missing.join(' '));
const side = f => `<ul>${menu.map(g => `<li><details${g.items.some(i => i.f === f) ? ' open' : ''}><summary>${esc(g.title.replace(/（.*?）/, ''))}</summary><ul>${g.items.map(i => `<li><a href="${link(i.f)}"${i.f === f ? ' aria-current="page"' : ''}>${esc(i.t)}</a></li>`).join('')}</ul></details></li>`).join('')}</ul>`;
const order = [...new Set(menu.flatMap(g => g.items.map(i => i.f)))].filter(f => !DROP.has(f));
const nameOf = Object.fromEntries(menu.flatMap(g => g.items.map(i => [i.f, i.t])));
const plain = s => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '');
const tpl = src('guide.html');
for (const f of order) {
  const text = read(join(guide, f), 'utf8');
  const title = plain(text.match(/^# (.*)/m)[1]).replace(/（下書き）/, '');
  const first = plain(text.split('\n').slice(1).find(l => l.trim() && !/^[#>|!\-`]/.test(l.trim())) ?? title).slice(0, 120);
  // 「このページの内容」の一覧は、横に出すので、本文からは外す
  const body = text.replace(/^# .*\n/, '').replace(/\nこのページの内容\n\n(?:\s*- .*\n)+/, '\n');
  const { html, heads } = render(body, link);
  const toc = heads.filter(h => h.n === 2).map(h => `<li><a href="#${h.id}">${esc(plain(h.text))}</a></li>`).join('');
  const k = order.indexOf(f), pn = (x, t, c) => x ? `<a class="${c}" href="${link(x)}"><span>${t}</span>${esc(nameOf[x])}</a>` : '<i></i>';
  const fill = { title: esc(title), desc: esc(first), side: side(f), toc: toc ? `<nav class="toc" aria-label="このページの内容"><details open><summary>このページの内容</summary><ul>${toc}</ul></details></nav>` : '', body: html, next: pn(order[k - 1], '前', 'prev') + pn(order[k + 1], '次', 'nxt'), edit: `${REPO}/blob/main/docs/guide/${f}` };
  page('guide/' + f.replace('.ja.md', '.html'), tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k]));
}

/* ---- ガイドの入口 ---- */
const rows = g => g.items.filter(i => i.f !== 'before.ja.md').map(i => `<li><a href="${link(i.f)}"><b>${esc(i.t)}</b><span>${esc(plain(i.d))}</span></a></li>`).join('');
const sect = menu.filter(g => !g.title.startsWith('作ってみる')).map(g => `<section id="${slug(g.id)}"><h2>${esc(g.title)}</h2><ul class="list">${rows(g)}</ul></section>`).join('');
page('guide/index.html', src('guide-index.html').replace('<!--sections-->', () => sect));

/* ---- 使い道 ---- */
const PLACES = [['2', 'home', '家'], ['3', 'farm', '畑、ハウス、牧場'], ['4', 'shop', '店、宿'], ['5', 'factory', '工場、倉庫、機械室'], ['6', 'wild', '山、川、留守の建物、学校、趣味']];
// 付けるものの言葉から、絵を選ぶ。上から順に、はじめに当たったもの
const ICON = [['CO2', 'co2'], ['水もれセンサー', 'water'], ['土の水分', 'soil'], ['溶存酸素', 'fish'], ['重さ', 'weight'], ['雨量', 'rain'], ['気圧', 'rain'], ['超音波', 'level'], ['押しボタン', 'button'], ['数えるボタン', 'motion'], ['電気柵', 'current'], ['電流', 'current'], ['振動', 'current'], ['光のセンサー', 'machine'], ['磁石', 'door'], ['人感', 'motion'], ['温', 'temp'], ['プログラム', 'pc']];
const NAME = { temp: '温度、湿度', door: '扉、わな', button: 'ボタン', co2: '空気（CO2）', water: '水もれ', soil: '土', level: '水位', rain: '雨、気象', motion: '人の動き', current: '電気、振動', machine: '機械', weight: '重さ', fish: 'いけす', screen: '画面', pc: 'コンピューター' };
const POWER = { A: '電源と Wi-Fi', B: '電池と Wi-Fi', C: '電池と遠くまで届く無線', D: '画面', E: 'もうあるコンピューター' };
const usesText = read(join(guide, 'uses.ja.md'), 'utf8'); let count = 0; const seen = {};
const usesHtml = PLACES.map(([n, id, name]) => {
  const part = usesText.split(new RegExp(`^## ${n}\\. .*$`, 'm'))[1].split(/^## /m)[0];
  const list = part.split('\n').filter(l => l.startsWith('|')).slice(2).map(cells).map(([what, parts, type, num, care]) => {
    const kind = type === 'D' ? 'screen' : (ICON.find(([w]) => parts.includes(w)) ?? [, 'pc'])[1];
    count++; seen[kind] = (seen[kind] ?? 0) + 1;
    const types = [...new Set(type.match(/[A-E]/g))], L = u => link(u).replace(/^(?!https?:|#|\.\.\/)/, 'guide/').replace(/^\.\.\//, '');
    return `<li data-kind="${kind}"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${kind}"/></svg><div><h3>${inline(what, L)}</h3><dl><dt>付けるもの</dt><dd>${inline(parts, L)}</dd><dt>置く数</dt><dd>${inline(num, L)}</dd><dt>つなぎ方</dt><dd>${types.map(t => POWER[t]).join('、または ')}</dd></dl>${care ? `<details><summary>気をつけること</summary><p>${inline(care.replace('（下の囲み）', '（上の囲み）'), L)}</p></details>` : ''}</div></li>`;
  });
  const warn = part.split('\n').filter(l => l.startsWith('> ')).map(l => l.slice(2)), L2 = u => link(u).replace(/^(?!https?:|#|\.\.\/)/, 'guide/');
  return `<section class="band place ${id}" id="${id}"><div class="in"><h2>${name}</h2>${warn.length ? `<aside class="warn">${warn.map(l => `<p>${inline(l, L2)}</p>`).join('')}</aside>` : ''}<ul class="uses">${list.join('')}</ul></div></section>`;
}).join('');
const chips = Object.entries(NAME).filter(([k]) => seen[k]).map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="false"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${k}"/></svg>${t}</button>`).join('');
page('uses.html', src('uses.html').replace('<!--places-->', () => usesHtml).replace('<!--chips-->', () => chips).replace('<!--count-->', count));

page('index.html', src('index.html'));
// 英語版。言葉を置きかえるだけで、絵と動きは同じもの
const enWords = [...EN].sort((a, b) => b[0].length - a[0].length), unused = new Set(EN.map(e => e[0]));
const english = (name, s) => {
  for (const [ja, en] of enWords) if (s.includes(ja)) { unused.delete(ja); s = s.replaceAll(ja, () => en); }
  const left = s.match(/[^<>'"`]*[\u3040-\u30ff\u4e00-\u9fff][^<>'"`]*/g);
  if (left) throw new Error(`${name}: 英語がない（site/en.mjs に足す）: ${[...new Set(left)].join(' | ')}`);
  return s;
};
page('en/index.html', english('index.html', src('index.html').replace(/<!-- .*? -->/g, '')).replace('<!--nav:index-->', '<!--nav:en-->').replace(/\s(href|src)="(?!https?:|#|top\.js)([^"]+)"/g, ' $1="../$2"'));
const topEn = english('top.js', src('top.js').replace(/\/\*.*?\*\//g, '').replace(/(^|\s)\/\/ .*$/gm, ''));
if (unused.size) throw new Error('site/en.mjs の、もう使われていない言葉: ' + [...unused].join(' | '));
page('404.html', src('404.html').replaceAll('{{SITE}}', SITE));

/* ---- 書き出す ---- */
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'guide'), { recursive: true });
mkdirSync(join(out, 'en'));
for (const [p, h] of Object.entries(pages)) writeFileSync(join(out, p), h);
writeFileSync(join(out, 'en/top.js'), topEn);
for (const f of ['style.css', 'top.css', 'top.js', 'uses.css', 'uses.js', 'guide.css', 'logo.svg', 'favicon.ico', 'apple-touch-icon.png', 'font', 'img']) cpSync(join(here, f), join(out, f), { recursive: true });
cpSync(join(guide, 'img'), join(out, 'img'), { recursive: true });
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(pages).filter(p => p !== '404.html').map(p => `<url><loc>${SITE}/${p.replace(/(^|\/)index\.html$/, '$1')}</loc></url>`).join('')}</urlset>\n`);

/* ---- 切れたリンクと、見出しの書体にない字を見る ---- */
let bad = 0; const say = m => { bad++; console.error(m); };
const ids = Object.fromEntries(Object.entries(pages).map(([p, h]) => [p, new Set([...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))]));
for (const [p, h] of Object.entries(pages)) for (const m of h.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
  const u = m[1]; if (/^(https?:|mailto:)/.test(u) || p === '404.html') continue;
  const [t, a] = u.split('#'), to = t ? posix.join(posix.dirname(p), t) : p;
  if (!existsSync(join(out, to))) say(`${p}: 行き先がない ${u}`);
  else if (a && ids[to] && !ids[to].has(decodeURIComponent(a))) say(`${p}: 見出しがない ${u}`);
}
const need = new Set([...'0123456789:°.%'].concat(...['index.html', 'uses.html', 'guide-index.html', 'top.js', 'uses.js'].map(f => [...src(f)])));
for (const h of Object.values(pages)) for (const m of h.matchAll(/<(h[123]|legend)[ >][\s\S]*?<\/\1>/g)) for (const c of m[0].replace(/<[^>]*>/g, '').replace(/&\w+;/g, '')) need.add(c);
if (process.env.CHARS) writeFileSync(process.env.CHARS, [...need].filter(c => c > ' ').sort().join(''));
else { const have = new Set(src('font/chars.txt')), lack = [...need].filter(c => c > '~' && !have.has(c)); if (lack.length) console.error(`見出しの書体にない字（ほかの書体で出る）: ${lack.join('')} → site/README.ja.md の「書体」`); }
console.log(`${Object.keys(pages).length} ページ、使い道 ${count}。切れたリンク ${bad}。→ ${out}`);
if (bad) process.exit(1);
