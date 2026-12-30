// The tutorials of the guide, followed step by step in a real browser, with the stand-in device (tools/device.mjs) for the
// hardware: docs/guide/try.ja.md, make-room.ja.md, make-button.ja.md, make-screen.ja.md. The JSON and the page of the
// screen are read out of the tutorials, and every name in 「」 that a reader has to find must be on the screen.
// SHOTS=folder also takes the pictures of the tutorials (docs/guide/img/try-*.png), never one that shows an address.
// Not run here: the sketches (they are compiled by hand), and what waits for five minutes (SLOW=1 waits for it).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { CODE, DOOR, install, stopAll, until } from './local.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = mkdtempSync(join(tmpdir(), 'tutorials-'));
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const skip = CHROME ? false : 'no Chrome on this machine', PORT = 8931, base = `http://localhost:${PORT}/${DOOR}/`;
const read = (page) => readFileSync(join(root, 'docs/guide', page), 'utf8');
const blocks = (page, kind) => [...read(page).matchAll(new RegExp('```' + kind + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
const put = (text, pairs) => pairs.reduce((t, [from, to]) => { assert.ok(t.includes(from), `the page no longer says ${from}`); return t.replaceAll(from, to); }, text);

let browser, page, stops = [], failed = false; const errors = [];
before(async () => {
  if (skip) return;
  await install(PORT);
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const context = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...process.env.SHOTS && { viewport: { width: 560, height: 900 }, deviceScaleFactor: 2 } }); page = await context.newPage(); page.setDefaultTimeout(30_000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept());
  const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
});
after(async () => { for (const s of stops) await s(); await browser?.close(); stopAll(); rmSync(dir, { recursive: true, force: true }); });
/** Each goes on from the one before: when one fails, the rest would only wait in vain. */
const step = (name, run) => test(name, { skip }, async (t) => { if (failed) return t.skip('an earlier one failed'); try { await run(); } catch (e) { failed = true; if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true }).catch(() => {}); throw e; } });

