// The page for looking at values (core/src/screen/view.js): a page of its own, behind the same door and the same
// passkey. First what it rests on, asked as a program would; then the page itself in a real browser, opened by someone
// who was invited and may only look. The browser part is skipped when there is no Chrome.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { DOOR, install, stopAll, until } from './local.mjs';
const WebSocket = createRequire(import.meta.url)('ws');

const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const skip = CHROME ? false : 'no Chrome on this machine';
const PORT = 8853, HEAD = process.env.HUBSHIP_HEAD ? `/${process.env.HUBSHIP_HEAD}` : '', root = `http://localhost:${PORT}${HEAD}`, base = `${root}/${DOOR}/`; // HEAD: a trial, every path under one word (local.mjs)
let a, north, south, sets, shed, invitation, cookie, browser, page, cdp, errors = [], net = [];

const post = async (key, body) => (await fetch(`${root}/${key}`, { method: 'POST', body: JSON.stringify(body) })).json();
const get = (path) => fetch(`${a.base}/${DOOR}/${path}`, { redirect: 'manual' });
/** A page that stays open, and what it asks over its connection. */
const live = (cookie_, ns) => new Promise((ok) => { const ws = new WebSocket(`${a.ws}/${DOOR}/api/namespaces/${ns}/live`, { headers: { Cookie: cookie_, Origin: a.origin } }), l = { got: [], ws }; ws.on('message', (m) => l.got.push(JSON.parse(m))); ws.on('open', () => ok(l)); ws.on('error', () => ok(null)); });
const ask = async (l, m) => { l.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); await until(() => l.got.some((x) => x.id === m.id), 5); return l.got.find((x) => x.id === m.id); };
const set = (name) => sets.find((s) => s.name === name).id;

before(async () => {
  a = await install(PORT); const key = await a.owner();
  north = (await a.call('namespaces/main/devices', { name: 'north' })).data; south = (await a.call('namespaces/main/devices', { name: 'south' })).data;
  // Yesterday and today from one, only today from the other.
  await post(north.key, { boot: 1, n: 1, rows: { ago: [86400 + 7200, 86400, 1, 0], temp: [10, 11, 20, 21], hum: [50, 51, 60, 61] } });
  await post(south.key, { boot: 1, n: 1, rows: { ago: [1, 0], temp: [25, 26] } });
  sets = (await a.call('namespaces/main/datasets')).data.datasets;
  shed = (await a.call('namespaces', { name: 'Shed' })).data.id; await a.call(`namespaces/${shed}/devices`, { name: 'elsewhere' });
  invitation = (await a.call('people', { name: 'Mio', reach: { main: 'see' } })).data.code;
  const again = a.browser(); cookie = (await again.call('signin/finish', key.get((await again.call('signin/start', {})).data, a.origin))).headers.get('Set-Cookie').split(';')[0]; // the owner, in a second browser: to have the cookie at hand
  if (skip) return;
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
});
after(async () => { await browser?.close(); stopAll(); });

test('the page is a page of its own behind the door, and what does not change may be kept by the browser', async () => {
  const to = await get('view'); assert.equal(to.status, 302); assert.equal(to.headers.get('Location'), `${HEAD}/${DOOR}/view/`);
  const html = await get('view/'); assert.equal(html.status, 200); assert.match(html.headers.get('Content-Type'), /^text\/html/); assert.match(html.headers.get('Content-Security-Policy'), /default-src 'none'/); assert.equal(html.headers.get('Cache-Control'), 'no-store');
  const text = await html.text(), [, js] = /<script src="(view\.js\?v=\w+)">/.exec(text), [, css] = /href="\.\.\/(app\.css\?v=\w+)"/.exec(text);
  const script = await get(`view/${js}`); assert.equal(script.status, 200); assert.match(script.headers.get('Cache-Control'), /^private, .*immutable$/); const code = await script.text(); assert.doesNotThrow(() => new Function(code));
  assert.match((await get(css)).headers.get('Cache-Control'), /immutable/);
  assert.equal((await get('view/view.js')).headers.get('Cache-Control'), 'no-store', 'by its plain name it is asked for anew each time'); assert.equal((await get('app.css?v=old')).headers.get('Cache-Control'), 'no-store');
  for (const wrong of [`${'x'.repeat(43)}/view/`, 'view/']) assert.equal((await fetch(`${a.base}/${wrong}`)).status, 404, 'no door, no page');
  assert.equal((await get('view/other')).status, 404); assert.equal((await fetch(`${a.base}/${DOOR}/view/`, { method: 'POST' })).status, 404);
});

