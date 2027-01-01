// What runs by itself, what goes out, and what an AI may do, against the real product on this machine.
//   node --test test/automations.test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { get, post, sleep, start, stopAll, until } from './local.mjs';
let hub, key, other, heard = [], answers = [];
before(async () => {
  hub = await (await start()).open(); key = await hub.key();
  other = createServer(async (q, r) => { let t = ''; for await (const p of q) t += p; heard.push({ url: q.url, headers: q.headers, body: t }); r.statusCode = answers.shift() ?? 200; r.end(); });
  await new Promise((r) => other.listen(0, '127.0.0.1', r)); hub.other = `127.0.0.1:${other.address().port}`;
});
after(() => { stopAll(); other.close(); });
const connect = async (id) => (await post(hub.connect, { id })).data.url, settings = async (id) => (await get(`${key}/devices/${id}`)).data.settings;
const make = async (x) => { const r = await hub.call('automations', x); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data.id; };
const runs = async (id) => (await hub.get(`automations/${id}/runs`)).runs, notices = async () => (await hub.get('notices')).notices.map((n) => n.text);
const record = (channel) => ({ on: 'record', channel }), all = (...x) => ({ all: x.map(([field, op, value]) => ({ field, op, value })) });

test('hot: on by itself, told once, and back to normal', async () => {
  const d = await connect('a:1');
  const hot = await make({ name: 'Hot', when: record('climate'), if: all(['temp', '>', 30]), then: [{ do: 'set', items: { light: 'on' } }, { do: 'notify', text: '{device} is at {temp} degrees', every: 60 }] });
  await make({ name: 'Normal', when: record('climate'), if: all(['temp', '<', 28]), then: [{ do: 'set', items: { light: 'off' } }] });
  assert.equal((await post(`${d}/climate`, { temp: 31 })).data.settings.light, 'on'); // in the answer to the same sending
  await post(`${d}/climate`, { temp: 32 }); await post(`${d}/climate`, { temp: 29 }); assert.equal((await settings('a:1')).light, 'on');
  await post(`${d}/climate`, { temp: 27 }); assert.equal((await settings('a:1')).light, 'off');
  assert.deepEqual(await notices(), ['a:1 is at 31 degrees']);
  const h = await runs(hot); assert.deepEqual(h.map((r) => r.what), ['check', 'same', 'ran']); assert.deepEqual([h[0].field, h[0].value, h[0].op, h[0].wanted], ['temp', 29, '>', 30]);
  await post(`${d}/climate`, [{ time: new Date(Date.now() - 3 * 86400_000).toISOString(), data: { temp: 35 } }]); assert.equal((await settings('a:1')).light, 'off'); assert.equal((await runs(hot))[0].what, 'old');
});
test('"for some time", and "none came": by the clock', async () => {
  const d = await connect('a:2');
  const open = await make({ name: 'Door', when: record('door'), if: { ...all(['open', '=', 'yes']), for: 0.05 }, then: [{ do: 'notify', text: 'The door is open' }] });
  await make({ name: 'Dark', when: record('motion'), if: { none: 0.05 }, then: [{ do: 'set', items: { light: 'off' } }] });
  await make({ name: 'Bright', when: record('motion'), then: [{ do: 'set', items: { light: 'on' } }] });
  await post(`${d}/door`, { open: 'yes' }); await post(`${d}/door`, { open: 'no' }); await sleep(4500); assert.ok(!(await notices()).includes('The door is open')); assert.equal((await runs(open))[0].what, 'check');
  await post(`${d}/door`, { open: 'yes' }); await until(async () => (await notices()).includes('The door is open')); await post(`${d}/door`, { open: 'yes' }); await sleep(3500); assert.equal((await notices()).filter((n) => n === 'The door is open').length, 1);
  await post(`${d}/motion`, {}); assert.equal((await settings('a:2')).light, 'on'); await sleep(1500); await post(`${d}/motion`, {}); await sleep(1700); assert.equal((await settings('a:2')).light, 'on'); await until(async () => (await settings('a:2')).light === 'off');
});
test('a button turns over, another device moves, the newly registered get their first settings', async () => {
  const button = await connect('a:3'); await connect('a:4'); const id = (await get(`${key}/devices/a:4`)).data.id;
  await make({ name: 'Button', when: record('button'), then: [{ do: 'set', to: id, items: { light: { opposite: true } } }, { do: 'command', to: id, name: 'beep', timeout: 30 }] });
  await make({ name: 'New', when: { on: 'registered' }, then: [{ do: 'set', items: { interval: 60 } }] });
  await post(`${button}/button`, { press: 'short' }); assert.equal((await settings('a:4')).light, 'on'); await post(`${button}/button`, { press: 'short' }); assert.equal((await settings('a:4')).light, 'off');
  const r = (await post(hub.connect, { id: 'a:5' })).data; assert.deepEqual(r.settings, { interval: 60 }); // already in the first answer
});
test('a device that stopped coming is told of once, and anew after it came back', async () => {
  const d = await connect('a:6'); const tell = async () => (await notices()).filter((n) => n === 'Nothing from a:6').length;
  await make({ name: 'Stopped', when: { on: 'stopped', minutes: 0.05, of: (await get(`${key}/devices/a:6`)).data.id }, then: [{ do: 'notify', text: 'Nothing from {device}' }] });
  await until(async () => (await tell()) === 1); await sleep(4000); assert.equal(await tell(), 1); await post(`${d}/x`, { a: 1 }); await until(async () => (await tell()) === 2);
});
test('a Webhook, a call to the outside with a secret, and trying again', async () => {
  await connect('a:7'); const id = (await get(`${key}/devices/a:7`)).data.id, call = { name: 'Build', when: { on: 'webhook' }, if: all(['build.status', '=', 'failure']), then: [{ do: 'set', to: id, items: { color: 'red' } }, { do: 'call', url: `http://${hub.other}/hook/{secret.slack}`, body: { text: 'Build of {name}: "{build.status}"' } }] };
  assert.equal((await hub.call('automations', call)).status, 400); await hub.call('hosts', { host: hub.other }); await hub.call('secrets', { name: 'slack', value: 'T/abc' });
  const a = await make(call), url = `${hub.origin}/${(await hub.get('automations')).automations.find((x) => x.id === a).url}`; answers = [503, 200];
  await post(url, { build: { status: 'success' } }); assert.equal((await settings('a:7')).color, undefined);
  assert.deepEqual((await post(url, { name: '{secret.slack}', build: { status: 'failure' } })).data, { ok: true }); assert.equal((await settings('a:7')).color, 'red');
  await until(() => heard.length === 2, 40); assert.equal(heard[0].url, '/hook/T/abc'); assert.deepEqual(JSON.parse(heard[0].body), { text: 'Build of {secret slack}: "failure"' }); assert.equal(heard[0].headers['idempotency-key'], heard[1].headers['idempotency-key']);
  await until(async () => (await runs(a))[0].what === 'called'); assert.ok(!JSON.stringify([await runs(a), await hub.get('settings')]).includes('T/abc'));
});
test('summaries, deleting old records, and a circle', async () => {
  const { zone } = await hub.get('state'); await hub.call('options', { zone: 'UTC' }); // the days below are days in UTC
  const d = await connect('a:8'), at = (days, h = 12) => { const t = new Date(Date.now() - days * 86400_000); t.setUTCHours(h, 0, 0, 0); return t.toISOString(); };
  await post(`${d}/room`, [{ time: at(1, 10), data: { temp: 10, note: 'x' } }, { time: at(1, 11), data: { temp: 20 } }, { time: at(400), data: { temp: 5 } }]);
  const s = await make({ name: 'Daily', when: { on: 'time', at: '00:00' }, then: [{ do: 'sum', channel: 'room', every: 'day', fields: ['temp'], how: ['avg', 'max', 'min'], into: 'room_daily' }] });
  await hub.call(`automations/${s}/run`, {}); await hub.call(`automations/${s}/run`, {});
  const r = (await get(`${key}/channels/room_daily?hours=72`)).data.records; assert.equal(r.length, 1); assert.deepEqual(r[0].data, { temp_avg: 15, temp_max: 20, temp_min: 10 }); assert.match(r[0].time, /T00:00:00/);
  const old = await make({ name: 'Old', when: { on: 'time', at: '03:00' }, then: [{ do: 'delete', channel: 'room', days: 365 }] }); await hub.call(`automations/${old}/run`, {});
  await until(async () => (await get(`${key}/channels/room?hours=20000`)).data.records.length === 2);
  const c = await make({ name: 'Circle', when: record('circle'), then: [{ do: 'write', channel: 'circle', data: { n: '{n}' } }] }); await post(`${hub.shared}/circle`, { n: 1 }); assert.ok((await runs(c)).some((r) => r.what === 'circle'));
  await hub.call('options', { zone });
});
test('by hand only holds for Automations too; what cannot be understood is refused', async () => {
  const d = await connect('a:9'), id = (await get(`${key}/devices/a:9`)).data.id; await hub.call(`devices/${id}`, { manual: { settings: ['lock'], commands: [] } });
  const a = await make({ name: 'Lock', when: record('lock'), then: [{ do: 'set', items: { lock: 'open' } }] }); await post(`${d}/lock`, {}); assert.equal((await settings('a:9')).lock, undefined); assert.match((await runs(a))[0].did[0].error, /by hand only/);
  for (const bad of [{ when: {}, then: [] }, { when: record('x'), then: [{ do: 'fly' }] }, { when: record('x'), if: { above: 3 }, then: [{ do: 'notify', text: 'a' }] }, { when: { on: 'time', at: '25:00' }, then: [{ do: 'notify', text: 'a' }] }, { when: { on: 'webhook' }, then: [{ do: 'set', items: { a: 1 } }] }]) assert.equal((await hub.call('automations', { name: 'x', ...bad })).status, 400, JSON.stringify(bad));
});
test('what is done on arrival', async () => {
  await post(`${hub.shared}/raw`, { t: 50 }); await hub.call('channels/raw', { process: [{ do: 'drop', if: { field: 't', op: '>', value: 200 } }, { do: 'calc', field: 'c', is: '(t - 32) / 1.8' }, { do: 'remove', field: 't' }, { do: 'channel', to: 'cold', if: { field: 'c', op: '<', value: 0 } }] });
  for (const t of [212, 68, 14]) await post(`${hub.shared}/raw`, { t }); const r = async (c) => (await get(`${key}/channels/${c}?hours=1`)).data.records.map((x) => x.data);
  assert.deepEqual(await r('raw'), [{ t: 50 }, { c: 20 }]); assert.deepEqual(await r('cold'), [{ c: -10 }]);
});
test('an AI looks, drafts, and asks', async () => {
  const ai = await hub.key('ai-look', 'Claude'), say = async (method, params = {}) => (await post(ai, { jsonrpc: '2.0', id: 1, method, params })).data.result, use = async (name, args) => { const r = await say('tools/call', { name, arguments: args }); return { bad: r.isError, x: r.isError ? r.content[0].text : JSON.parse(r.content[0].text) }; };
  assert.equal((await say('initialize', { protocolVersion: '2025-11-25' })).protocolVersion, '2025-11-25'); assert.ok((await say('tools/list')).tools.length >= 4);
  assert.ok((await use('look', { path: 'channels/climate?hours=24&where=temp>30' })).x.records.length >= 1); assert.ok((await use('look', { path: 'devices' })).x.devices.length); assert.ok((await use('look', { path: 'settings' })).bad);
  const r = await use('set', { to: 'a:1', set: { light: 'on' }, why: 'It is dark' }); assert.ok(r.x.asked); assert.equal((await settings('a:1')).light, 'off');
  await hub.call(`asks/${r.x.asked}`, { yes: true }); assert.equal((await settings('a:1')).light, 'on'); assert.equal((await hub.call(`asks/${r.x.asked}`, { yes: true })).status, 404);
  const p = await use('propose_automation', { automation: { name: 'From AI', when: record('climate'), then: [{ do: 'notify', text: 'x' }] }, why: 'You asked' }), n = (await hub.get('automations')).automations.length; await hub.call(`asks/${p.x.asked}`, { yes: true }); assert.equal((await hub.get('automations')).automations.length, n + 1);
  assert.equal((await post(`${ai}/settings`, { to: 'a:1', set: { light: 'off' } })).status, 403);
});
test('values read before the check: of several devices together, of a setting, too old, and none', async () => {
  const one = await connect('r:1'), two = await connect('r:2'), home = await connect('r:home'); await connect('r:fan'); const d = async (id) => (await get(`${key}/devices/${id}`)).data.id, ids = [await d('r:1'), await d('r:2')];
  for (const x of ids) await hub.call(`devices/${x}`, { tags: ['r house'] }); const fan = await d('r:fan'), away = await d('r:home'), of = { tag: 'r house' }, hottest = { name: 'いちばん暑い', channel: 'heat', field: 'temp', of, how: 'max' };
  await make({ name: 'R hot', when: record('heat'), read: [hottest], if: all(['いちばん暑い', '>', 32]), then: [{ do: 'set', to: fan, items: { fan: 'on', at: '{いちばん暑い}' } }] }); const cool = await make({ name: 'R cool', when: record('heat'), read: [hottest], if: all(['いちばん暑い', '<', 30]), then: [{ do: 'set', to: fan, items: { fan: 'off' } }] });
  await post(`${one}/heat`, { temp: 35 }); await post(`${two}/heat`, { temp: 20 }); assert.deepEqual({ ...(await settings('r:fan')), interval: 0 }, { fan: 'on', at: 35, interval: 0 }); assert.deepEqual([(await runs(cool))[0].field, (await runs(cool))[0].value], ['いちばん暑い', 35]);
  await post(`${one}/heat`, { other: 1 }); assert.equal((await settings('r:fan')).fan, 'on', 'the newest that has the field'); await post(`${one}/heat`, { temp: 29 }); assert.equal((await settings('r:fan')).fan, 'off'); assert.deepEqual((await runs(cool))[0].read, { 'いちばん暑い': 29 });
  await make({ name: 'R away', when: record('r_motion'), read: [{ name: 'away', setting: 'away', of: away }], if: all(['away', '=', true]), then: [{ do: 'notify', text: 'moved, away {away}' }] }); await post(`${one}/r_motion`, {}); await hub.call(`devices/${away}/settings`, { set: { away: true } }); await post(`${one}/r_motion`, {}); assert.equal((await notices()).filter((n) => n === 'moved, away true').length, 1); assert.ok(home);
  const all6 = ['max', 'min', 'avg', 'sum', 'count', 'last'], many = await make({ name: 'R all', when: record('r_go'), read: [...all6.map((how) => ({ name: how, channel: 'heat', field: 'temp', of, how })), ...['today', 'hour'].map((period) => ({ name: period, channel: 'heat', field: 'temp', of, period, how: 'count' })), { name: 'none', channel: 'nowhere', field: 'x', how: 'sum' }], then: [{ do: 'write', channel: 'r_sum', data: { total: '{sum}', text: 'sum {sum}, {none}' } }, { do: 'set', to: fan, items: { total: '{none}' } }] });
  await post(`${hub.shared}/r_go`, {}); const r = (await runs(many))[0]; assert.deepEqual({ ...r.read, today: undefined }, { max: 29, min: 20, avg: 24.5, sum: 49, count: 2, last: 29, today: undefined, hour: 3 }); assert.deepEqual((await get(`${key}/channels/r_sum?hours=1`)).data.records[0].data, { total: 49, text: 'sum 49, –' });
  assert.equal(r.what, 'failed'); assert.match(r.did[1].error, /none: there is no value/); assert.equal((await settings('r:fan')).total, undefined);
  for (const read of [[{ name: 'a b', channel: 'x', field: 'y' }], [{ name: 'a', channel: 'x' }], [{ name: 'a', setting: 's' }, { name: 'a', setting: 's' }], [{ name: 'a', channel: 'x', field: 'y', within: 5, period: 'today' }], [{ name: 'a', setting: 's', how: 'x' }]]) assert.equal((await hub.call('automations', { name: 'x', when: record('x'), read, then: [{ do: 'notify', text: 'a' }] })).status, 400, JSON.stringify(read));
});
