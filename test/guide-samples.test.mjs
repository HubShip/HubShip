// The sample programs of the guide, as they stand on the page: the page with a switch and a temperature
// (docs/guide/app.md, app.ja.md) is opened in a browser, as a file; the pretend device and its test (docs/guide/test.md,
// test.ja.md) are run with Python. Only the address, the keys and the ids are put in. So the page cannot show what does not run.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { Device } from '../clients/js/device.js';
import { install, stopAll, until } from './local.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = mkdtempSync(join(tmpdir(), 'guide-samples-'));
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const PYTHON = ['/usr/bin/python3', '/usr/local/bin/python3', '/opt/homebrew/bin/python3'].find(existsSync);
/** The blocks of one kind on a page of the guide, in the order they stand there. */
const blocks = (page, kind) => [...readFileSync(join(root, 'docs/guide', page), 'utf8').matchAll(new RegExp('```' + kind + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
const CURL = ['/usr/bin/curl', '/bin/curl', '/opt/homebrew/bin/curl'].find(existsSync);
const put = (text, pairs) => pairs.reduce((t, [from, to]) => { assert.ok(t.includes(from), `the page no longer says ${from}`); return t.replaceAll(from, to); }, text);

let a, room, stops = [];
before(async () => { a = await install(8921); await a.owner(); room = `namespaces/${(await a.call('namespaces', { name: 'Room' })).data.id}`; });
after(async () => { for (const s of stops) await s(); stopAll(); rmSync(dir, { recursive: true, force: true }); });

/** The two languages of the guide: the end of the file names, and what the pages say in each. */
const PAGES = [
  { md: '.md', address: '<Worker hostname>', app: '<API key>', device: '<Device URL path>', trial: '<Device URL path of the device for trials>', id: '<ID of the device>', seconds: '<seconds>', number: '<number>', fan: 'fan', on: 'It is running', off: 'It has stopped' },
  { md: '.ja.md', address: '<Worker のホスト名>', app: '<API キー>', device: '<デバイス用の URL のパス>', trial: '<試し用のデバイスの、デバイス用の URL のパス>', id: '<デバイスの ID>', seconds: '<秒>', number: '<番号>', fan: '換気扇', on: '回っている', off: '止まっている' },
];
for (const g of PAGES) {
test('the page with a switch and a temperature: opened as a file, it shows and it switches (app' + g.md + ')', { skip: !CHROME && 'no browser here' }, async () => {
  const fan = (await a.call(`${room}/devices`, { name: '換気扇', tags: ['換気扇'] })).data, meter = (await a.call(`${room}/devices`, { name: '温度計' })).data;
  const app = (await a.call(`${room}/apps`, { name: 'page', can: 'use' })).data;
  const d = new Device(`${a.base.replace('http', 'ws')}/${fan.key}`); d.onDesired((want) => d.state({ fan: want.fan ?? 'off' })); d.state({ fan: 'off' }); d.start(); stops.push(() => d.stop?.());
  await fetch(`${a.base}/${meter.key}`, { method: 'POST', body: JSON.stringify({ now: { temp: 24.5 } }) });
  const set = (await a.call(`${room}/devices/${meter.id}`)).data.dataset;
  const file = join(dir, 'page.html');
  writeFileSync(file, put(blocks('app' + g.md, 'html')[0], [[`https://${g.address}/${g.app}`, `${a.base}/${app.key}`], ["FAN = 'd…'", `FAN = '${fan.id}'`], ["SET = 's…'", `SET = '${set}'`]]));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true }); stops.push(() => browser.close());
  const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(file).href);
  const text = (id) => page.textContent(`#${id}`);
  assert.ok(await until(async () => (await text('temp')) === '24.5' && (await text('said')) === g.off, 20), `${await text('temp')} ${await text('said')} ${errors}`);
  await page.click('#on'); assert.ok(await until(async () => (await text('said')) === g.on, 20), `${await text('said')} ${errors}`);
  await page.click('#off'); assert.ok(await until(async () => (await text('said')) === g.off, 20), `${await text('said')} ${errors}`);
  assert.deepEqual(errors, []);
});

test('the pretend device and its test, in Python: both pass as written (test' + g.md + ')', { skip: !PYTHON && 'no Python here' }, async () => {
  const dev = (await a.call(`${room}/devices`, { name: '試し' })).data, app = (await a.call(`${room}/apps`, { name: 'test', can: 'use' })).data;
  const [fake, tests] = blocks('test' + g.md, 'python');
  writeFileSync(join(dir, 'fake_device.py'), put(fake, [[`wss://${g.address}/${g.trial}`, `${a.base.replace('http', 'ws')}/${dev.key}`]]));
  writeFileSync(join(dir, 'test_device.py'), put(tests, [[`https://${g.address}/${g.app}`, `${a.base}/${app.key}`], ['DEVICE = "d…"', `DEVICE = "${dev.id}"`]]));
  const env = { ...process.env, PYTHONPATH: join(root, 'clients/python'), PYTHONDONTWRITEBYTECODE: '1' };
  const device = spawn(PYTHON, ['fake_device.py'], { cwd: dir, env, stdio: ['ignore', 'ignore', 'pipe'] }); let said = ''; device.stderr.on('data', (x) => { said += x; }); stops.push(() => device.kill());
  assert.ok(await until(async () => (await a.call(`${room}/devices/${dev.id}`)).data.state?.fw === 'fake', 30), `the pretend device did not come: ${said.slice(-300)}`);
  // What pytest would do with the file: every function whose name begins with test_, one after another.
  const run = 'import test_device as t\nfor n in sorted(dir(t)):\n    if n.startswith("test_"): getattr(t, n)(); print("passed", n)';
  const out = await new Promise((yes) => execFile(PYTHON, ['-c', run], { cwd: dir, env, timeout: 120000 }, (e, o, err) => yes({ failed: e?.message.slice(-400), o, err })));
  assert.equal(out.failed, undefined, out.err); assert.deepEqual(out.o.trim().split('\n'), ['passed test_blink_answers', 'passed test_led_follows']);
});
test('the curl lines of the guide (board, app): each is run as it stands there, and answers (' + g.md + ')', { skip: !CURL && 'no curl here' }, async () => {
  const place = `namespaces/${(await a.call('namespaces', { name: 'Curl' })).data.id}`, fan = (await a.call(`${place}/devices`, { name: '換気扇A', tags: [g.fan] })).data, meter = (await a.call(`${place}/devices`, { name: '温度計' })).data, app = (await a.call(`${place}/apps`, { name: 'curl', can: 'use' })).data;
  /** The lines of a page that begin with curl, without what is said after them. */
  const lines = (page) => blocks(page, 'sh').flatMap((b) => b.split('\n')).filter((l) => l.startsWith('curl ')).map((l) => l.replace(/\s+#.*$/, ''));
  const run = (line, A = '') => new Promise((ok) => execFile('/bin/bash', ['-c', line.replace(/^curl /, `${CURL} -s -w '\n%{http_code}' `)], { env: { A, PATH: '/usr/bin:/bin' } }, (e, out) => { const i = out.lastIndexOf('\n'), text = out.slice(0, i); let body = text; try { body = JSON.parse(text); } catch { /* not JSON */ } ok({ status: Number(out.slice(i + 1)), body }); }));
  // The first thing a reader sends, as a device.
  const first = lines('board' + g.md); assert.equal(first.length, 1);
  assert.equal((await run(put(first[0], [[`https://${g.address}/${g.device}`, `${a.base}/${meter.key}`]]))).status, 200);
  const set = (await a.call(`${place}/devices/${meter.id}`)).data.dataset, now = Math.floor(Date.now() / 1000), A = `${a.base}/${app.key}`;
  // Then as a program with a key of its own: the eleven lines, in the order of the page.
  const all = lines('app' + g.md); assert.equal(all.length, 11, 'the page has eleven');
  const fill = (l, more = []) => [[g.id, fan.id], ['datasets/<ID>', `datasets/${set}`], [`from=${g.seconds}`, `from=${now - 3600}`], [`to=${g.seconds}`, `to=${now + 60}`], ['"d…"', `"${fan.id}"`], ...more].reduce((t, [from, to]) => t.replaceAll(from, to), l);
  const got = []; let command;
  for (const l of all) { const r = await run(fill(l, [[g.number, command ?? '?']]), A); assert.equal(r.status, 200, `${l} -> ${r.status} ${JSON.stringify(r.body)}`); got.push(r.body); if (/\/commands" -d/.test(l)) command = r.body.id; }
  const [here, devices, one, sets, points, hours, progress, , after, sent, result] = got;
  assert.ok('zone' in here); assert.deepEqual(devices.devices.map((d) => d.name).sort(), ['換気扇A', '温度計']); assert.equal(one.name, '換気扇A'); assert.ok(sets.datasets.some((d) => d.id === set));
  assert.deepEqual(points.points.map((x) => x[1]), [21.5], 'what the first line sent'); assert.equal(hours.hours.length, 1); assert.equal(progress.of, 1); assert.equal(after.of, 1); assert.ok(sent.id); assert.ok(Array.isArray(result.devices));
});
}