test('a page that is open asks for values over its connection, and for nothing else', async () => {
  const l = await live(cookie, 'main'); assert.ok(l);
  const from = Math.floor(Date.now() / 1000) - 2 * 86400, to = Math.floor(Date.now() / 1000) + 60;
  const r = await ask(l, { id: 1, sets: true, read: [{ set: set('north'), name: 'temp', from: to - 3600, to }, { set: set('south'), name: 'temp', from, to, by: 'hour' }, { set: 'sAAAAAAAAAAA', name: 'temp', from, to }, { set: set('north'), name: 'Not A Name', from, to }, { set: '../devices', name: 'temp' }, null] });
  assert.deepEqual(r.sets.map((s) => [s.name, Object.keys(s.names)]), [['north', ['hum', 'temp']], ['south', ['temp']]]);
  assert.deepEqual(r.read[0].points.map((p) => p[1]), [20, 21]); assert.deepEqual(r.read[1].hours.map((h) => [h.n, h.lo, h.hi]).reduce((x, y) => [x[0] + y[0], Math.min(x[1], y[1]), Math.max(x[2], y[2])]), [2, 25, 26], 'a line an hour when asked so');
  assert.deepEqual(r.read.slice(2).map((x) => Object.keys(x)), [['error'], ['error'], ['error'], ['error']]);
  // A line a day, by the days of whoever looks: what fell into one day is one line, though it lies in several hours.
  const east = 9 * 3600, days = (await ask(l, { id: 7, read: [{ set: set('north'), name: 'temp', from: to - 400 * 86400, to, by: 'day', east }] })).read[0];
  const fell = new Map(); for (const [t, v] of (await ask(l, { id: 8, read: [{ set: set('north'), name: 'temp', from: to - 3 * 86400 + 120, to }] })).read[0].points) { const d = Math.floor((t + east) / 86400) * 86400 - east; fell.set(d, [...(fell.get(d) ?? []), v]); }
  assert.equal(days.every, 86400); assert.deepEqual(days.hours.map((d) => [d.t, d.n, d.lo, d.hi, d.mean]), [...fell].map(([d, v]) => [d, v.length, Math.min(...v), Math.max(...v), v.reduce((x, y) => x + y) / v.length]));
  assert.ok(days.hours.length < 4 && days.hours.reduce((n, d) => n + d.n, 0) === 4, 'four values in four hours, and fewer lines than that');
  // What is not an ask gets no answer and changes nothing: the connection stays, and so does everything else.
  for (const m of ['not JSON', '[]', '{"sets":true}', JSON.stringify({ id: 'x', sets: true }), JSON.stringify({ id: 2, remove: set('north'), method: 'POST', path: 'devices' }).replace('}', `,"pad":"${'x'.repeat(9000)}"}`)]) l.ws.send(m);
  assert.deepEqual(await ask(l, { id: 3 }), { id: 3 }); assert.equal(l.got.filter((x) => 'id' in x).length, 4); assert.equal((await a.call('namespaces/main/datasets')).data.datasets.length, 2);
  // A new value is told to it, as to the owner's screen.
  await post(south.key, { now: { temp: 27 } }); assert.ok(await until(() => l.got.some((x) => x.dataset === set('south') && x.v === 27), 5));
  l.ws.close();
  assert.equal(await live('', 'main'), null, 'nobody: no connection, so nothing to ask');
});

// ---- in a browser ----
let failed = false;
const step = (name, run) => test(name, { skip }, async (t) => { if (failed) return t.skip('an earlier one failed'); try { await run(); } catch (e) { failed = true; await page?.screenshot({ path: process.env.SHOT }).catch(() => {}); throw e; } });
/** A page in a browser of its own, with an authenticator; "net" lists what really went to the product. */
async function person() {
  const context = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }), p = await context.newPage();
  p.setDefaultTimeout(30_000);
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const c = await context.newCDPSession(p), kept = new Set();
  await c.send('WebAuthn.enable');
  await c.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await c.send('Network.enable');
  c.on('Network.requestServedFromCache', (e) => kept.add(e.requestId));
  c.on('Network.responseReceived', (e) => { if (!kept.has(e.requestId) && !e.response.fromDiskCache && e.response.url.startsWith(base)) net.push(e.response.url.slice(base.length).replace(/\?v=\w+$/, '?v')); });
  c.on('Network.webSocketCreated', (e) => net.push('ws ' + e.url.split(`/${DOOR}/`)[1]));
  return [p, c];
}
const box = (title) => page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const lines = (title) => box(title).locator('svg.graph path.line');
const pressed = async () => (await page.locator('button.chip[aria-pressed=true]').allInnerTexts()).join(' | ');
const quiet = async (what) => { await new Promise((r) => setTimeout(r, 300)); assert.deepEqual(net, [], what); };