const tab = async (name) => { const link = page.getByRole('navigation').getByRole('link', { name, exact: true }); await link.click(); await link.and(page.locator('.here')).waitFor(); };
const box = (title) => page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const fill = (where, label, value) => where.getByLabel(label, { exact: true }).fill(value);
const choose = (where, label, option) => where.getByRole('combobox', { name: label, exact: true }).selectOption(option);
const group = async (where, label, tag) => { await choose(where, label, 'group'); await where.locator('.whom').filter({ hasText: label }).getByRole('button', { name: tag, exact: true }).click(); };
const fold = async (title) => { const d = page.locator('details').filter({ has: page.locator('summary').getByText(title, { exact: true }) }).first(); if (!(await d.evaluate((e) => e.open))) await d.locator('summary').first().click(); return d; };
/** A picture of one part of the screen, for the guide. */
const pic = async (name, what) => { if (!process.env.SHOTS) return; await what.scrollIntoViewIfNeeded(); await page.waitForTimeout(5000); assert.doesNotMatch(await what.innerText(), /(ws|http)s?:\/\//); await what.screenshot({ path: join(process.env.SHOTS, `try-${name}.png`) }); };
/** Adds a device; returns the upper address, the one that is copied. */
async function added(name, tags) {
  await tab('端末'); const form = box('端末を足す');
  await fill(form, '名前', name); await fill(form, 'まとまり（タグ。カンマで区切る）', tags); await press(form, '端末を足す');
  await box('端末').getByRole('link', { name, exact: true }).waitFor();
  const address = (await page.locator('.once pre').first().innerText()).trim(); assert.match(address, /^ws:\/\//); return address;
}
/** The dot before the name in the list says that it is connected. */
const green = (name) => page.locator('main tr').filter({ has: page.getByRole('link', { name, exact: true }) }).locator('.dot.talking').first().waitFor();
const device = async (name) => { await tab('端末'); await box('端末').getByRole('link', { name, exact: true }).click(); await page.locator('main h1').filter({ hasText: name }).waitFor(); };
/** What the tutorials call 「端末の代わりに送る」. */
async function instead(name, json) { await device(name); const d = await fold('端末の代わりに送る'); await d.locator('textarea').fill(json); await press(d, '送る'); await page.waitForTimeout(800); }
async function shape(name) { await tab('Workflow'); const make = box('よくある形から作る'); await choose(make, '形', { label: name }); return make; }
const make = async (form) => { await press(form, '作る'); await page.getByRole('heading', { name: '経過' }).waitFor(); };
const notice = async (text, seconds = 60) => { await tab('見わたす'); await box('知らせ').getByText(text).first().waitFor({ timeout: seconds * 1000 }); };
/** The stand-in device, in a terminal of its own. */
function standIn(address) {
  const child = spawn(process.execPath, [join(root, 'tools/device.mjs'), address], { stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
  const stop = () => new Promise((r) => { if (child.exitCode !== null || child.signalCode) return r(); child.on('exit', r); child.kill('SIGINT'); }); stops.push(stop);
  return { type: (line) => child.stdin.write(`${line}\n`), says: async (text, seconds = 30, times = 1) => assert.ok(await until(() => out.split(text).length > times, seconds), `it never said ${text}: ${out.slice(-400)}`), stop };
}

test('every name of the screen that the tutorials put in 「」 is one the screen has', () => {
  const words = readFileSync(join(root, 'core/src/screen/words.js'), 'utf8');
  // 合わせる: carries the name of the zone; Main and the like are not names of the screen.
  for (const p of ['try', 'make-room', 'make-button', 'make-screen']) for (const [, name] of read(`${p}.ja.md`).matchAll(/\*\*「([^」]+)」\*\*/g)) assert.ok(words.includes(name.replace('（JSON）', '')), `${p}: 「${name}」`);
});

let thermo, meter;
step('try 1 to 3: the passkey, a device, its pace, its values', async () => {
  await page.goto(`${base}#setup=${CODE}`); await press(page, '最初のパスキーを作る'); await page.getByRole('heading', { name: 'はじめに' }).waitFor(); await pic('start', box('はじめに'));
  thermo = await added('温度計', '部屋'); meter = standIn(thermo);
  await green('温度計'); if (process.env.SHOTS) { await tab('見わたす'); await tab('端末'); await green('温度計'); } await pic('devices', box('端末'));
  await device('温度計'); const want = box('こうなっていてほしい'); await fill(want, '話す間隔（秒）', '10');
  await want.locator('.row').filter({ has: page.getByLabel('話す間隔（秒）', { exact: true }) }).getByRole('button', { name: '決める', exact: true }).click();
  await tab('値'); await page.getByRole('link', { name: '温度計', exact: true }).click(); await page.locator('svg.graph').first().waitFor();
  const now = () => page.locator('.figureNow b').innerText(), other = async (seconds) => { const was = await now(); return until(async () => await now() !== was, seconds); };
  assert.ok(await other(60) && await other(20), 'a new value comes every ten seconds, not every sixty');
  const view = await page.context().newPage(); await view.goto(page.url().split('#')[0] + 'view/');
  for (const name of ['今日', '昨日', '7日']) await view.getByText(name, { exact: true }).first().waitFor(); await view.close();
});
step('try 4: set from the screen, also while the device is away', async () => {
  const set = async (value) => { await tab('動かす'); await choose(page, '相手', 'device'); await choose(page, '端末', { label: '温度計' }); const want = box('こうなっていてほしい'); await fill(want, '何を', 'led'); await fill(want, '値', value); await press(want, '決める'); };
  await set('on'); await meter.says('should be {'); await meter.says('"led":"on"'); await page.getByText('そろった端末: 1 / 1').waitFor(); await pic('set', page.locator('section').filter({ hasText: 'そろった端末' }).first());
  await meter.stop(); await set('off'); await page.getByText('そろった端末: 0 / 1').waitFor();
  meter = standIn(thermo); await meter.says('"led":"off"'); await page.getByText('そろった端末: 1 / 1').waitFor();
});
step('try 5: hot, so it tells', async () => {
  const form = await shape('値が境めを越えたら、知らせる'); await fill(form, '値の名前', 'temp'); await fill(form, '境め', '30'); await pic('hot', form); await make(form);
  await instead('温度計', blocks('try.ja.md', 'json')[0]); await notice('温度計: 35'); await pic('told', box('知らせ'));
  await tab('Workflow'); await page.getByRole('link', { name: '値が境めを越えたら、知らせる' }).click(); await box('経過').locator('details').first().waitFor(); if (process.env.SHOTS) await box('経過').locator('details').first().evaluate((e) => { e.open = true; }); await pic('trace', box('経過'));
  if (process.env.SLOW) await notice('治まりました', 480);
});
step('try 6: a button here, a light there', async () => {
  const light = standIn(await added('照明', '照明'));
  await green('照明');
  const form = await shape('何か起きたら、ほかの端末を変える'); await fill(form, 'できごとの名前', 'press'); await group(form, '変える相手', '照明'); await fill(form, '何を', 'led'); await fill(form, 'どうする', 'on'); await pic('press', form); await make(form);
  meter.type('p'); await light.says('"led":"on"');
});
step('try 7 and 8: gone silent, back again, and everything taken out', async () => {
  await device('温度計'); const d = await fold('設定'); await fill(d, '黙ったとみなすまで（秒。空なら、間隔から決まる）', '30'); await press(d, '保存'); await page.waitForTimeout(800);
  await make(await shape('端末が答えなくなったら、知らせる'));
  await meter.stop(); await notice('温度計 が答えません', 120); await box('答えない端末').getByText('温度計').first().waitFor(); await pic('silent', box('答えない端末'));
  meter = standIn(thermo); await notice('温度計 が戻りました', 60);
  await tab('全体'); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: '全部を書き出す' }).click()]); assert.ok(file.suggestedFilename());
});

step('make-room: over the line, told in its own words, and the fan goes on', async () => {
  const room = standIn(await added('部屋', '部屋2')); // the tag 部屋 is that of the tutorial before
  let form = await shape('値が境めを越えたら、知らせる'); await group(form, 'どの端末', '部屋2'); await fill(form, '値の名前', 'temp'); await choose(form, '境めを', { label: '上に越えたら' }); await fill(form, '境め', '28'); await fill(form, '何分続いたら', '0'); await fill(form, '知らせの文', '部屋が暑い: {{value}} 度');
  await press(form, 'いつ始まっていたか、試す'); await make(form);
  form = await shape('値が境めを越えているあいだ、動かす'); await group(form, 'どの端末', '部屋2'); await fill(form, '値の名前', 'temp'); await fill(form, '境め', '28'); await group(form, '変える相手', '部屋2'); await fill(form, '何を', 'fan'); await fill(form, 'どうする', 'on'); await fill(form, '終わったら', 'off'); await make(form);
  await instead('部屋', '{"now": {"temp": 31}}'); await room.says('"fan":"on"'); await notice('部屋が暑い: 31 度');
});

step('make-button: the light turns over at every press, and a door left open is told', async () => {
  const light = await added('玄関の明かり', '玄関'), lamp = standIn(light);
  const entry = standIn(await added('入口', '入口'));
  // Set by hand just before, on the screen: the button works all the same.
  await tab('動かす'); await choose(page, '相手', 'device'); await choose(page, '端末', { label: '玄関の明かり' }); const want = box('こうなっていてほしい'); await fill(want, '何を', 'led'); await fill(want, '値', 'off'); await press(want, '決める'); await lamp.says('"led":"off"');
  const turn = await shape('ボタンを押すたびに、切り替える'); await group(turn, 'どの端末', '入口'); await choose(turn, '切り替える端末', { label: '玄関の明かり' }); await fill(turn, '何を', 'led'); await pic('turn', turn); await make(turn);
  entry.type('p'); await lamp.says('"led":"on"'); await page.waitForTimeout(1500);
  entry.type('p'); await lamp.says('"led":"off"', 30, 2);
  const form = await shape('そのままの時間が長すぎたら、知らせる'); await group(form, 'どの端末', '入口'); await fill(form, '状態の項目', 'door'); await fill(form, 'どうなったら', 'open'); await fill(form, '何分続いたら', '1'); await fill(form, '知らせの文', '{{device}} の扉が、開いたまま'); await make(form);
  entry.type('o'); await notice('入口 の扉が、開いたまま', 150); entry.type('o'); await notice('入口 は、治まりました', 90);
});

step('make-screen: the page as written shows the numbers, the largest first, and changes with them', async () => {
  await added('1号店', '受付'); await added('2号店', '受付'); const address = await added('店の画面', '画面');
  await instead('1号店', '{"now": {"guests": 12}}'); await instead('2号店', '{"now": {"guests": 20}}');
  await tab('見せる'); const form = box('値を、端末の画面に出す');
  await fill(form, '名前', '来場'); await fill(form, '値の名前', 'guests'); await choose(form, '並べ方', { label: '大きい順' }); await group(form, 'どの端末', '受付'); await group(form, '出す相手', '画面'); await pic('board', form); await press(form, '出す');
  // The page that comes with it: the last address, opened in any browser, without signing in.
  const wall = await (await browser.newContext({ locale: 'ja-JP' })).newPage(); wall.on('pageerror', (e) => errors.push(e.message)); wall.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const large = async (want) => { const now = () => wall.locator('table tr').evaluateAll((l) => l.map((r) => [...r.cells].map((c) => c.textContent).join(' '))); assert.ok(await until(async () => JSON.stringify(await now()) === JSON.stringify(want), 30), JSON.stringify(await now())); };
  const door = address.replace('ws', 'http'), last = door.at(-1) === 'A' ? 'B' : 'A';
  for (const path of ['screen', 'screen.js', 'screen.css']) assert.deepEqual([(await fetch(`${door}/${path}`)).status, (await fetch(`${door.slice(0, -2)}${last}${last}/${path}`)).status], [200, 404], `${path}: only behind a key that was made here`);
  await wall.goto(`${address.replace('ws', 'http')}/screen`); await wall.getByRole('heading', { name: '来場' }).waitFor(); await large(['2号店 20', '1号店 12']);
  await instead('1号店', '{"now": {"guests": 21}}'); await large(['1号店 21', '2号店 20']); if (process.env.SHOT) await wall.screenshot({ path: process.env.SHOT }); await wall.close();
  await instead('1号店', '{"now": {"guests": 12}}');
  copyFileSync(join(root, 'clients/js/device.js'), join(dir, 'device.js'));
  writeFileSync(join(dir, 'screen.html'), put(blocks('make-screen.ja.md', 'html')[0], [['wss://<自分のアドレス>/<店の画面の鍵>', address]]));
  const host = createServer((q, r) => { try { const body = readFileSync(join(dir, q.url.slice(1))); r.setHeader('Content-Type', q.url.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(body); } catch { r.writeHead(404).end(); } });
  await new Promise((r) => host.listen(0, '127.0.0.1', r)); stops.push(() => { host.closeAllConnections(); host.close(); });
  const shown = await browser.newPage(); shown.on('pageerror', (e) => errors.push(e.message)); await shown.goto(`http://localhost:${host.address().port}/screen.html`);
  const rows = () => shown.locator('#rows tr').evaluateAll((l) => l.map((r) => [...r.cells].map((c) => c.textContent).join(' '))), are = async (want) => assert.ok(await until(async () => JSON.stringify(await rows()) === JSON.stringify(want), 30), JSON.stringify(await rows()));
  await are(['2号店 20', '1号店 12']); await instead('1号店', '{"now": {"guests": 25}}'); await are(['1号店 25', '2号店 20']);
  // The clock that takes the count back to nothing: the shape, with the blanks of the page.
  const daily = await shape('決まった時刻に、指示を送る'); await fill(daily, '時刻', '05:00'); await group(daily, '変える相手', '受付'); await fill(daily, '指示の名前', 'reset'); await make(daily);
  assert.deepEqual(errors, []);
});
