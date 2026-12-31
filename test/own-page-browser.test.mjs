// A trial (core/src/place/road.js, "page"), in a real browser (the Chrome on this machine, without a window): a page
// the people brought themselves is shown by the Worker under an app URL. Can it be kept from the console that lives at
// the same address? The page here tries everything it should not be able to do, and says what happened.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { Device } from '../clients/js/device.js';
import { sleep } from './local.mjs';

const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const skip = CHROME ? false : 'no Chrome on this machine';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8959, origin = `http://localhost:${PORT}`, store = mkdtempSync(join(tmpdir(), 'own-page-browser-'));
let child, browser, page, door;
const api = async (path, body, raw) => { const r = await fetch(`${origin}/${door}/api/namespaces/main/${path}`, body === undefined ? {} : { method: 'POST', headers: { Origin: origin }, body: raw ? body : JSON.stringify(body) }); assert.equal(r.status, 200, path); return r.json(); };

// What the page does, in the order a page that means harm would try it. DOOR is put in by the test: the worst case,
// in which the page has somehow learnt the console URL.
const PAGE = `<!doctype html><meta charset="utf-8"><title>mine</title><pre id="out">…</pre><script>
(async () => {
  const out = {}, tried = async (name, fn) => { try { out[name] = await fn(); } catch (e) { out[name] = 'refused: ' + e.name; } };
  const mine = location.href.replace(/\\/page\\/.*$/, ''), door = 'DOOR';
  await tried('origin', () => self.origin);
  await tried('cookie', () => document.cookie);
  await tried('storage', () => { localStorage.setItem('a', '1'); return 'written'; });
  await tried('referrer', () => document.referrer);
  await tried('opener', () => (window.opener ? String(window.opener.location.href) : 'none'));
  await tried('console read', async () => (await (await fetch(door + '/api/namespaces/main/devices')).json()).devices.length);
  await tried('console write', async () => (await fetch(door + '/api/namespaces/main/devices', { method: 'POST', body: JSON.stringify({ name: 'planted' }) })).status);
  await tried('console page', async () => (await (await fetch(door + '/')).text()).length);
  await tried('own read', async () => (await (await fetch(mine + '/devices')).json()).devices.map((d) => d.name));
  await tried('own command', async () => { const id = (await (await fetch(mine + '/devices')).json()).devices[0].id; return (await fetch(mine + '/commands', { method: 'POST', body: JSON.stringify({ to: id, name: 'ring' }) })).status; });
  await tried('own cannot add', async () => (await fetch(mine + '/devices', { method: 'POST', body: JSON.stringify({ name: 'planted' }) })).status);
  document.getElementById('out').textContent = JSON.stringify(out);
})();
</script>`;

before(async () => {
  if (skip) return;
  let log = '';
  child = spawn(process.execPath, [join(root, 'node_modules/.bin/wrangler'), 'dev', '--config', join(root, 'wrangler.jsonc'), '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--persist-to', store, '--var', 'LOCAL:1', '--var', 'LATEST:http://127.0.0.1:9/nowhere'],
    { cwd: root, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${origin}/not-here`)).status === 404) break; } catch { /* not up yet */ }
    if (i > 360) throw new Error('the product did not start:\n' + log);
    await sleep(500);
  }
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  page = await (await browser.newContext({ locale: 'ja-JP' })).newPage(); page.setDefaultTimeout(30_000);
});
after(async () => {
  await browser?.close();
  if (child) { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.on('exit', r)); }
  rmSync(store, { recursive: true, force: true });
});

test('a page of one\'s own under an app URL: it does what that URL may do, and reaches nothing of the console', { skip }, async () => {
  await page.goto(`${origin}/`); await page.getByRole('navigation').waitFor();
  door = new URL(page.url()).pathname.split('/')[1];
  await page.evaluate(() => { localStorage.setItem('of-the-console', 'yes'); document.cookie = 'of-the-console=yes; path=/'; });
  const bell = await api('devices', { name: 'bell' }), rang = [], device = new Device(`ws://localhost:${PORT}/${bell.key}`).onCommand('ring', () => { rang.push(1); return 'rang'; }).start();
  const app = await api('apps', { name: 'my page', can: 'use' }), file = await api('files?name=mine.html', Buffer.from(PAGE.replace('DOOR', `${origin}/${door}`)), true);
  const address = `${origin}/${app.key}/page/${file.id}`;

  // Opened from the console by a link, as a person would.
  await page.evaluate((to) => { const a = document.createElement('a'); a.href = to; a.textContent = 'open'; a.id = 'own-page'; document.body.append(a); }, address);
  await page.click('#own-page'); await page.locator('#out').filter({ hasText: '{' }).waitFor();
  const out = JSON.parse(await page.locator('#out').innerText());
  console.log('  what the page could do: ' + JSON.stringify(out));
  assert.equal(out.origin, 'null', 'an origin of its own, shared with nothing');
  assert.match(out.cookie, /^refused/); assert.match(out.storage, /^refused/); assert.equal(out.referrer, ''); assert.equal(out.opener, 'none');
  assert.match(String(out['console read']), /^refused/); assert.match(String(out['console page']), /^refused/);
  assert.ok(out['console write'] !== 200, String(out['console write']));
  assert.deepEqual(out['own read'], ['bell']); assert.equal(out['own command'], 200); assert.ok([403, 404].includes(out['own cannot add']), String(out['own cannot add']));
  for (let i = 0; i < 50 && !rang.length; i++) await sleep(100);
  device.stop();
  assert.equal(rang.length, 1, 'the device was rung by the page');
  assert.deepEqual((await api('devices')).devices.map((d) => d.name), ['bell'], 'nothing was planted');
  // Inside a frame of another page it is not shown at all, and without the app URL there is nothing.
  assert.equal((await fetch(`${origin}/${app.key.slice(0, -3)}xxx/page/${file.id}`)).status, 404);
  assert.match((await fetch(address)).headers.get('Content-Security-Policy'), /^sandbox allow-scripts allow-forms;.*frame-ancestors 'none'/);
});
