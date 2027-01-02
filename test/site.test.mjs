// 公開ページ: 組み立てられるか、開けるか、触ると動くか
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url).pathname, out = mkdtempSync(join(tmpdir(), 'hubship-site-'));
let browser, said, skip = false;
before(async () => {
  said = execFileSync('node', ['site/build.mjs'], { cwd: root, env: { ...process.env, SITE_OUT: out, SITE_URL: 'http://example.test/x/' }, stdio: 'pipe' }).toString();
  try { const { chromium } = await import('playwright-core'); browser = await chromium.launch({ channel: 'chrome' }); } catch { skip = true; }
});
after(async () => { await browser?.close(); rmSync(out, { recursive: true, force: true }); });

async function open(path, size = { width: 1280, height: 800 }) {
  const p = await browser.newPage({ viewport: size, reducedMotion: 'reduce' }); p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  p.on('request', r => { if (/^https?:/.test(r.url())) p.errors.push('外へ: ' + r.url()); });
  p.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') p.errors.push('読めない: ' + r.url()); });   // 取り消しは、次のページへ移ったため
  await p.goto(pathToFileURL(join(out, path)).href); return p;
}
const pages = () => ['', 'ja/'].flatMap(d => ['index.html', 'overview.html', 'uses.html', ...readdirSync(join(out, d, 'guide')).map(f => 'guide/' + f)].map(f => d + f));
const JA = /[\u3040-\u30ff\u4e00-\u9fff]/;

