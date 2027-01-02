// What can be moved (the device says it, a person corrects it), the same on the dashboard, and who may do what there,
// against the real product on this machine.
//   node --test test/controls.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { get, passkey, post, start, stopAll, until } from './local.mjs';
let hub, key; after(stopAll);
before(async () => { hub = await (await start()).open(); key = await hub.key(); });
const connect = async (id) => (await post(hub.connect, { id })).data.url, view = async (id) => (await get(`${key}/devices/${id}`)).data;
const LAMP = { settings: { light: { type: 'switch' }, level: { type: 'number', min: 0, max: 100, step: 5, unit: '%' }, mode: { values: ['auto', 'cool', 3] }, name: {} }, commands: { beep: {}, turn: { label: 'Turn it', confirm: true, args: { to: { min: 0, max: 180 } } } } };
const SEEN = { settings: { light: { type: 'switch' }, level: { type: 'number', min: 0, max: 100, step: 5, unit: '%' }, mode: { type: 'choice', values: ['auto', 'cool', 3] }, name: { type: 'text' } }, commands: { beep: {}, turn: { args: { to: { type: 'number', min: 0, max: 180 } }, label: 'Turn it', confirm: true } } };

test('the device says what can be moved: with a request or on the line; what cannot be read is passed over', async () => {
  const d = await connect('c:1'); assert.deepEqual((await view('c:1')).controls, { settings: {}, commands: {} }); // nothing was said, and everything works by name
  assert.equal((await post(d, { controls: LAMP })).status, 200); assert.deepEqual((await view('c:1')).controls, SEEN);
  const ws = new WebSocket(d.replace('http', 'ws')); await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ controls: { settings: { light: { type: 'switch', on: 1, off: 0, extra: 5 }, level: { min: 5, max: 5 }, odd: { type: 'dial' }, none: 3, empty: { values: [] } }, commands: { beep: null, go: {} } } }));
  await until(async () => (await view('c:1')).controls.commands.go); assert.deepEqual((await view('c:1')).controls, { settings: { light: { type: 'switch', on: 1, off: 0 } }, commands: { go: {} } }); ws.close(); // as a whole
  for (const bad of [5, [1], 'x']) assert.equal((await post(d, { controls: bad })).status, 400, JSON.stringify(bad));
  await post(d, { controls: {} }); assert.deepEqual((await view('c:1')).controls, { settings: {}, commands: {} });
});
test('what a person writes counts for the same name; null hides it; a mistake is told', async () => {
  const d = await connect('c:2'), id = (await view('c:2')).id; await post(d, { controls: LAMP });
  assert.equal((await hub.call(`devices/${id}`, { controls: { settings: { light: { type: 'switch', label: 'Lamp', on: true, off: false }, name: null, fan: { min: 1, max: 3 } }, commands: { beep: null } } })).status, 200);
  const c = (await view('c:2')).controls; assert.deepEqual(c.settings, { level: SEEN.settings.level, mode: SEEN.settings.mode, light: { type: 'switch', on: true, off: false, label: 'Lamp' }, fan: { type: 'number', min: 1, max: 3 } }); assert.deepEqual(Object.keys(c.commands), ['turn']);
  const all = (await hub.get(`devices/${id}`)).controls; assert.deepEqual(all.settings.name, { hidden: true, own: true }); assert.equal(all.settings.fan.own, true); assert.equal(all.settings.level.own, undefined);
  await post(d, { controls: { settings: { light: {} } } }); assert.equal((await view('c:2')).controls.settings.light.label, 'Lamp'); // the device says it anew: still
  for (const bad of [{ settings: { x: { min: 3, max: 1 } } }, { settings: { x: { type: 'dial' } } }, { commands: { x: 5 } }, 5]) assert.equal((await hub.call(`devices/${id}`, { controls: bad })).status, 400, JSON.stringify(bad));
  await hub.call(`devices/${id}`, { name: 'Two' }); assert.equal((await view('c:2')).controls.settings.light.label, 'Lamp');
});
test('on the dashboard: the value, whether it is so, and only values that fit', async () => {
  const a = await connect('c:3'), b = await connect('c:4'), ids = [(await view('c:3')).id, (await view('c:4')).id]; for (const u of [a, b]) await post(u, { controls: LAMP }); for (const i of ids) await hub.call(`devices/${i}`, { tags: ['hall'] });
  for (const control of [{ to: ids[0], kind: 'settings', name: 'light' }, { to: { tag: 'hall' }, kind: 'settings', name: 'level' }, { to: { tag: 'hall' }, kind: 'commands', name: 'turn' }, { to: ids[0], kind: 'settings', name: 'nowhere' }]) assert.equal((await hub.call('cards', { control })).status, 200);
  assert.equal((await hub.call('cards', { control: { to: ids[0], kind: 'other', name: 'x' } })).status, 400);
  const cards = async () => (await hub.get('cards')).cards, [light, level, turn, none] = await cards(), now = async (c) => (await cards()).find((x) => x.id === c.id), move = (c, x) => hub.call(`cards/${c.id}/move`, x);
  assert.deepEqual([light.part, light.value, light.waiting, none.part, turn.last], [{ type: 'switch' }, null, 0, null, null]);
  assert.equal((await move(light, { value: 'on' })).status, 200); assert.deepEqual((await get(a)).data.settings, { light: 'on' }); assert.equal((await now(light)).waiting, 0); // a device that does not say how it is, is not waited for
  await post(a, { state: { light: 'off' } }); assert.equal((await now(light)).waiting, 1); await post(a, { state: { light: 'on' } }); assert.equal((await now(light)).waiting, 0);
  for (const [c, x] of [[light, { value: 'half' }], [light, {}], [level, { value: 101 }], [level, { value: '5' }], [turn, { args: { to: 181 } }]]) assert.equal((await move(c, x)).status, 400, JSON.stringify(x)); assert.equal((await move(none, { value: 1 })).status, 404); assert.equal((await hub.call('cards/999/move', { value: 1 })).status, 404);
  await move(level, { value: 40 }); assert.deepEqual([(await get(a)).data.settings.level, (await get(b)).data.settings.level], [40, 40]); assert.deepEqual([(await now(level)).value, (await now(level)).mixed], [40, false]);
  await post(b, { change: { level: 10 } }); assert.deepEqual([(await now(level)).value, (await now(level)).mixed], [null, true]);
  await move(turn, { args: { to: 90 } }); const [c] = (await get(a)).data.commands; assert.deepEqual([c.name, c.args], ['turn', { to: 90 }]); assert.deepEqual((await now(turn)).last.results, [null, null]); await post(a, { done: [{ id: c.id, ok: true }] }); assert.deepEqual((await now(turn)).last.results.sort(), ['succeeded', null].sort());
});
test('three roles: looking, moving what is on the dashboard, everything; an alert can be looked after', async () => {
  const rise = (v) => post(`${hub.shared}/tank`, { level: v }); await rise(1);
  assert.equal((await hub.call('automations', { name: 'Full', when: { on: 'state', channel: 'tank' }, if: { all: [{ field: 'level', op: '>', value: 5 }] }, then: [{ do: 'notify', text: 'full' }] })).status, 200); await rise(9); await until(async () => (await hub.get('home')).going.length);
  await hub.call('cards', { alerts: {} }); await hub.call('cards', { title: 'Hall', alerts: { of: [1] } }); const all = (await hub.get('cards')).cards, [board, few] = all.filter((c) => c.alerts), light = all.find((c) => c.control?.name === 'light'), g = board.going[0]; assert.deepEqual([board.going.length, g.name, few.going.length, g.taken], [1, 'Full', 1, undefined]);
  const made = async (b, more = {}) => assert.equal((await b.call('passkey/finish', { ...more, ...passkey().create((await b.call('passkey/start', more)).data, hub.origin) })).status, 200); await made(hub, { name: 'Mika' });
  const come = async (name, role) => { const b = hub.browser(); await made(b, { code: (await hub.call('people', { name, role })).data.code }); return b; }, ken = await come('Ken', 'viewer'), rei = await come('Rei', 'operator'); assert.equal((await hub.call('people', { name: 'x', role: 'boss' })).status, 400); assert.equal((await rei.get('state')).me.role, 'operator');
  for (const b of [ken, rei]) { assert.equal((await b.get('cards')).cards.length, all.length); for (const p of ['devices', 'settings', 'channels', 'home', 'automations', 'devices/d3', 'reports']) assert.equal((await b.call(p)).status, 403, p); for (const [p, x] of [['cards', { alerts: {} }], [`cards/${light.id}/remove`, {}], ['devices/d3/settings', { set: { light: 'off' } }], ['automations/1/take', { key: g.key, on: true }], ['people/role', { id: 1, role: 'viewer' }]]) assert.equal((await b.call(p, x)).status, 403, p); }
  assert.equal((await ken.call(`cards/${light.id}/move`, { value: 'off' })).status, 403); assert.equal((await ken.call(`cards/${board.id}/take`, { id: g.id, key: g.key, on: true })).status, 403); assert.equal((await rei.call(`cards/${light.id}/move`, { value: 'off' })).status, 200);

  const heard = [], page = new WebSocket(`${hub.console}api/live`.replace('http', 'ws'), { origin: hub.origin, headers: { Cookie: ken.cookie() } }); page.on('message', (m) => String(m) !== 'pong' && heard.push(JSON.parse(m))); await new Promise((r) => page.on('open', r));
  assert.equal((await rei.call(`cards/${few.id}/take`, { id: g.id, key: g.key, on: true })).status, 200); assert.equal((await ken.get('cards')).cards.find((c) => c.id === board.id).going[0].taken.who, 'Rei'); assert.equal((await hub.get('home')).going[0].going[0].taken.who, 'Rei');
  await until(() => heard.some((m) => m.cards)); assert.ok(heard.every((m) => !('device' in m) && !('going' in m)), JSON.stringify(heard)); // that something moved, and not what
  await rei.call(`cards/${few.id}/take`, { id: g.id, key: g.key, on: false }); assert.equal((await hub.get('home')).going[0].going[0].taken, undefined); await rei.call(`cards/${few.id}/take`, { id: g.id, key: g.key, on: true });
  await rise(10); await hub.call('automations/1/run', {}); assert.equal((await hub.get('home')).going[0].going[0].taken.who, 'Rei'); // it goes on
  await rise(1); await until(async () => !(await ken.get('cards')).cards.find((c) => c.id === board.id).going.length); assert.equal((await rei.call(`cards/${few.id}/take`, { id: g.id, key: g.key, on: true })).status, 404);
  await rise(9); await until(async () => (await ken.get('cards')).cards.find((c) => c.id === board.id).going.length); assert.equal((await hub.get('home')).going[0].going[0].taken, undefined); // the next one begins anew
  assert.deepEqual((await hub.get(`automations/${g.id}/runs`)).runs.reverse().map((x) => x.what).filter((x) => ['taken', 'left'].includes(x)), ['taken', 'left', 'taken']);

  const { people } = await hub.get('settings'), id = (n) => people.find((p) => p.name === n).id, gone = new Promise((r) => page.on('close', r)); await hub.call('people/role', { id: id('Ken'), role: 'operator' }); assert.equal(await gone, 4003); // the page begins again, and reads who it is
  assert.equal((await ken.get('state')).me.role, 'operator'); assert.equal((await ken.call(`cards/${light.id}/move`, { value: 'on' })).status, 200); assert.equal((await hub.call('people/role', { id: id('Mika'), role: 'viewer' })).status, 409);
  await hub.call('people/role', { id: id('Rei'), role: 'admin' }); assert.equal((await rei.call('devices')).status, 200); await hub.call('people/role', { id: id('Mika'), role: 'viewer' }); assert.equal((await hub.call('devices')).status, 403);
  const out = (await rei.call('export')).data; assert.ok(out.includes('"panel"') && out.includes('Lamp'));
});
