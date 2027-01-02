// Switches, sliders and buttons: on the page of a device and on the dashboard, and what each of the three roles can press there,
// in a real browser (Chrome) against the real product on this machine.
//   node --test test/controls-browser.test.mjs         SHOTS=<folder> also keeps pictures
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { passkey, post, start, stopAll, until } from './local.mjs';
let hub, browser, page, lamp; const errors = [], shots = process.env.SHOTS;
const as = (cookie) => { const [name, ...v] = cookie.split('='); return { name, value: v.join('='), url: hub.origin.replace('http:', 'https:'), secure: true }; };
const open = async (locale = 'en', cookie, more = {}) => {
  const c = await browser.newContext({ locale, timezoneId: 'Asia/Tokyo', viewport: { width: 900, height: 900 }, ...more }); if (cookie) await c.addCookies([as(cookie)]); const p = await c.newPage(); p.setDefaultTimeout(10_000);
  p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/401|403|404|409|400/.test(m.text())) errors.push(m.text()); }); p.on('dialog', (d) => d.accept()); return p;
};
const shot = async (name, p = page) => { if (shots) await p.screenshot({ path: `${shots}/c-${name}.png`, fullPage: true }); }, part = (title, p = page) => p.locator('section', { has: p.getByRole('heading', { name: title, exact: true }) }), set = async () => (await post(lamp, {})).data.settings;
const closed = () => page.waitForFunction(() => !document.querySelector('details[open]')), fold = async (title, p = page) => { const s = p.locator('details', { has: p.locator('summary', { hasText: title }) }); await s.locator('summary').first().click(); return s; }, slide = (i, v) => i.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }, v);
before(async () => {
  hub = await (await start()).open(); browser = await chromium.launch({ channel: 'chrome' }); lamp = (await post(hub.connect, { id: 'lamp' })).data.url; await hub.call('devices/d1', { name: 'Hall lamp', tags: ['hall'] });
  await post(lamp, { controls: { settings: { light: { type: 'switch', label: 'Light' }, level: { min: 0, max: 100, unit: '%', label: 'Brightness' }, mode: { values: ['auto', 'night'] }, text: {} }, commands: { beep: { label: 'Beep' }, turn: { args: { to: { min: 0, max: 180 } } } } } }); page = await open();
});
after(async () => { await browser?.close(); stopAll(); });