step('someone invited to look makes a passkey, and opens the page: the page, who am I, and one connection', async () => {
  [page, cdp] = await person();
  await page.goto(`${base}#invite=${invitation}`); await page.getByRole('button', { name: '自分のパスキーを作る' }).click(); await page.getByRole('navigation').waitFor();
  net.length = 0;
  await page.goto(`${base}view`); // also without the last slash
  await lines('temp').nth(1).waitFor({ state: 'attached' }); await lines('hum').first().waitFor({ state: 'attached' });
  assert.equal(await page.title(), '値を見る'); assert.equal(await lines('temp').count(), 2, 'two Datasets, one graph'); assert.equal(await lines('hum').count(), 1);
  assert.equal(await pressed(), '今日 | north · hum | north · temp | south · temp | 値'); assert.equal(await page.locator('#live .dot.talking').count(), 1);
  assert.deepEqual([...net].sort(), ['api/state', 'app.css?v', 'view/', 'view/view.js?v', 'ws api/namespaces/main/live']); // (and the step from "view" to "view/", which is not listed as an answer)
  assert.ok(decodeURIComponent(page.url()).endsWith(`#/main/today/${set('north')}.hum,${set('north')}.temp,${set('south')}.temp`), 'the address says what is looked at');
  assert.equal(await page.locator('select').count(), 0, 'let into one place: none to choose');
});
step('a new value appears by itself, and other days and other lines are asked for over the same connection', async () => {
  net.length = 0;
  await post(south.key, { now: { temp: 30 } }); await box('temp').locator('.cards b', { hasText: /^30$/ }).waitFor();
  await page.getByRole('button', { name: '昨日', exact: true }).click(); await until(async () => (await lines('temp').count()) === 1 && (await pressed()).startsWith('昨日'));
  assert.equal(await lines('temp').count(), 1, 'only one of them said something yesterday'); assert.equal(await lines('hum').count(), 1); assert.ok(page.url().includes('/yesterday/'));
  await page.getByRole('button', { name: '7日', exact: true }).click(); await box('temp').getByText('1時間の平均').waitFor();
  assert.equal(await lines('temp').count(), 2);
  await page.getByRole('button', { name: '1年', exact: true }).click(); await box('temp').getByText('1日の平均').waitFor(); assert.equal(await lines('temp').count(), 2);
  await page.getByRole('button', { name: '7日', exact: true }).click(); await box('temp').getByText('1時間の平均').waitFor();
  await page.getByRole('button', { name: 'south · temp', exact: true }).click(); await until(async () => (await lines('temp').count()) === 1);
  assert.equal(await pressed(), '7日 | north · hum | north · temp | 値'); assert.ok(!page.url().includes(set('south')));
  // From what is kept anyway: the sum of a span, and how far a count rose in it.
  await page.getByRole('button', { name: '合計', exact: true }).click(); await box('hum').getByText('1時間の合計').waitFor();
  assert.equal(await box('hum').locator('.cards b').innerText(), '222', '50 + 51 + 60 + 61'); assert.ok(page.url().endsWith('/sum'));
  await page.getByRole('button', { name: '増えた分', exact: true }).click(); await box('temp').getByText('1時間に増えた分').waitFor();
  assert.equal(await box('temp').locator('.cards b').innerText(), '11', 'from 10 to 21, across the hours and the night');
  await page.getByRole('button', { name: '値', exact: true }).click(); await box('temp').getByText('1時間の平均').waitFor();
  await page.getByRole('button', { name: '取り直す', exact: true }).click(); await box('temp').getByText('1時間の平均').waitFor();
  await quiet('nothing was asked of the entrance: no request at all');
});
step('opened again, it shows the same, and asks for the page alone besides who am I and the connection', async () => {
  net.length = 0;
  await page.reload(); await box('temp').getByText('1時間の平均').waitFor();
  assert.equal(await pressed(), '7日 | north · hum | north · temp | 値');
  assert.deepEqual([...net].sort(), ['api/state', 'view/', 'ws api/namespaces/main/live'], 'the script and the style sheet were kept by the browser');
  await page.getByRole('link', { name: '端末と設定の画面へ' }).click(); await page.getByRole('navigation').waitFor(); // the owner's screen is one step away
});
step('they see only where they were let in, and without a passkey nothing', async () => {
  await page.goto(`${base}view/#/${shed}/today`); await lines('temp').first().waitFor({ state: 'attached' });
  assert.ok(page.url().includes('#/main/today'), 'a place that is not theirs is not there');
  const [other] = await person(); net.length = 0;
  await other.goto(`${base}view/`); await other.getByRole('button', { name: 'パスキーで入る' }).waitFor();
  assert.equal(await other.locator('svg').count(), 0); await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(net.filter((x) => x.startsWith('api/') || x.startsWith('ws ')), ['api/state'], 'no connection is even tried');
  await other.context().close();
  assert.deepEqual(errors, [], 'no script error, and nothing refused by the Content-Security-Policy');
});
