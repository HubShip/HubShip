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
  p.on('requestfailed', r => p.errors.push('読めない: ' + r.url()));
  await p.goto(pathToFileURL(join(out, path)).href); return p;
}
const pages = () => ['index.html', 'uses.html', ...readdirSync(join(out, 'guide')).map(f => 'guide/' + f)];

test('組み立てられて、切れたリンクがない', () => {
  assert.match(said, /切れたリンク 0/);
  const h = readFileSync(join(out, 'index.html'), 'utf8');
  assert.match(h, /og:image" content="https:\/\/example\.test\/x\/img\/og\.png"/);
  for (const p of pages()) { const t = readFileSync(join(out, p), 'utf8'); assert.doesNotMatch(t, /\{\{(title|desc|side|toc|body|next|edit)\}\}|<!--(head|nav|foot|icons)|\u0000/, p); }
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
  const p = await open('index.html');
  const at = m => p.$eval('#hour', (e, m) => { e.value = m; e.dispatchEvent(new Event('input')); }, m);
  const has = (sel, c) => p.$eval(sel, (e, c) => e.classList.contains(c), c);
  await at(700); assert.ok(await has('#fan', 'run')); assert.match(await p.textContent('#told'), /1号ハウスが暑い/);
  await at(800); assert.ok(!await has('#fan', 'run')); assert.match(await p.textContent('#told li'), /治まりました/);
  await at(1300); assert.ok(await has('#doorlight', 'on')); assert.equal(await p.getAttribute('#hero', 'data-sky'), 'night');
  await at(1400); assert.ok(!await has('#lamps', 'on'));
  await at(0); assert.equal(await p.textContent('#told'), '');

  await p.fill('#deg', '35'); assert.ok(await p.isVisible('#popA')); assert.match(await p.textContent('#stA'), /回っています/);
  await p.fill('#deg', '29'); assert.ok(await p.isVisible('#popA'), '境目のすぐ下では、まだ止まらない');
  await p.fill('#deg', '25'); assert.ok(!await p.isVisible('#popA'));
  await p.click('#push'); assert.match(await p.textContent('#stB'), /点きました/);
  await p.click('#push'); assert.match(await p.textContent('#stB'), /消えています/);
  await p.click('#door'); await p.waitForSelector('#popD:not([hidden])', { timeout: 9000 });
  await p.click('#door'); assert.ok(!await p.isVisible('#popD'));
  for (let i = 0; i < 5; i++) await p.click('#adds button:last-child');
  assert.match(await p.textContent('#rank li.first'), /本町44/);
  await p.click('#whens button:nth-child(5)'); await p.click('#dos button:nth-child(8)');
  assert.equal(await p.textContent('#sentence'), '水もれしたら、水を止める。');
  await p.click('#dice'); assert.notEqual(await p.textContent('#sentence'), '水もれしたら、水を止める。');
  assert.equal(await p.$$eval('svg use', us => us.filter(u => !document.querySelector(u.getAttribute('href'))).length), 0, '絵のない印がない');
  assert.deepEqual(p.errors, []); await p.close();
});

test('使い道のページは、しぼりこめて、つなぎ方を引ける', async t => {
  if (skip) return t.skip('Chrome がない');
  const p = await open('uses.html');
  const all = await p.$$eval('.uses li', l => l.length); assert.ok(all >= 40);
  await p.click('#chips button[data-kind=door]');
  const some = await p.$$eval('.uses li:not([hidden])', l => l.length); assert.ok(some > 0 && some < all);
  await p.click('#chips button[data-kind=door]'); assert.equal(await p.$$eval('.uses li:not([hidden])', l => l.length), all);
  await p.click('#p0'); await p.click('#w0'); assert.match(await p.textContent('#ans'), /遠くまで届く無線/);
  assert.match(await p.textContent('.warn'), /100 V/);
  assert.deepEqual(p.errors, []); await p.close();
});
