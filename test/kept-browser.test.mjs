// The console that is left open, opened again, or cut off: in a real browser (Chrome), what it asks for, and what stays in it.
//   node --test test/kept-browser.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { post, sleep, start, stopAll, until } from './local.mjs';
let hub, browser, context, page, asked = [], rows = 0; const errors = [], MIN = 60_000;
const open = async () => {
  const p = await context.newPage(); p.setDefaultTimeout(10_000); p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => errors.push(String(e)));
  p.on('response', async (r) => { const u = new URL(r.url()).pathname.split('/').slice(2).join('/'); asked.push(u || 'page'); if (u === 'api/days') rows += (await r.text().catch(() => '')).split('\n').filter(Boolean).reduce((n, l) => { const m = JSON.parse(l); return n + (m.r ?? m.s ?? []).length; }, 0); }); return p;
};
const none = () => { asked = []; rows = 0; }, held = (p = page) => p.evaluate(() => new Promise((done) => { const q = indexedDB.open('hubship', 1); q.onsuccess = () => { const s = q.result.transaction('days').objectStore('days').getAllKeys(); s.onsuccess = () => { q.result.close(); done(s.result.length); }; }; }));
const quiet = async (p = page) => { await p.waitForLoadState('networkidle'); await p.waitForTimeout(300); };
before(async () => {
  hub = await (await start()).open(); await hub.call('options', { zone: 'Asia/Tokyo' }); browser = await chromium.launch({ channel: 'chrome' }); context = await browser.newContext({ locale: 'en', viewport: { width: 900, height: 900 } });
  for (const id of ['a', 'b']) { const { url } = (await post(hub.connect, { id })).data; (hub.devices ??= []).push(url + '/climate'); await post(url + '/climate', Array.from({ length: 30 * 48 }, (_, k) => ({ time: new Date(Date.now() - (k + 1) * 30 * MIN).toISOString(), data: { temp: 20 + (k % 5) } }))); }
  for (const period of ['today', 'month']) await hub.call('cards', { title: period, channel: 'climate', period }); page = await open();
});
after(async () => { await browser?.close(); stopAll(); });

test('opened again, it asks for little; left open, for nothing', async () => {
  await page.goto(hub.console); await page.locator('svg.graph').nth(1).waitFor(); await quiet(); assert.ok(rows > 500, String(rows)); assert.equal(asked.filter((x) => x === 'api/days').length, 1); assert.ok(await held() >= 30);
  none(); await page.reload(); await page.locator('svg.graph').nth(1).waitFor(); await quiet(); assert.ok(rows <= 12, `read again: ${rows}`); assert.deepEqual(asked.filter((x) => x.startsWith('api/')).sort(), ['api/days', 'api/home', 'api/state']);
  assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource').filter((x) => /app\.(js|css)/.test(x.name)).map((x) => x.transferSize)), [0, 0]); // from the browser
  none(); for (let i = 1; i <= 12; i++) { await post(hub.devices[i % 2], { temp: 100 + i }); await sleep(400); } await page.locator('.now a', { hasText: '112' }).waitFor(); await page.locator('.legend', { hasText: '112' }).first().waitFor(); await quiet(); assert.deepEqual(asked, []);
  await page.evaluate(() => { location.hash = '#/data/climate'; }); await page.getByText('Records: ').waitFor(); await page.locator('td', { hasText: '112' }).first().waitFor(); await quiet(); assert.deepEqual(asked.filter((x) => x.startsWith('api/')).sort(), ['api/channels', 'api/devices']);
  none(); await page.getByRole('button', { name: '30 days' }).click(); await page.getByText('Records: 2,8').waitFor(); await page.getByRole('button', { name: '7 days' }).click(); await page.getByText(/Records: 6\d\d/).waitFor(); await quiet(); assert.ok(asked.length <= 2 && rows < 700, `${asked} ${rows}`); // the records for the list, and the finer steps of a week
  none(); await page.getByRole('button', { name: '30 days' }).click(); await page.getByText('Records: 2,8').waitFor(); await page.getByRole('button', { name: 'Older ones' }).click(); await page.waitForFunction(() => document.querySelectorAll('tbody tr').length >= 200); assert.ok(rows < 300, String(rows));
});
test('a page that nobody looks at is still; looked at again, it shows what came', async () => {
  const see = (hidden) => page.evaluate((hidden) => { Object.defineProperty(document, 'hidden', { configurable: true, value: hidden }); document.dispatchEvent(new Event('visibilitychange')); }, hidden), first = () => page.locator('tbody tr').first().innerText(); await page.evaluate(() => { location.hash = '#/data/climate'; }); await page.getByRole('button', { name: 'Today', exact: true }).click(); await quiet();
  none(); await see(true); await post(hub.devices[0], { temp: 201 }); await sleep(3000); assert.ok(!(await first()).includes('201')); await see(false); await page.locator('td', { hasText: '201' }).first().waitFor(); assert.deepEqual(asked, []);
});
test('the line is cut, and values come meanwhile: the page finds them by itself', async () => {
  const { port } = new URL(hub.origin); await hub.stop(); await start({ store: hub.store, port: Number(port) }); none(); await post(hub.devices[1], { temp: 301 }); await page.locator('td', { hasText: '301' }).first().waitFor(); await quiet(); assert.ok(rows < 20, String(rows)); assert.equal(asked.filter((x) => x === 'api/days').length, 1);
});
test('what is kept is deleted by the button, and by signing out, in every tab', async () => {
  await page.evaluate(() => { location.hash = '#/settings'; }); const s = page.locator('section', { has: page.getByRole('heading', { name: 'Space and usage' }) }); await s.getByText(/[1-9]\d*\sMB|0\.[0-9]\sMB/).first().waitFor(); assert.ok(await held() > 0); await s.getByRole('button', { name: 'Delete' }).click(); await until(async () => (await held()) === 0);
  await page.evaluate(() => { location.hash = '#/dashboard'; }); await page.locator('svg.graph').nth(1).waitFor(); await quiet(); assert.ok(await held() > 0);
  const local = hub.console.replace('127.0.0.1', 'localhost'); await page.goto('about:blank'); await page.goto(local + '#/settings'); const c = await context.newCDPSession(page); await c.send('WebAuthn.enable'); await c.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.getByLabel('Your name').fill('Mika'); await page.getByRole('button', { name: 'Make a passkey' }).click(); await page.getByText('My passkeys').waitFor(); const two = await open(); await two.goto(local); await two.locator('svg.graph').nth(1).waitFor(); await quiet(two); assert.ok(await held() > 0);
  await page.getByRole('button', { name: 'Sign out' }).click(); await page.getByRole('button', { name: 'Sign in' }).waitFor(); await until(async () => (await held()) === 0); await two.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(300); assert.equal(await held(), 0); assert.deepEqual(errors, []);
});
