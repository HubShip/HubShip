// The sample programs of the guide, as they stand on the page: the page with a switch and a temperature
// (docs/guide/app.ja.md) is opened in a browser, as a file; the pretend device and its test (docs/guide/test.ja.md) are
// run with Python. Only the address, the keys and the ids are put in. So the page cannot show what does not run.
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
const put = (text, pairs) => pairs.reduce((t, [from, to]) => { assert.ok(t.includes(from), `the page no longer says ${from}`); return t.replaceAll(from, to); }, text);

let a, room, stops = [];
before(async () => { a = await install(8921); await a.owner(); room = `namespaces/${(await a.call('namespaces', { name: 'Room' })).data.id}`; });
after(async () => { for (const s of stops) await s(); stopAll(); rmSync(dir, { recursive: true, force: true }); });

test('the page with a switch and a temperature: opened as a file, it shows and it switches', { skip: !CHROME && 'no browser here' }, async () => {
  const fan = (await a.call(`${room}/devices`, { name: '換気扇', tags: ['換気扇'] })).data, meter = (await a.call(`${room}/devices`, { name: '温度計' })).data;
  const app = (await a.call(`${room}/apps`, { name: 'page', can: 'use' })).data;
  const d = new Device(`${a.base.replace('http', 'ws')}/${fan.key}`); d.onDesired((want) => d.state({ fan: want.fan ?? 'off' })); d.state({ fan: 'off' }); d.start(); stops.push(() => d.stop?.());
  await fetch(`${a.base}/${meter.key}`, { method: 'POST', body: JSON.stringify({ now: { temp: 24.5 } }) });
  const set = (await a.call(`${room}/devices/${meter.id}`)).data.dataset;
  const file = join(dir, 'page.html');
  writeFileSync(file, put(blocks('app.ja.md', 'html')[0], [['https://<アドレス>/<アプリの鍵>', `${a.base}/${app.key}`], ["FAN = 'd…'", `FAN = '${fan.id}'`], ["SET = 's…'", `SET = '${set}'`]]));
  const browser = await chromium.launch({ executablePath: CHROME, headless: true }); stops.push(() => browser.close());
  const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(file).href);
  const text = (id) => page.textContent(`#${id}`);
  assert.ok(await until(async () => (await text('temp')) === '24.5' && (await text('said')) === '止まっている', 20), `${await text('temp')} ${await text('said')} ${errors}`);
  await page.click('#on'); assert.ok(await until(async () => (await text('said')) === '回っている', 20), `${await text('said')} ${errors}`);
  await page.click('#off'); assert.ok(await until(async () => (await text('said')) === '止まっている', 20), `${await text('said')} ${errors}`);
  assert.deepEqual(errors, []);
});

test('the pretend device and its test, in Python: both pass as written', { skip: !PYTHON && 'no Python here' }, async () => {
  const dev = (await a.call(`${room}/devices`, { name: '試し' })).data, app = (await a.call(`${room}/apps`, { name: 'test', can: 'use' })).data;
  const [fake, tests] = blocks('test.ja.md', 'python');
  writeFileSync(join(dir, 'fake_device.py'), put(fake, [['wss://<アドレス>/<試し用の端末の鍵>', `${a.base.replace('http', 'ws')}/${dev.key}`]]));
  writeFileSync(join(dir, 'test_device.py'), put(tests, [['https://<アドレス>/<アプリの鍵>', `${a.base}/${app.key}`], ['DEVICE = "d…"', `DEVICE = "${dev.id}"`]]));
  const env = { ...process.env, PYTHONPATH: join(root, 'clients/python'), PYTHONDONTWRITEBYTECODE: '1' };
  const device = spawn(PYTHON, ['fake_device.py'], { cwd: dir, env, stdio: ['ignore', 'ignore', 'pipe'] }); let said = ''; device.stderr.on('data', (x) => { said += x; }); stops.push(() => device.kill());
  assert.ok(await until(async () => (await a.call(`${room}/devices/${dev.id}`)).data.state?.fw === 'fake', 30), `the pretend device did not come: ${said.slice(-300)}`);
  // What pytest would do with the file: every function whose name begins with test_, one after another.
  const run = 'import test_device as t\nfor n in sorted(dir(t)):\n    if n.startswith("test_"): getattr(t, n)(); print("passed", n)';
  const out = await new Promise((yes) => execFile(PYTHON, ['-c', run], { cwd: dir, env, timeout: 120000 }, (e, o, err) => yes({ failed: e?.message.slice(-400), o, err })));
  assert.equal(out.failed, undefined, out.err); assert.deepEqual(out.o.trim().split('\n'), ['passed test_blink_answers', 'passed test_led_follows']);
});
