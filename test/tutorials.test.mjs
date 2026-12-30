// The tutorials of the guide, followed step by step in a real browser, with the stand-in device (tools/device.mjs) for the
// hardware: docs/guide/try.md, make-room.md, make-button.md, make-screen.md (TUTORIAL=ja: their Japanese). The JSON and the page of the
// screen are read out of the tutorials, and every name in "" or 「」 that a reader has to find must be on the screen.
// SHOTS=folder also takes the pictures of the tutorials (docs/guide/img/try-*.png, try-*.ja.png), never one that shows an address.
// Not run here: the sketches (they are compiled by hand), and what waits for five minutes (SLOW=1 waits for it).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { VIEW, WORDS } from '../core/src/screen/words.js';
import { CODE, DOOR, install, stopAll, until } from './local.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = mkdtempSync(join(tmpdir(), 'tutorials-'));
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const skip = CHROME ? false : 'no Chrome on this machine', PORT = 8931, base = `http://localhost:${PORT}/${DOOR}/`;
const read = (page) => readFileSync(join(root, 'docs/guide', page), 'utf8');
const blocks = (page, kind) => [...read(page).matchAll(new RegExp('```' + kind + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
const put = (text, pairs) => pairs.reduce((t, [from, to]) => { assert.ok(t.includes(from), `the page no longer says ${from}`); return t.replaceAll(from, to); }, text);

/** The walk is in English; TUTORIAL=ja walks through the Japanese ones. */
const ja = process.env.TUTORIAL === 'ja', lang = ja ? 'ja' : 'en', md = ja ? '.ja.md' : '.md', locale = ja ? 'ja-JP' : 'en-GB';
/** A name of the screen, given in Japanese: the same name in the language of the walk. When two names are alike in Japanese, the key says which. */
const t = (name, key) => {
  const keys = key ? [key] : Object.keys(WORDS.ja).filter((k) => WORDS.ja[k] === name), said = [...new Set(keys.map((k) => WORDS[lang][k]))];
  assert.equal(said.length, 1, `which name of the screen is ${name}?`); if (key) assert.equal(WORDS.ja[key], name); return said[0];
};
/** What the reader writes, as the two tutorials have it. */
const w = (inJapanese, english) => ja ? inJapanese : english;

let browser, page, stops = [], failed = false; const errors = [];
before(async () => {
  if (skip) return;
  await install(PORT);
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const context = await browser.newContext({ locale, timezoneId: 'Asia/Tokyo', ...process.env.SHOTS && { viewport: { width: 560, height: 900 }, deviceScaleFactor: 2 } }); page = await context.newPage(); page.setDefaultTimeout(30_000);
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
const pic = async (name, what) => { if (!process.env.SHOTS) return; await what.scrollIntoViewIfNeeded(); await page.waitForTimeout(1000); await page.waitForFunction(() => !document.querySelector('#said')?.innerText.trim()); assert.doesNotMatch(await what.innerText(), /(ws|http)s?:\/\//); await what.screenshot({ path: join(process.env.SHOTS, `try-${name}${ja ? '.ja' : ''}.png`) }); };
/** Adds a device; returns the upper address, the one that is copied. */
async function added(name, tags) {
  await tab(t('端末', 'tabDevices')); const form = box(t('端末を足す'));
  await fill(form, t('名前'), name); await fill(form, t('まとまり（タグ。カンマで区切る）'), tags); await press(form, t('端末を足す'));
  await box(t('端末', 'tabDevices')).getByRole('link', { name, exact: true }).waitFor();
  await page.locator('#said').getByText(WORDS[lang].done).waitFor(); // the page is new now: what is typed from here on stays
  const address = (await page.locator('.once pre').first().innerText()).trim(); assert.match(address, /^ws:\/\//); return address;
}
/** The dot before the name in the list says that it is connected. */
const green = (name) => page.locator('main tr').filter({ has: page.getByRole('link', { name, exact: true }) }).locator('.dot.talking').first().waitFor();
const device = async (name) => { await tab(t('端末', 'tabDevices')); await box(t('端末', 'tabDevices')).getByRole('link', { name, exact: true }).click(); await page.locator('main h1').filter({ hasText: name }).waitFor(); };
/** What the tutorials call 「端末の代わりに送る」. */
async function instead(name, json) { await device(name); const d = await fold(t('端末の代わりに送る')); await d.locator('textarea').fill(json); await press(d, t('送る')); await page.waitForTimeout(800); }
async function shape(name) { await tab(t('Workflow', 'tabFlows')); const make = box(t('よくある形から作る')); await choose(make, t('形'), { label: name }); return make; }
const make = async (form) => { await press(form, t('作る')); await page.getByRole('heading', { name: t('経過') }).waitFor(); };
const notice = async (text, seconds = 60) => { await tab(t('見わたす')); await box(t('知らせ')).getByText(text).first().waitFor({ timeout: seconds * 1000 }); };
/** The stand-in device, in a terminal of its own. */
function standIn(address) {
  const child = spawn(process.execPath, [join(root, 'tools/device.mjs'), address], { stdio: ['pipe', 'pipe', 'pipe'] }); let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
  const stop = () => new Promise((r) => { if (child.exitCode !== null || child.signalCode) return r(); child.on('exit', r); child.kill('SIGINT'); }); stops.push(stop);
  return { type: (line) => child.stdin.write(`${line}\n`), says: async (text, seconds = 30, times = 1) => assert.ok(await until(() => out.split(text).length > times, seconds), `it never said ${text}: ${out.slice(-400)}`), stop };
}

test('every name of the screen that the tutorials put in 「」 or "" is one the screen has', () => {
  const words = readFileSync(join(root, 'core/src/screen/words.js'), 'utf8');
  for (const p of ['try', 'make-room', 'make-button', 'make-screen']) for (const [, name] of read(`${p}.ja.md`).matchAll(/\*\*「([^」]+)」\*\*/g)) assert.ok(words.includes(name.replace('（JSON）', '')), `${p}: 「${name}」`);
  const english = [...Object.values(WORDS.en), ...Object.values(VIEW.en)].join('\n');
  for (const p of readdirSync(join(root, 'docs/guide')).filter((f) => /^[\w-]+\.md$/.test(f)).map((f) => f.slice(0, -3))) for (const [, name] of read(`${p}.md`).matchAll(/\*\*"([^"]+)"\*\*/g)) if (name !== 'like this') assert.ok(english.includes(name.replace(' (JSON)', '')), `${p}: "${name}"`);
});

let thermo, meter;
step('try 1 to 3: the passkey, a device, its pace, its values', async () => {
  await page.goto(`${base}#setup=${CODE}`); await press(page, t('最初のパスキーを作る')); await page.getByRole('heading', { name: t('はじめに') }).waitFor(); await pic('start', box(t('はじめに')));
  thermo = await added(w('温度計', 'thermometer'), w('部屋', 'room')); meter = standIn(thermo);
  await green(w('温度計', 'thermometer')); if (process.env.SHOTS) { await tab(t('見わたす')); await tab(t('端末', 'tabDevices')); await green(w('温度計', 'thermometer')); } await pic('devices', box(t('端末', 'tabDevices')));
  await device(w('温度計', 'thermometer')); const want = box(t('こうなっていてほしい', 'want')); await fill(want, t('話す間隔（秒）'), '10');
  await want.locator('.row').filter({ has: page.getByLabel(t('話す間隔（秒）'), { exact: true }) }).getByRole('button', { name: t('決める'), exact: true }).click();
  await tab(t('値', 'tabValues')); await page.getByRole('link', { name: w('温度計', 'thermometer'), exact: true }).click(); await page.locator('svg.graph').first().waitFor();
  const now = () => page.locator('.figureNow b').innerText(), other = async (seconds) => { const was = await now(); return until(async () => await now() !== was, seconds); };
  assert.ok(await other(60) && await other(20), 'a new value comes every ten seconds, not every sixty');
  const view = await page.context().newPage(); await view.goto(page.url().split('#')[0] + 'view/');
  for (const name of [VIEW[lang].today, VIEW[lang].yesterday, VIEW[lang].days7]) await view.getByText(name, { exact: true }).first().waitFor(); await view.close();
});
step('try 4: set from the screen, also while the device is away', async () => {
  const set = async (value) => { await tab(t('動かす')); await choose(page, t('相手'), 'device'); await choose(page, t('端末', 'device'), { label: w('温度計', 'thermometer') }); const want = box(t('こうなっていてほしい', 'lasting')); await fill(want, t('何を', 'key'), 'led'); await fill(want, t('値', 'value'), value); await press(want, t('決める')); };
  await set('on'); await meter.says('should be {'); await meter.says('"led":"on"'); await page.getByText(`${t('そろった端末')}: 1 ${WORDS[lang].of} 1`).waitFor(); await pic('set', page.locator('section').filter({ hasText: `${t('そろった端末')}` }).first());
  await meter.stop(); await set('off'); await page.getByText(`${t('そろった端末')}: 0 ${WORDS[lang].of} 1`).waitFor();
  meter = standIn(thermo); await meter.says('"led":"off"'); await page.getByText(`${t('そろった端末')}: 1 ${WORDS[lang].of} 1`).waitFor();
});
step('try 5: hot, so it tells', async () => {
  const form = await shape(t('値が境めを越えたら、知らせる')); await fill(form, t('値の名前'), 'temp'); await fill(form, t('境め'), '30'); await pic('hot', form); await make(form);
  await instead(w('温度計', 'thermometer'), blocks(`try${md}`, 'json')[0]); await notice(w('温度計: 35', 'thermometer: 35')); await pic('told', box(t('知らせ')));
  await tab(t('Workflow', 'tabFlows')); await page.getByRole('link', { name: t('値が境めを越えたら、知らせる') }).click(); await box(t('経過')).locator('details').first().waitFor(); if (process.env.SHOTS) await box(t('経過')).locator('details').first().evaluate((e) => { e.open = true; }); await pic('trace', box(t('経過')));
  if (process.env.SLOW) await notice(w('治まりました', 'is fine again'), 480);
});
step('try 6: a button here, a light there', async () => {
  const light = standIn(await added(w('照明', 'light'), w('照明', 'light')));
  await green(w('照明', 'light'));
  const form = await shape(t('何か起きたら、ほかの端末を変える')); await fill(form, t('できごとの名前'), 'press'); await group(form, t('変える相手'), w('照明', 'light')); await fill(form, t('何を', 'bKey'), 'led'); await fill(form, t('どうする'), 'on'); await pic('press', form); await make(form);
  meter.type('p'); await light.says('"led":"on"');
});
step('try 7 and 8: gone silent, back again, and everything taken out', async () => {
  await device(w('温度計', 'thermometer')); const d = await fold(t('設定')); await fill(d, t('黙ったとみなすまで（秒。空なら、間隔から決まる）'), '30'); await press(d, t('保存')); await page.waitForTimeout(800);
  await make(await shape(t('端末が答えなくなったら、知らせる')));
  await meter.stop(); await notice(w('温度計 が答えません', 'thermometer does not answer'), 120); await box(t('答えない端末')).getByText(w('温度計', 'thermometer')).first().waitFor(); await pic('silent', box(t('答えない端末')));
  meter = standIn(thermo); await notice(w('温度計 が戻りました', 'thermometer is back'), 60);
  await tab(t('全体')); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: t('全部を書き出す') }).click()]); assert.ok(file.suggestedFilename());
});

step('make-room: its values on a phone, over the line, told in its own words, and the fan goes on', async () => {
  const room = standIn(await added(w('部屋', 'room'), w('部屋2', 'room2'))); // the tag 部屋 is that of the tutorial before
  // Chapter 5: complete without any rule. The screen for values on a phone: today, both lines, and the table.
  await instead(w('部屋', 'room'), '{"now": {"temp": 24}}'); const small = await page.context().newPage(); await small.setViewportSize({ width: 390, height: 780 }); await small.goto(`${base}view/`);
  await small.getByText(VIEW[lang].today, { exact: true }).click(); for (const name of [w('温度計', 'thermometer'), w('部屋', 'room')]) { const chip = small.getByRole('button', { name: `${name} · temp`, exact: true }); await chip.waitFor(); if (await chip.getAttribute('aria-pressed') !== 'true') await chip.click(); }
  await small.locator('svg.graph').first().waitFor(); assert.equal(await small.locator('svg.graph').count(), 1, 'both devices in one graph'); assert.equal(await small.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await small.close();
  await tab(t('値', 'tabValues')); await page.getByRole('link', { name: w('部屋', 'room'), exact: true }).click(); const [table] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: t('表で書き出す（CSV）') }).first().click()]); assert.match(readFileSync(await table.path(), 'utf8'), /24/);
  let form = await shape(t('値が境めを越えたら、知らせる')); await group(form, t('どの端末'), w('部屋2', 'room2')); await fill(form, t('値の名前'), 'temp'); await choose(form, t('境めを'), { label: t('上に越えたら') }); await fill(form, t('境め'), '28'); await fill(form, t('何分続いたら'), '0'); await fill(form, t('知らせの文'), w('部屋が暑い: {{value}} 度', 'The room is hot: {{value}}°C'));
  await press(form, t('いつ始まっていたか、試す')); await make(form);
  form = await shape(t('値が境めを越えているあいだ、動かす')); await group(form, t('どの端末'), w('部屋2', 'room2')); await fill(form, t('値の名前'), 'temp'); await fill(form, t('境め'), '28'); await group(form, t('変える相手'), w('部屋2', 'room2')); await fill(form, t('何を', 'bKey'), 'fan'); await fill(form, t('どうする'), 'on'); await fill(form, t('終わったら'), 'off'); await make(form);
  await instead(w('部屋', 'room'), '{"now": {"temp": 31}}'); await room.says('"fan":"on"'); await notice(w('部屋が暑い: 31 度', 'The room is hot: 31°C'));
});

step('make-button: the light turns over at every press, and a door left open is told', async () => {
  const light = await added(w('玄関の明かり', 'porch light'), w('玄関', 'porch')), lamp = standIn(light);
  const entry = standIn(await added(w('入口', 'entrance'), w('入口', 'entrance')));
  // Set by hand just before, on the screen: the button works all the same.
  await tab(t('動かす')); await choose(page, t('相手'), 'device'); await choose(page, t('端末', 'device'), { label: w('玄関の明かり', 'porch light') }); const want = box(t('こうなっていてほしい', 'lasting')); await fill(want, t('何を', 'key'), 'led'); await fill(want, t('値', 'value'), 'off'); await press(want, t('決める')); await lamp.says('"led":"off"');
  const turn = await shape(t('ボタンを押すたびに、切り替える')); await group(turn, t('どの端末'), w('入口', 'entrance')); await choose(turn, t('切り替える端末'), { label: w('玄関の明かり', 'porch light') }); await fill(turn, t('何を', 'bKey'), 'led'); await pic('turn', turn); await make(turn);
  entry.type('p'); await lamp.says('"led":"on"'); await page.waitForTimeout(1500);
  entry.type('p'); await lamp.says('"led":"off"', 30, 2);
  const form = await shape(t('そのままの時間が長すぎたら、知らせる')); await group(form, t('どの端末'), w('入口', 'entrance')); await fill(form, t('状態の項目'), 'door'); await fill(form, t('どうなったら'), 'open'); await fill(form, t('何分続いたら'), '1'); await fill(form, t('知らせの文'), w('{{device}} の扉が、開いたまま', 'The door at {{device}} is still open')); await make(form);
  entry.type('o'); await notice(w('入口 の扉が、開いたまま', 'The door at entrance is still open'), 150); entry.type('o'); await notice(w('入口 は、治まりました', 'entrance is no longer so'), 90);
});

step('make-screen: the page as written shows the numbers, the largest first, and changes with them', async () => {
  await added(w('1号店', 'shop 1'), w('受付', 'desk')); await added(w('2号店', 'shop 2'), w('受付', 'desk')); const address = await added(w('店の画面', 'shop screen'), w('画面', 'screen'));
  await instead(w('1号店', 'shop 1'), '{"now": {"guests": 12}}'); await instead(w('2号店', 'shop 2'), '{"now": {"guests": 20}}');
  await tab(t('見せる')); const form = box(t('値を、端末の画面に出す'));
  await fill(form, t('名前'), w('来場', 'Visitors')); await fill(form, t('値の名前'), 'guests'); await choose(form, t('並べ方'), { label: t('大きい順') }); await group(form, t('どの端末'), w('受付', 'desk')); await group(form, t('出す相手'), w('画面', 'screen')); await pic('board', form); await press(form, t('出す'));
  // The page that comes with it: the last address, opened in any browser, without signing in.
  const wall = await (await browser.newContext({ locale })).newPage(); wall.on('pageerror', (e) => errors.push(e.message)); wall.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const large = async (want) => { const now = () => wall.locator('table tr').evaluateAll((l) => l.map((r) => [...r.cells].map((c) => c.textContent).join(' '))); assert.ok(await until(async () => JSON.stringify(await now()) === JSON.stringify(want), 30), JSON.stringify(await now())); };
  const door = address.replace('ws', 'http'), last = door.at(-1) === 'A' ? 'B' : 'A';
  for (const path of ['screen', 'screen.js', 'screen.css']) assert.deepEqual([(await fetch(`${door}/${path}`)).status, (await fetch(`${door.slice(0, -2)}${last}${last}/${path}`)).status], [200, 404], `${path}: only behind a key that was made here`);
  await wall.goto(`${address.replace('ws', 'http')}/screen`); await wall.getByRole('heading', { name: w('来場', 'Visitors') }).waitFor(); await large([w('2号店 20', 'shop 2 20'), w('1号店 12', 'shop 1 12')]);
  await instead(w('1号店', 'shop 1'), '{"now": {"guests": 21}}'); await large([w('1号店 21', 'shop 1 21'), w('2号店 20', 'shop 2 20')]); if (process.env.SHOT) await wall.screenshot({ path: process.env.SHOT }); await wall.close();
  await instead(w('1号店', 'shop 1'), '{"now": {"guests": 12}}');
  copyFileSync(join(root, 'clients/js/device.js'), join(dir, 'device.js'));
  writeFileSync(join(dir, 'screen.html'), put(blocks(`make-screen${md}`, 'html')[0], [[w('wss://<自分のアドレス>/<店の画面の鍵>', 'wss://<your address>/<key of the shop screen>'), address]]));
  const host = createServer((q, r) => { try { const body = readFileSync(join(dir, q.url.slice(1))); r.setHeader('Content-Type', q.url.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(body); } catch { r.writeHead(404).end(); } });
  await new Promise((r) => host.listen(0, '127.0.0.1', r)); stops.push(() => { host.closeAllConnections(); host.close(); });
  const shown = await browser.newPage(); shown.on('pageerror', (e) => errors.push(e.message)); await shown.goto(`http://localhost:${host.address().port}/screen.html`);
  const rows = () => shown.locator('#rows tr').evaluateAll((l) => l.map((r) => [...r.cells].map((c) => c.textContent).join(' '))), are = async (want) => assert.ok(await until(async () => JSON.stringify(await rows()) === JSON.stringify(want), 30), JSON.stringify(await rows()));
  await are([w('2号店 20', 'shop 2 20'), w('1号店 12', 'shop 1 12')]); await instead(w('1号店', 'shop 1'), '{"now": {"guests": 25}}'); await are([w('1号店 25', 'shop 1 25'), w('2号店 20', 'shop 2 20')]);
  // The clock that takes the count back to nothing: the shape, with the blanks of the page.
  const daily = await shape(t('決まった時刻に、指示を送る')); await fill(daily, t('時刻'), '05:00'); await group(daily, t('変える相手'), w('受付', 'desk')); await fill(daily, t('指示の名前'), 'reset'); await make(daily);
  assert.deepEqual(errors, []);
});