test('on the page of the device: what it said, waiting until the device says that it is so', async () => {
  await page.goto(hub.console + '#/devices/d1'); const s = part('Controls'); await s.getByLabel('Light').click(); await until(async () => (await set()).light === 'on'); assert.equal(await s.getByText('Waiting for the device').count(), 0);
  await post(lamp, { state: { light: 'off' } }); await s.getByText('Waiting for the device').waitFor(); await shot('1-device'); await post(lamp, { state: { light: 'on' } }); await until(async () => !await s.getByText('Waiting for the device').count());
  await slide(s.getByLabel('Brightness'), 40); await until(async () => (await set()).level === 40); await s.getByLabel('mode').selectOption('night'); await until(async () => (await set()).mode === 'night'); assert.equal(await s.locator('output').first().innerText(), '40%');
  await post(lamp, { change: { light: 'off', level: 70 } }); await until(async () => !await s.getByLabel('Light').isChecked() && (await s.getByLabel('Brightness').inputValue()) === '70'); // moved at the device: the page follows
  await slide(s.getByLabel('to'), 90); await s.getByRole('button', { name: 'turn' }).click(); await s.getByText(/Waiting$/).waitFor(); const [c] = (await post(lamp, {})).data.commands; assert.deepEqual([c.name, c.args], ['turn', { to: 90 }]); await post(lamp, { done: [{ id: c.id, ok: true }] }); await s.getByText('Succeeded').waitFor();
});
test('a person corrects it: another name, not shown, one more, and back to what the device says', async () => {
  const f = await fold('What can be moved'), line = (x) => f.locator('tr', { hasText: x }); await line('text').getByRole('button', { name: 'Do not show' }).click(); await until(async () => !await part('Controls').getByLabel('text').count()); await closed();
  const g = await fold('What can be moved'); await g.locator('tr', { hasText: 'mode' }).getByRole('button', { name: 'Change' }).click(); await g.getByLabel('Shown as').fill('Way'); await shot('2-edit'); await g.getByRole('button', { name: 'Save' }).click(); await part('Controls').getByLabel('Way').waitFor(); await closed();
  const h = await fold('What can be moved'); await h.getByLabel('Name', { exact: true }).fill('fan'); await h.getByLabel('Kind').selectOption('number'); await h.getByLabel('Smallest').fill('1'); await h.getByLabel('Largest').fill('3'); await h.getByRole('button', { name: 'Save' }).click(); await part('Controls').getByLabel('fan').waitFor(); await closed(); await slide(part('Controls').getByLabel('fan'), 2); await until(async () => (await set()).fan === 2);
  const i = await fold('What can be moved'); await i.locator('tr', { hasText: 'Way' }).getByRole('button', { name: 'Delete' }).click(); await part('Controls').getByLabel('mode').waitFor(); await closed(); const j = await fold('What can be moved'); await j.locator('tr', { hasText: 'not shown' }).getByRole('button', { name: 'Show', exact: true }).click(); await part('Controls').getByLabel('text').waitFor();
});
test('on the dashboard: switches, a button and the alerts; who may press them', async () => {
  const add = async (fill) => { await page.evaluate(() => { location.hash = '#/devices'; }); await page.getByRole('link', { name: 'Hall lamp' }).waitFor(); await page.evaluate(() => { location.hash = '#/dashboard'; }); const a = await fold('Add to the dashboard'); await fill(a); await a.getByRole('button', { name: 'Add', exact: true }).click(); await page.getByText('Saved').waitFor().catch(() => {}); };
  for (const [what, to] of [['Light', 'd1'], ['Brightness', 'tag:hall'], ['Beep', 'd1']]) await add(async (a) => { await a.getByLabel('Show as').selectOption('control'); await a.getByRole('combobox', { name: /^Device/ }).selectOption(to); await a.getByLabel('What can be moved').selectOption({ label: what }); });
  await hub.call('automations', { name: 'Too hot', when: { on: 'state', channel: 'room' }, if: { all: [{ field: 'temp', op: '>', value: 30 }] }, then: [{ do: 'notify', text: 'hot' }] }); await add(async (a) => { await a.getByLabel('Show as').selectOption('alerts'); await a.getByText('Too hot').waitFor(); }); await until(async () => (await hub.get('cards')).cards.length === 4);
  await page.reload(); const m = page.locator('.movers'); await m.getByLabel('Light').click(); await until(async () => (await set()).light === 'on'); await page.getByText('No alerts.').waitFor(); await m.getByRole('button', { name: 'Beep' }).click(); await m.getByText(/Waiting$/).waitFor(); const [c] = (await post(lamp, {})).data.commands; await post(lamp, { done: [{ id: c.id, ok: true }] }); await m.getByText('Succeeded').waitFor();

  const made = async (b, more = {}) => assert.equal((await b.call('passkey/finish', { ...more, ...passkey().create((await b.call('passkey/start', more)).data, hub.origin) })).status, 200); await made(hub, { name: 'Mika' }); const come = async (name, role) => { const b = hub.browser(); await made(b, { code: (await hub.call('people', { name, role })).data.code }); const p = await open('en', b.cookie()); await p.goto(hub.console); await p.locator('.movers').waitFor(); return p; }, ken = await come('Ken', 'viewer'), rei = await come('Rei', 'operator');
  await post(`${hub.shared}/room`, { temp: 35 }); for (const p of [ken, rei]) await p.getByText('Too hot').waitFor(); assert.ok(await ken.getByLabel('Light').isDisabled() && await ken.getByRole('button', { name: 'Beep' }).isDisabled()); assert.equal(await ken.getByRole('button', { name: 'I am on it' }).count(), 0);
  await rei.getByLabel('Light').click(); await until(async () => (await set()).light === 'off'); await until(async () => !await ken.getByLabel('Light').isChecked()); await rei.getByRole('button', { name: 'I am on it' }).click(); await ken.getByText(/Being looked after: Rei/).waitFor(); await shot('3-operator', rei); await shot('4-viewer', ken);
  const phone = await open('ja', hub.cookie(), { viewport: { width: 390, height: 800 } }); await phone.goto(hub.console); await phone.getByText(/対応中: Rei/).first().waitFor(); await phone.locator('.movers').waitFor(); await shot('5-phone', phone); assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await phone.evaluate(() => { location.hash = '#/devices/d1'; }); await phone.getByRole('heading', { name: '動かす', exact: true }).waitFor(); await fold('動かせるもの', phone); await shot('6-phone-device', phone); assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await post(`${hub.shared}/room`, { temp: 20 }); await rei.getByText('No alerts.').waitFor(); await ken.getByText('No alerts.').waitFor();

  await page.context().addCookies([as(hub.cookie())]); await page.goto(hub.console + '#/settings'); await page.reload(); const row = page.locator('tr', { hasText: 'Ken' }); await row.getByRole('combobox').selectOption('operator'); await page.getByText('Saved').waitFor(); await shot('7-people');
  await until(async () => !await ken.getByLabel('Light').isDisabled().catch(() => true)); await ken.getByLabel('Light').click(); await until(async () => (await set()).light === 'on'); // the page that was open began again
});
test('nothing went wrong in the pages', () => assert.deepEqual(errors, []));
