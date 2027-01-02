// The samples of the guide, word for word, against the real product on this machine: the lines with curl, the page with the
// switch, the test of a device, and the library in a browser. (guide-samples.test.mjs: the same guide, against the stand-in.)
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { get, post, start, stopAll, until } from './local.mjs';

const root = new URL('..', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'guide-product-')), run = promisify(execFile);
const page = (name) => readFileSync(join(root, 'docs/guide', name), 'utf8'), blocks = (name, language) => [...page(name).matchAll(new RegExp('^```' + language + '\\n([^]*?)^```', 'gm'))].map((m) => m[1]);
let hub, key, browser;
before(async () => {
  hub = await (await start()).open(); key = await hub.key();
  const { url } = (await post(hub.connect, { id: 'x' })).data; await post(`${url}/climate`, { temp: 23.46 });
  const { id } = (await get(`${key}/devices/x`)).data; assert.equal(id, 'd1'); assert.equal((await hub.call(`devices/${id}`, { tags: ['upstairs', '2階'] })).status, 200);
  try { const { chromium } = await import('playwright-core'); browser = await chromium.launch({ channel: 'chrome' }); } catch { /* no Chrome: those are skipped */ }
});
after(async () => { await browser?.close(); stopAll(); rmSync(dir, { recursive: true, force: true }); });

for (const ja of ['', '.ja']) {
  test(`send${ja}.md: the line with curl`, async () => {
    const line = blocks(`send${ja}.md`, 'sh').find((t) => t.includes('/climate')), n = async () => (await get(`${key}/channels/climate?hours=1`)).data.records.length, was = await n();
    await run('bash', ['-ec', line.replace(/https:\/\/<[^>]+>\/<[^>]+>/, hub.shared).replace('curl ', 'curl -sS --fail ')]); assert.equal(await n(), was + 1);
  });
  test(`app${ja}.md: the lines with curl`, async () => {
    const text = blocks(`app${ja}.md`, 'sh').join('\n').replace(/^A=.*$/m, `A='${key}'`).replaceAll('curl ', 'curl -sS --fail -w "\\n" ');
    const out = (await run('bash', ['-ec', text])).stdout.trim().split('\n').map((l) => JSON.parse(l)); assert.equal(out.length, 8); assert.deepEqual(Object.keys(out[4]), ['columns', 'rows', 'all']);
    assert.equal(out[0].devices[0].id, 'd1'); assert.deepEqual(out[1].channels[0].name, 'climate'); assert.ok(out[2].records.some((r) => r.device === 'd1' && r.data.temp === 23.46)); assert.ok(Array.isArray(out[3].records));
    const d = (await get(`${key}/devices/d1`)).data; assert.equal(d.settings.light, 'on'); assert.equal(d.settings.interval, 600); assert.equal((await get(`${key}/commands/${out[7].id}`)).data.name, 'beep');
  });
  test(`app${ja}.md: the page shows the temperature, and the switch turns the light on and off`, async (t) => {
    if (!browser) return t.skip('no Chrome');
    const file = join(dir, `room${ja}.html`); writeFileSync(file, blocks(`app${ja}.md`, 'html')[0].replace(/https:\/\/<[^>]+>\/<[^>]+>/, key));
    const p = await browser.newPage(); await p.goto(pathToFileURL(file).href); await p.waitForFunction(() => document.getElementById('temp').textContent.startsWith('23.5'));
    for (const to of ['off', 'on']) { await p.click('#' + to); await until(async () => (await get(`${key}/devices/d1`)).data.settings.light === to); } await p.close();
  });
  test(`test${ja}.md: the test of a device passes`, async (t) => {
    const pytest = join(root, 'clients/python/.venv/bin/pytest'); if (!existsSync(pytest)) return t.skip('no pytest: uv sync in clients/python');
    const file = join(dir, 'test_light.py'); writeFileSync(file, blocks(`test${ja}.md`, 'python')[0]);
    assert.match((await run(pytest, ['-q', '-p', 'no:cacheprovider', file], { cwd: dir, timeout: 60_000, env: { ...process.env, HOME: dir, PYTHONPATH: join(root, 'clients/python'), HUBSHIP_URL: key, HUBSHIP_CONNECT: hub.connect } })).stdout, /1 passed/);
  });
}
test('the library in a browser: it connects, receives, sends, and is the same device after the page is opened again', async (t) => {
  if (!browser) return t.skip('no Chrome');
  const html = `<!doctype html><script type="module">import { Device } from '/device.js';
    const d = new Device({ url: '${hub.connect}', id: 'page' }); d.onSettings((s) => { document.title = s.light ?? 'none'; }); d.onCommand('beep', () => { window.beeps = (window.beeps ?? 0) + 1; return true; }); d.start(); d.send('from-page', { n: 1 });</script>`;
  const server = createServer((q, r) => { const js = q.url === '/device.js'; r.writeHead(200, { 'content-type': js ? 'text/javascript' : 'text/html' }); r.end(js ? readFileSync(join(root, 'clients/js/device.js')) : html); }); await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    const p = await browser.newPage(), errors = [], records = async () => (await get(`${key}/channels/from-page?hours=1`)).data.records ?? []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`http://127.0.0.1:${server.address().port}/`); await until(async () => (await records()).length === 1);
    await post(`${key}/settings`, { to: 'page', set: { light: 'on' } }); await p.waitForFunction(() => document.title === 'on');
    const { id } = (await post(`${key}/commands`, { to: 'page', name: 'beep' })).data; await until(async () => (await get(`${key}/commands/${id}`)).data.result === 'succeeded'); assert.equal(await p.evaluate(() => window.beeps), 1);
    await p.reload(); await until(async () => (await records()).length === 2); assert.equal(new Set((await records()).map((r) => r.device)).size, 1); await p.waitForFunction(() => document.title === 'on'); assert.deepEqual(errors, []);
  } finally { server.close(); server.closeAllConnections(); }
});