test('組み立てられて、切れたリンクがない', () => {
  assert.match(said, /Broken: 0/);
  for (const [d, og] of [['', 'og'], ['ja/', 'og.ja']]) {
    const h = readFileSync(join(out, d, 'index.html'), 'utf8'); assert.ok(h.includes(`og:image" content="https://example.test/x/img/${og}.png"`)); assert.ok(h.includes(`<link rel="canonical" href="https://example.test/x/${d}">`));
    assert.ok(h.includes('hreflang="en" href="https://example.test/x/"') && h.includes('hreflang="ja" href="https://example.test/x/ja/"'), 'もう1つの言葉へ案内する'); assert.ok(readdirSync(join(out, 'img')).includes(`${og}.png`));
  }
  for (const p of pages()) { const t = readFileSync(join(out, p), 'utf8'); assert.doesNotMatch(t, /\{\{(title|desc|side|toc|body|next|edit)\}\}|<!--(head|nav|foot|icons)|\u0000/, p); }
  // ほかのサイトへのリンクだけが、別のウインドウで開く
  let away = 0; for (const p of pages()) for (const [x] of readFileSync(join(out, p), 'utf8').matchAll(/<a [^>]*>/g)) { const out_ = /href="https?:\/\/(?!example\.test\/x\/)/.test(x); away += out_; assert.equal(x.includes('target="_blank"'), out_, `${p}: ${x}`); }
  for (const p of pages()) { const t = readFileSync(join(out, p), 'utf8'); assert.equal(t.split('class="away"').length, t.split('target="_blank"').length, `${p}: 印が付いている`); }
  assert.ok(away > 100);
});

test('Worker を動かさずに出る「/」のページから、ガイドのその場所へ行ける', () => {
  const links = [...readFileSync(join(root, 'core/still/index.html'), 'utf8').matchAll(/href="https:\/\/hubship\.github\.io\/HubShip\/([^"#]+)#([^"]+)"/g)]; assert.equal(links.length, 2);
  for (const [, page, place] of links) assert.ok(readFileSync(join(out, page), 'utf8').includes(`id="${place}"`), page);
});

test('どのページも、せまい画面で横にはみ出さず、外へ通信しない', async t => {
  if (skip) return t.skip('Chrome がない');
  const p = await open('index.html', { width: 360, height: 740 });
  for (const path of pages()) {
    await p.goto(pathToFileURL(join(out, path)).href);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, path);
    assert.deepEqual(p.errors, [], path);
  }
  await p.close();
});

test('はじめのページは、触ると動く', async t => {
  if (skip) return t.skip('Chrome がない');
  const p = await open('ja/index.html');
  const at = m => p.$eval('#hour', (e, m) => { e.value = m; e.dispatchEvent(new Event('input')); }, m);
  const has = (sel, c) => p.$eval(sel, (e, c) => e.classList.contains(c), c);
  // 数が、手元に集まる
  await at(280); assert.equal(await p.textContent('#temp'), '2.1°'); assert.equal(await p.textContent('#gnow'), '2.1°'); assert.match(await p.textContent('#now'), /記録に残る/);
  await at(690); assert.equal(await p.textContent('#told'), ''); assert.equal(await p.textContent('#visits'), await p.textContent('#snow') + '人');
  const early = (await p.getAttribute('#gtod', 'd')).length; await at(720); assert.ok((await p.getAttribute('#gtod', 'd')).length > early, 'グラフが伸びる');
  assert.ok(await has('#fan', 'run')); assert.match(await p.textContent('#told'), /1号ハウスが暑い/);
  await at(800); assert.ok(!await has('#fan', 'run')); assert.equal(await p.textContent('#told'), '');
  await at(1300); assert.ok(await has('#doorlight', 'on')); assert.equal(await p.getAttribute('#hero', 'data-sky'), 'night');
  await at(1400); assert.ok(!await has('#lamps', 'on'));
  await at(0); assert.equal(await p.textContent('#told'), '');

  // コンセプトの順: はじめに「自分専用のしくみ」、使い方は「集める」から
  assert.deepEqual(await p.$$eval('main>section', l => l.slice(0, 3).map(e => e.id)), ['hero', 'what', 'six']);
  assert.match(await p.textContent('#what h2'), /自分の Cloudflare に置いて使う、自分専用のしくみ/);
  assert.deepEqual(await p.$$eval('#six .k', l => l.map(e => e.textContent)), ['1集める', '2活用する', '3自動で動かす', '4操作する', '5管理する']);
  assert.match(await p.textContent('#stG'), /4:40は、2.1度。/);
  await p.click('#beside [data-b=g2]'); assert.match(await p.textContent('#stG'), /2号ハウスのほうが、3.1度高い/); assert.ok(await p.isVisible('#k2'));
  await p.click('#beside [data-b=wk]'); await p.fill('#when', '720'); assert.match(await p.textContent('#stG'), /1週間前より、9.4度高い/);
  await p.click('#beside [data-b=""]'); assert.ok(!await p.isVisible('#k2'));
  await p.click('#devs li:nth-child(5) button'); assert.match(await p.textContent('#stM'), /店の冷蔵庫/); await p.click('#devs li:nth-child(5) button'); assert.match(await p.textContent('#stM'), /6台とも/);

  await p.fill('#deg', '35'); assert.ok(await p.isVisible('#popA')); assert.match(await p.textContent('#stA'), /回っています/);
  await p.fill('#deg', '29'); assert.ok(await p.isVisible('#popA'), '境目のすぐ下では、まだ止まらない');
  await p.fill('#deg', '25'); assert.ok(!await p.isVisible('#popA'));
  await p.click('#push'); assert.match(await p.textContent('#stB'), /点きました/);
  await p.click('#push'); assert.match(await p.textContent('#stB'), /消えています/);
  await p.click('#whens button:nth-child(5)'); await p.click('#dos button:nth-child(8)');
  assert.equal(await p.textContent('#sentence'), '水もれしたら、水を止める。');
  await p.click('#dice'); assert.notEqual(await p.textContent('#sentence'), '水もれしたら、水を止める。');
  assert.equal(await p.$$eval('svg use', us => us.filter(u => !document.querySelector(u.getAttribute('href'))).length), 0, '絵のない印がない');
  assert.deepEqual(p.errors, []); await p.close();
});

test('使い道のページは、しぼりこめて、つなぎ方を引ける', async t => {
  if (skip) return t.skip('Chrome がない');
  const p = await open('ja/uses.html');
  const all = await p.$$eval('.uses li', l => l.length); assert.ok(all >= 40);
  await p.click('#chips button[data-kind=door]');
  const some = await p.$$eval('.uses li:not([hidden])', l => l.length); assert.ok(some > 0 && some < all);
  await p.click('#chips button[data-kind=door]'); assert.equal(await p.$$eval('.uses li:not([hidden])', l => l.length), all);
  await p.click('#p0'); await p.click('#w0'); assert.match(await p.textContent('#ans'), /遠くまで届く無線/);
  assert.match(await p.textContent('.warn'), /100 V/);
  await p.goto('about:blank'); await p.goto(pathToFileURL(join(out, 'ja/uses.html')).href + '#look'); const look = await p.$$eval('.uses li:not([hidden])', l => l.length); assert.ok(look > 10 && look < all, '集めるだけで足りるもの');
  assert.deepEqual(p.errors, []); await p.close();
});

test('ひと目でわかるページは、読み進めると、絵ができていく', async t => {
  if (skip) return t.skip('Chrome がない');
  for (const [dir, size] of [['ja/', { width: 1280, height: 800 }], ['', { width: 390, height: 800 }]]) {
    const p = await open(dir + 'overview.html', size), off = id => p.$eval('#' + id, e => e.classList.contains('off'));
    const go = n => p.evaluate(async n => { document.querySelector(`[data-n="${n}"]`).scrollIntoView(); scrollBy(0, innerWidth < 900 ? -document.querySelector('.stick').offsetHeight : 0); await new Promise(r => setTimeout(r, 120)); }, n);
    await go(1); assert.ok(await off('gDevice') && await off('gTemp') && !await off('gAsk'), 'まだ、機器がない');
    await go(4); assert.ok(!await off('gNote') && await off('gRule') && await off('gPhone') && await off('gTemp'), '温度の札は、決まりの章から');
    await go(5); assert.ok(!await off('glook') && await off('gRule'), '見るだけなら、決まりは要らない'); await p.click('#two'); assert.match(await p.textContent('#lks'), /3\.1°/);
    await go(6); assert.ok(!await off('gRule') && !await off('gTemp') && !await off('wn1') && await off('gFanline'), '知らせるだけ'); await p.fill('#rl', '36'); assert.ok(await off('wn1')); await p.fill('#rl', '32');
    await go(7); assert.ok(await p.$eval('#wfan', e => e.classList.contains('run'))); await p.fill('#tp', '25'); assert.ok(!await p.$eval('#wfan', e => e.classList.contains('run')));
    await go(8); await p.click('#cut'); await p.waitForFunction(() => !document.getElementById('wn2').classList.contains('off')); await p.click('#cut'); assert.ok(await off('wn2'));
    await go(5); assert.ok(!await off('glook') && await off('gRule'), '戻っても、合っている');
    assert.equal(await p.$$eval('#need .kit li', l => l.length), 4, '要るものは、4つだけ'); assert.match(await p.getAttribute('#need .more a', 'href'), /uses\.html$/);
    await p.click('#goals [data-l="4"]'); assert.equal(await p.$$eval('#stairs .on', l => l.length), 4);
    assert.equal(await p.$$eval('svg use', us => us.filter(u => !document.querySelector(u.getAttribute('href'))).length), 0);
    const words = await p.evaluate(() => document.body.innerText.replaceAll('日本語', '') + document.getElementById('world').textContent); if (!dir) assert.doesNotMatch(words, JA);
    assert.deepEqual(p.errors, []); await p.close();
  }
});

test('ガイドの図は、作り直したものと同じで、字がはみ出さず、重ならない', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'hubship-fig-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync('node', ['site/figures.mjs'], { cwd: root, env: { ...process.env, FIG_OUT: dir }, stdio: 'pipe' });
  const at = join(root, 'docs/guide/img'), figs = readdirSync(dir), text = readdirSync(join(root, 'docs/guide')).filter(f => f.endsWith('.md')).map(f => readFileSync(join(root, 'docs/guide', f), 'utf8')).join('\n');
  assert.deepEqual(readdirSync(at).filter(f => f.startsWith('fig-')), figs);
  for (const f of figs) { assert.equal(readFileSync(join(at, f), 'utf8'), readFileSync(join(dir, f), 'utf8'), `${f}: node site/figures.mjs で作り直す`); assert.ok(text.includes(`img/${f})`), `${f}: どのページにもない`); }
  if (skip) return;
  const p = await browser.newPage();
  for (const f of figs) {
    await p.setContent(readFileSync(join(dir, f), 'utf8'));
    assert.deepEqual(await p.evaluate(() => {
      const s = document.querySelector('svg'), r = s.getBoundingClientRect(), T = [...s.querySelectorAll(':scope>text')].map(t => [t.textContent, t.getBoundingClientRect()]);
      return T.flatMap(([c, a], i) => [...(a.left < r.left + 4 || a.right > r.right - 4 || a.top < r.top || a.bottom > r.bottom ? [`はみ出す: ${c}`] : []), ...T.slice(i + 1).filter(([, e]) => a.left < e.right - 1 && e.left < a.right - 1 && a.top + 5 < e.bottom - 5 && e.top + 5 < a.bottom - 5).map(([d]) => `重なる: ${c} / ${d}`)]);
    }), [], f);
  }
  await p.close();
});

test('英語のページには、日本語が出ない', async t => {
  if (skip) return t.skip('Chrome がない');
  const p = await open('index.html'), text = () => p.evaluate(() => [document.title, document.body.innerText, ...[...document.querySelectorAll('[aria-label],[alt]')].map(e => e.getAttribute('aria-label') ?? e.alt)].join('\n').replaceAll('日本語', '')), none = async what => assert.doesNotMatch(await text(), JA, what);
  assert.equal(await p.getAttribute('html', 'lang'), 'en'); await none('はじめ');
  for (let m = 0; m < 1440; m += 60) { await p.$eval('#hour', (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, m); await none(`${m}分`); }
  await p.$eval('#deg', e => { e.value = 38; e.dispatchEvent(new Event('input')); }); assert.match(await p.textContent('#stA'), /The fan is on/);
  await p.click('#push'); for (const b of await p.$$('#beside button, #devs button')) { await b.click(); await none('並べたあと'); } await none('触ったあと');
  for (const b of await p.$$('#whens button, #dos button')) { await b.click(); await none('組み合わせ'); }
  assert.match(await p.textContent('#sentence'), /^When .+, .+\.$/); assert.deepEqual(p.errors, []);
  for (const path of pages().filter(f => !f.startsWith('ja/'))) { await p.goto(pathToFileURL(join(out, path)).href); assert.equal(await p.getAttribute('html', 'lang'), 'en', path); await none(path); }
  await p.goto(pathToFileURL(join(out, 'uses.html')).href);
  for (const id of ['p0', 'w0', 'p1', 'w1']) { await p.click('#' + id); await none(id); }
  await p.click('#chips button'); assert.match(await p.textContent('#hit'), /\d+ uses/); await none('しぼったあと'); await p.close();
});

test('日本語のページには、英語の文が残らない', async t => {
  if (skip) return t.skip('Chrome がない');
  const p = await open('ja/index.html'), seen = () => p.evaluate(() => [...document.querySelectorAll('main *')].flatMap(e => [e.getAttribute('aria-label'), e.getAttribute('alt'), ...[...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data)]).filter(Boolean));
  const none = async what => assert.deepEqual((await seen()).filter(s => !JA.test(s) && /[a-z]{2,} [a-z]{2,}/i.test(s)), [], what);
  assert.equal(await p.getAttribute('html', 'lang'), 'ja'); await none('はじめ');
  for (let m = 0; m < 1440; m += 60) { await p.$eval('#hour', (e, v) => { e.value = v; e.dispatchEvent(new Event('input')); }, m); await none(`${m}分`); }
  await p.$eval('#deg', e => { e.value = 38; e.dispatchEvent(new Event('input')); }); await p.click('#push'); for (const b of await p.$$('#beside button, #devs button')) { await b.click(); await none('並べたあと'); } await none('触ったあと');
  for (const b of await p.$$('#whens button, #dos button')) { await b.click(); await none('組み合わせ'); }
  await p.goto(pathToFileURL(join(out, 'ja/uses.html')).href); for (const id of ['p0', 'w0', 'p1', 'w1']) { await p.click('#' + id); await none(id); }
  await p.close();
});
