// The console as the guide walks through it, in a real browser (Chrome) against the real product on this machine.
//   node --test test/console-browser.test.mjs         SHOTS=<folder> also keeps pictures
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { post, start, stopAll, until } from './local.mjs';
let hub, browser, page, base; const errors = [], shots = process.env.SHOTS;
before(async () => { hub = await start(); browser = await chromium.launch({ channel: 'chrome' }); page = await open('en'); });
after(async () => { await browser?.close(); stopAll(); });
async function open(locale, more = {}) {
  const c = await browser.newContext({ locale, timezoneId: 'Asia/Tokyo', viewport: { width: 900, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], ...more }), p = await c.newPage(); p.setDefaultTimeout(10_000);
  p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/401|403|404|409|400/.test(m.text())) errors.push(m.text()); }); p.on('dialog', (d) => d.accept()); return p;
}
const shot = async (name, p = page) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };
const to = async (hash, p = page) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(150); await p.waitForLoadState('networkidle'); };
const section = (title, p = page) => p.locator('section', { has: p.getByRole('heading', { name: title, exact: true }) }), opened = async (title) => { const s = page.locator('details', { has: page.locator('summary', { hasText: title }) }); await s.locator('summary').first().click(); return s; };

test('from "/" to the first value on a graph', async () => {
  await page.goto(hub.origin + '/'); await page.getByText('Bookmark this page').waitFor(); base = page.url().split('#')[0]; hub.console = base;
  await page.getByRole('button', { name: 'Use this one' }).click(); await until(async () => (await hub.get('state')).zone === 'Asia/Tokyo');
  const curl = await page.locator('pre').innerText(), url = curl.match(/'(http[^']+)'$/)[1]; await shot('1-empty');
  for (const [i, temp] of [23.5, 24.1, 24.8].entries()) await post(url, [{ time: new Date(Date.now() - (3 - i) * 60_000).toISOString(), data: { temp, humidity: 41 + i, note: 'x' } }]);
  await page.getByRole('link', { name: 'climate' }).click(); await page.locator('svg.graph').nth(1).waitFor(); assert.equal(await page.locator('svg.graph').count(), 2); // note is no number
  const f = await opened('Names and units'); await f.locator('tr', { hasText: 'temp' }).locator('input').first().fill('Temperature'); await f.locator('tr', { hasText: 'temp' }).locator('input').nth(1).fill('°C'); await f.getByRole('button', { name: 'Save' }).click(); await page.getByRole('heading', { name: 'Temperature' }).waitFor();
  await page.getByRole('button', { name: 'Add a condition' }).first().click(); await page.getByLabel('Field').first().fill('temp'); await page.getByLabel('Value').first().fill('24'); await page.getByRole('button', { name: 'Show', exact: true }).click(); await page.getByText('Records: 2').waitFor(); await shot('2-channel');
  await page.locator('svg.graph').first().hover(); await page.locator('.tip:visible').waitFor();
});
test('a device: settings, a Command, tags, and what arrives at once', async () => {
  await to('#/connections'); const url = (await section('Connection URL').locator('pre').innerText()).trim(), d = (await post(url, { id: 'aa:bb', model: 'board', version: '1' })).data; await shot('3-connections');
  await to('#/devices'); await page.getByRole('link', { name: 'aa:bb' }).click(); const s = section('Settings'); await s.getByLabel('Item').fill('light'); await s.getByLabel('Value').fill('on'); await s.getByRole('button', { name: 'Save' }).click(); await page.getByText('Saved').waitFor();
  const got = (await post(d.url + '/climate', { temp: 25 })).data; assert.deepEqual(got.settings, { light: 'on' });
  await post(d.url, { change: { light: 'off' }, state: { light: 'off' } }); await until(async () => (await s.getByLabel('Value').inputValue()) === 'off'); await s.getByRole('heading', { name: 'Is now' }).waitFor();
  const c = section('Commands'); await c.getByLabel('Name').fill('beep'); await c.getByRole('button', { name: 'Send' }).click(); await c.getByText('Waiting').waitFor(); const { commands } = (await post(d.url, {})).data; await post(d.url, { done: [{ id: commands[0].id, ok: true }] }); await c.getByText('Succeeded').waitFor();
  const n = page.locator('section', { has: page.getByLabel('Tags') }); await n.getByLabel('Name').fill('Living room'); await n.getByLabel('Tags').fill('ground floor, warm'); await n.getByRole('button', { name: 'Save' }).click(); await page.getByRole('heading', { name: 'Living room' }).waitFor(); await shot('4-device');
  await to('#/devices'); await opened('Set together'); await page.getByRole('combobox', { name: /^To/ }).first().selectOption('tag:warm'); await page.getByLabel('Item').fill('interval'); await page.getByLabel('Value').fill('10'); await page.getByRole('button', { name: 'Save' }).click(); await page.getByText('Devices written to: 1').waitFor(); assert.deepEqual((await post(d.url, {})).data.settings, { light: 'off', interval: 10 });
});
test('an Automation made by hand, and its history', async () => {
  await to('#/automations'); await page.getByRole('button', { name: 'New Automation' }).click(); await page.getByLabel('Name', { exact: true }).fill('Hot'); await page.getByRole('button', { name: 'Add a condition' }).click(); await page.getByLabel('Field').fill('temp'); await section('Check').getByLabel('Value').fill('30');
  const a = section('Action'); await a.getByLabel('Item').fill('light'); await a.getByLabel('Value').fill('on'); await a.getByRole('button', { name: 'Add an action' }).click(); await a.getByLabel('Text').fill('{device} is at {temp} degrees'); await shot('5-automation'); await page.getByRole('button', { name: 'Save' }).click(); await section('History').waitFor();
  const d = (await post(`${hub.origin}/${(await hub.get('connections')).connect[0].url}`, { id: 'aa:bb' })).data; await post(d.url + '/climate', { temp: 25 }); await page.getByText('The check did not fit').waitFor(); await post(d.url + '/climate', { temp: 31 }); await page.getByText('It ran').waitFor(); await shot('6-history');
  await to('#/notifications'); await page.getByText('Living room is at 31 degrees').waitFor(); await to('#/automations'); await page.getByText('temp > 30').waitFor();
  await to('#/data/climate'); const s = await opened('Make a summary'); await shot('7-summary'); await s.getByRole('button', { name: 'Save' }).click(); await page.getByText('climate → climate_daily').waitFor();
});
test('an Automation that reads a value of several devices first', async () => {
  await to('#/automations'); await page.getByRole('button', { name: 'New Automation' }).click(); await page.getByLabel('Name', { exact: true }).first().fill('Hottest'); const v = section('Values to read first');
  await page.getByRole('button', { name: 'Add a value to read' }).click(); await v.getByLabel('Name').fill('hottest'); await v.getByLabel('Field or setting').fill('temp'); await v.getByLabel('Not older than (minutes)').fill('30');
  await page.getByRole('button', { name: 'Add a condition' }).click(); await section('Check').getByLabel('Field').fill('hottest'); await section('Check').getByLabel('Value').fill('20'); const a = section('Action'); await a.getByLabel('Item').fill('fan'); await a.getByLabel('Value').fill('on'); await shot('5b-read');
  await page.getByRole('button', { name: 'Save' }).click(); await section('History').waitFor(); const one = (await hub.get('automations')).automations.find((x) => x.name === 'Hottest');
  assert.deepEqual([one.read, one.if], [[{ name: 'hottest', channel: 'climate', field: 'temp', within: 30, how: 'max' }], { all: [{ field: 'hottest', op: '>', value: 20 }] }]); assert.equal(await v.getByLabel('Name').inputValue(), 'hottest');
  await hub.call(`automations/${one.id}/remove`, {}); await to('#/automations');
});
test('every kind of Automation comes out of the form as it went in', async () => {
  await hub.call('hosts', { host: 'api.example.com' }); const all = (...x) => ({ all: x.map(([field, op, value]) => ({ field, op, value })) }), of = 'd1', l = [
    { when: { on: 'state', channel: 'climate', of }, read: [{ name: 'hottest', channel: 'climate', field: 'temp', period: 'today', of, how: 'max' }, { name: 'away', setting: 'away', how: 'last' }, { name: 'door', state: 'door', of, how: 'last' }], if: { ...all(['hottest', '>', 32], ['away', '=', true]), for: 15, between: ['21:00', '07:00'], days: [1, 2] }, then: [{ do: 'set', to: 'it', items: { fan: 'on', x: { opposite: true } } }, { do: 'tag', to: of, add: ['hot', 'big'], remove: ['cold'] }], back: [{ do: 'command', to: of, name: 'beep', args: { n: 1 }, timeout: 30, every: 60 }], until: all(['hottest', '<', 30]) },
    { when: { on: 'time', every: 'day', at: '05:00' }, then: [{ do: 'call', url: 'https://api.example.com/x', method: 'GET', every: 10, into: 'forecast', keep: { rain: 'daily.0' } }, { do: 'sum', channel: 'climate', every: 'day', fields: ['temp'], how: ['avg'], into: 'by_tag', by: { tags: ['a', 'b'] } }, { do: 'sum', channel: 'climate', every: 'hour', fields: [], how: ['max'], into: 'all_of_them', by: 'all' }, { do: 'write', channel: 'w', data: { a: '{hottest}' } }, { do: 'delete', channel: 'climate', days: 30 }] },
    { when: { on: 'state', channel: 'climate' }, if: { none: 10 }, then: [{ do: 'notify', text: 'x' }] },
    { when: { on: 'record', channel: 'climate' }, if: { ...all(['temp', '>', 1]), days: [1] }, then: [{ do: 'notify', text: 'x', to: 1 }] },
    { when: { on: 'stopped', minutes: 30 }, then: [{ do: 'notify', text: 'gone', to: 1, every: 5 }], back: [{ do: 'notify', text: 'back' }] }];
  await to('#/notifications'); const n = await opened('Add a destination'); await n.getByLabel('Name').fill('By day'); await n.getByLabel('Only between').fill('07:00'); await n.getByLabel('and').fill('22:00'); await n.getByRole('button', { name: 'Save' }).click(); await page.getByText('By day — everyone, 07:00–22:00').waitFor(); await shot('5d-destinations');
  for (const [i, def] of l.entries()) {
    const r = await hub.call('automations', { name: `Form ${i}`, ...def }); assert.equal(r.status, 200, JSON.stringify(r.data)); const { id } = r.data, now = async () => (await hub.get('automations')).automations.find((x) => x.id === id), was = await now();
    await to('#/automations/' + id); await page.getByRole('heading', { name: def.when.on === 'state' ? 'When the alert begins' : def.when.on === 'stopped' ? 'When it recovers' : 'Action' }).waitFor(); assert.equal(await page.getByRole('heading', { name: 'When it recovers' }).isVisible(), ['state', 'stopped'].includes(def.when.on)); assert.equal(await page.getByRole('heading', { name: 'Recovery condition' }).isVisible(), i === 0); if (!i) await shot('5c-full'); const done = page.waitForResponse((x) => x.url().endsWith(`api/automations/${id}`)); await page.getByRole('button', { name: 'Save', exact: true }).click(); assert.equal((await done).status(), 200);
    const is = await now(); for (const k of ['when', 'read', 'if', 'then', 'back', 'until']) assert.deepEqual(is[k], was[k], `${i} ${k}`); await hub.call(`automations/${id}/remove`, {});
  }
  await to('#/automations');
});
test('dashboard, API key, passkey, an invited viewer', async () => {
  await to('#/dashboard'); await opened('Add a graph'); await page.getByLabel('Title').fill('Room'); await page.getByLabel('Fields').fill('temp'); await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.locator('svg.graph').waitFor(); await shot('8-dashboard');
  await to('#/settings'); const k = section('API keys'); await k.getByLabel('Name').fill('my page'); await k.getByRole('button', { name: 'Add' }).click(); const url = (await page.locator('.once pre').innerText()).trim(); assert.equal((await (await fetch(url + '/devices')).json()).devices.length, 1); await shot('9-settings');
  const cdp = async (p) => { const c = await p.context().newCDPSession(p); await c.send('WebAuthn.enable'); await c.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } }); };
  const local = base.replace('127.0.0.1', 'localhost'); await page.goto('about:blank'); await page.goto(local + '#/settings'); await cdp(page); await page.getByLabel('Your name').fill('Mika'); await page.getByRole('button', { name: 'Make a passkey' }).click(); await page.getByText('My passkeys').waitFor();
  await section('People').getByLabel('Name').fill('Ken'); await section('People').getByRole('button', { name: 'Invite' }).last().click(); const link = (await page.locator('.once pre').innerText()).trim();
  const ken = await open('ja', { viewport: { width: 390, height: 800 } }); await cdp(ken); await ken.goto(link); await ken.getByRole('button', { name: 'パスキーを作る' }).click(); await ken.locator('svg.graph').waitFor(); assert.deepEqual(await ken.locator('nav a').allInnerTexts(), ['ダッシュボード']); await ken.getByRole('button', { name: 'このブラウザーに通知する' }).or(ken.getByText('通知が止められています')).waitFor(); await shot('10-viewer', ken);
  await ken.getByRole('button', { name: 'サインアウト' }).click(); await ken.getByRole('button', { name: 'サインイン' }).click(); await ken.locator('svg.graph').waitFor();
  const me = await open('ja', { storageState: await page.context().storageState(), viewport: { width: 390, height: 800 } }); await me.goto(local + '#/data/climate'); await me.locator('svg.graph').first().waitFor(); await shot('11-phone', me); for (const p of ['connections', 'devices', 'devices/d1', 'automations', 'automations/1', 'notifications', 'settings']) { await to('#/' + p, me); assert.ok(await me.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p); } await shot('12-phone-settings', me);
  assert.deepEqual(errors, []);
});
