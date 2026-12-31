// A trial (core/src/place/controls.js), in a real browser (the Chrome on this machine, without a window): the page of
// a device draws buttons and switches from what the device says it can do, a press is carried out, the answer is
// shown, and the page follows when the device says something else. Skipped when there is no Chrome.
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
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8957, origin = `http://localhost:${PORT}`, store = mkdtempSync(join(tmpdir(), 'operate-browser-'));
let child, browser, page, door, errors = [], asked = [];
const api = async (path, body) => { const r = await fetch(`${origin}/${door}/api/namespaces/main/${path}`, body === undefined ? {} : { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) }); assert.equal(r.status, 200, path); return r.json(); };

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
  const context = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|401/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', (d) => { asked.push(d.message()); return d.accept(); });
});
after(async () => {
  await browser?.close();
  if (child) { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.on('exit', r)); }
  rmSync(store, { recursive: true, force: true });
});

test('the page of a device: operated with what the device says it can do, and nothing was set up for it here', { skip }, async () => {
  await page.goto(`${origin}/`); await page.getByRole('navigation').waitFor();
  door = new URL(page.url()).pathname.split('/')[1];
  const made = await api('devices', { name: 'editor' }); await api('desired', { to: made.id, set: { every: 1 } });
  let changes = 1; const all = [{ name: 'pull', kind: 'command', label: 'Pull', part: 'repo-a', confirm: true }, { name: 'commit', kind: 'command', label: 'Commit', part: 'repo-a', args: [{ name: 'message', type: 'text', label: 'メッセージ' }] }, { name: 'autofetch', kind: 'state', type: 'switch', label: '<b>自動で取りに行く</b>' }];
  const set = [], device = new Device(`ws://localhost:${PORT}/${made.key}`).state({ branch: 'main' }).can(all).onDesired((w) => { set.push(w); })
    .onCommand('pull', () => 'up to date').onCommand('commit', (args) => { if (!changes) return 'nothing to commit'; changes = 0; device.can(all.filter((c) => c.name !== 'commit')); return `committed: ${args.message}`; }).start();
  for (let i = 0; i < 100 && !(await api(`devices/${made.id}`)).controls.length; i++) await sleep(100);

  await page.goto(`${origin}/${door}/#/main/devices/${made.id}`);
  const box = page.locator('section').filter({ has: page.getByRole('heading', { name: '操作', exact: true }) }), out = page.locator('#operated');
  await box.waitFor();
  assert.deepEqual(await box.getByRole('heading', { level: 3 }).allInnerTexts(), ['repo-a']);
  assert.equal(await box.locator('b').count(), 0, 'what the device says is shown as text'); assert.match(await box.innerText(), /<b>自動で取りに行く<\/b>/);

  await box.getByLabel('メッセージ', { exact: true }).fill('直した');
  await box.getByRole('button', { name: 'Commit', exact: true }).click();
  await out.filter({ hasText: 'committed: 直した' }).waitFor();
  // The device has said again what it can do: the button it no longer has goes away while the page is open.
  await box.getByRole('button', { name: 'Commit', exact: true }).waitFor({ state: 'detached' });
  await box.getByRole('button', { name: 'Pull', exact: true }).click();
  await page.locator('#operated').filter({ hasText: 'up to date' }).waitFor();
  assert.deepEqual(asked, ['「Pull」を、ほんとうに実行しますか。'], 'asked once more, as the device wanted');

  await box.getByRole('checkbox').check(); await box.getByRole('button', { name: '設定する', exact: true }).click();
  for (let i = 0; i < 100 && !set.some((w) => w.autofetch === true); i++) await sleep(100);
  device.stop();
  assert.ok(set.some((w) => w.autofetch === true), JSON.stringify(set)); assert.deepEqual(errors, []);
});

test('a group: what all of them can be operated with is drawn once, and one press shows the answer of each', { skip }, async () => {
  await api('controls', { to: ['light'], controls: [{ name: 'power', kind: 'state', type: 'switch', label: '電源' }] });
  const says = [{ name: 'blink', kind: 'command', label: '点滅', args: [{ name: 'times', type: 'number', min: 1, max: 9, label: '回数' }] }], lamps = [], wanted = {};
  for (const name of ['lamp 1', 'lamp 2']) {
    const made = await api('devices', { name, tags: ['light'] });
    lamps.push(new Device(`ws://localhost:${PORT}/${made.key}`).can(name === 'lamp 1' ? [...says, { name: 'dim', kind: 'command' }] : says).onDesired((w) => { wanted[name] = w; }).onCommand('blink', (a) => `${name} blinked ${a.times}`).start());
  }
  for (let i = 0; i < 100 && (await api('controls/of?to=' + encodeURIComponent('["light"]'))).controls.length < 2; i++) await sleep(100);
  assert.deepEqual((await api('controls/of?to=' + encodeURIComponent('["light"]'))).controls.map((c) => `${c.name} ${c.from}`).sort(), ['blink device', 'power place'], 'not what only one of them can do');

  await page.goto(`${origin}/${door}/#/main/act`); await page.getByRole('combobox', { name: '対象', exact: true }).selectOption('group');
  await page.locator('.whom').getByRole('button', { name: 'light', exact: true }).click();
  const box = page.locator('section').filter({ has: page.getByRole('heading', { name: '操作', exact: true }) }); await box.waitFor();
  await box.getByLabel('回数', { exact: true }).fill('3'); await box.getByRole('button', { name: '点滅', exact: true }).click();
  await page.locator('#operated').filter({ hasText: '2 / 2' }).or(page.locator('#operated').filter({ hasText: 'lamp 2: lamp 2 blinked 3' })).first().waitFor();
  await page.locator('#operated').filter({ hasText: 'lamp 1: lamp 1 blinked 3' }).filter({ hasText: 'lamp 2: lamp 2 blinked 3' }).waitFor();
  await box.getByRole('checkbox').check(); await box.getByRole('button', { name: '設定する', exact: true }).click();
  for (let i = 0; i < 100 && !(wanted['lamp 1']?.power === true && wanted['lamp 2']?.power === true); i++) await sleep(100);
  for (const l of lamps) l.stop();
  assert.deepEqual([wanted['lamp 1']?.power, wanted['lamp 2']?.power], [true, true]); assert.deepEqual(errors, []);
});
