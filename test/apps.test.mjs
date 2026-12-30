// Keys for programs of the owner's own: one Namespace, look or use, so many requests a day.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { install, stopAll } from './local.mjs';

let a, room, lamp, other;
const as = (key) => async (path, body) => {
  const r = await fetch(`${a.base}/${key}/${path}`, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), text = await r.text();
  let data = text; try { data = JSON.parse(text); } catch { /* not found is plain text */ }
  return { status: r.status, data, headers: r.headers };
};
before(async () => {
  a = await install(8907); await a.owner();
  room = `namespaces/${(await a.call('namespaces', { name: 'Room' })).data.id}`;
  lamp = (await a.call(`${room}/devices`, { name: 'lamp', tags: ['light'] })).data; other = (await a.call('namespaces/main/devices', { name: 'elsewhere' })).data;
  await fetch(`${a.base}/${lamp.key}`, { method: 'POST', body: JSON.stringify({ state: { led: 'off' }, now: { temp: 20 } }) });
});
after(stopAll);

test('a key that looks: its Namespace, and nothing else', async () => {
  assert.equal((await a.call(`${room}/apps`, { name: 'x', can: 'everything' })).status, 400);
  const made = (await a.call(`${room}/apps`, { name: 'wall display' })).data, app = as(made.key), list = await app('devices');
  assert.deepEqual([list.status, list.data.devices.map((d) => [d.name, d.state]), list.headers.get('Access-Control-Allow-Origin')], [200, [['lamp', { led: 'off' }]], '*']);
  assert.deepEqual((await app(`datasets/${list.data.devices[0].dataset}/points?name=temp`)).data.points.map((p) => p[1]), [20]);
  assert.equal((await app(`devices/${other.id}`)).status, 404, 'a device of another Namespace is not there');
  assert.equal((await app('desired', { to: 'all', set: { led: 'on' } })).status, 403, 'it looks; it does not act');
  // What only people do is not there at all, whatever the key can do.
  for (const [path, body] of [['devices', { name: 'new' }], [`devices/${lamp.id}/remove`, {}], [`devices/${lamp.id}/key`, {}], [`devices/${lamp.id}/try`, {}], ['flows', undefined], ['events', undefined], ['joining', undefined], ['apps', undefined], ['apps', { name: 'x' }], ['export', undefined], ['state', undefined]]) assert.equal((await app(path, body)).status, 404, path);
  // The key is no door: not to the screen, and not as a device. By itself it reads the place, with or without a slash after it.
  const bare = await fetch(`${a.base}/${made.key}`), slash = await fetch(`${a.base}/${made.key}/`); assert.deepEqual([bare.status, slash.status, (await bare.json()).devices, (await slash.json()).devices], [200, 200, 1, 1]); assert.equal((await fetch(`${a.base}/${made.key}`, { method: 'POST', body: '{}' })).status, 404);
  assert.equal((await as(lamp.key)('devices')).status, 404, "a device's key does not look around");
  assert.equal((await as(made.key.slice(0, -2) + (made.key.endsWith('AA') ? 'BB' : 'AA'))('devices')).status, 404, 'a made-up key');
  const pre = await fetch(`${a.base}/${made.key}/commands`, { method: 'OPTIONS' });
  assert.deepEqual([pre.status, pre.headers.get('Access-Control-Allow-Methods')], [204, 'GET, POST']);
});
test('a key that uses, so many times a day; with a new key the old one is dead; removed, it is nothing', async () => {
  const made = (await a.call(`${room}/apps`, { name: 'button', can: 'use', perDay: 3 })).data, app = as(made.key);
  const reader = as((await a.call(`${room}/apps`, { name: 'reader' })).data.key);
  assert.equal((await app('desired', { to: ['light'], set: { led: 'on' } })).status, 200); assert.equal((await app('commands', { to: lamp.id, name: 'blink' })).status, 200); assert.equal((await app('progress?to=all')).data.of, 1);
  const over = await app('commands', { to: lamp.id, name: 'blink' });
  assert.equal(over.status, 429); assert.ok(Number(over.headers.get('Retry-After')) > 0 && Number(over.headers.get('Retry-After')) <= 86400);
  const view = (await a.call(`${room}/devices/${lamp.id}`)).data; assert.deepEqual([view.desired, view.commands.length, view.commands[0].by], [{ led: 'on' }, 1, made.id]);
  // A program sees what is so, and not who made it so.
  const [one, said, all, single] = [await reader(`devices/${lamp.id}`), await reader('desired'), await reader('commands'), await reader(`commands/${view.commands[0].id}`)].map((r) => r.data);
  assert.deepEqual([one.state, one.desired, one.commands[0].name, said.said[0].key, all.commands[0].of, single.devices[0].name], [{ led: 'off' }, { led: 'on' }, 'blink', 'led', 1, 'lamp']);
  assert.ok(!/"by"|"events"/.test(JSON.stringify([one, said, all, single])) && view.events.length, 'who did what stays with the people');
  const listed = (await a.call(`${room}/apps`)).data.apps.find((x) => x.id === made.id);
  assert.deepEqual([listed.name, listed.can, listed.perDay, listed.usedToday, listed.hasKey, 'key' in listed], ['button', 'use', 3, 3, true, false]);
  const { key } = (await a.call(`${room}/apps/${made.id}/key`, {})).data; assert.equal((await app('devices')).status, 404); assert.equal((await as(key)('devices')).status, 200);
  await a.call(`${room}/apps/${made.id}/remove`, {}); assert.equal((await as(key)('devices')).status, 404);
});
test('a key that uses does not touch Workflows or what spreads little by little, nor take back what only a person may do', async () => {
  const app = as((await a.call(`${room}/apps`, { name: 'panel', can: 'use' })).data.key);
  const flow = await a.call(`${room}/flows`, { name: 'by hand', when: { hand: true }, steps: [{ notify: { text: 'x' } }] }); assert.equal(flow.status, 200, JSON.stringify(flow.data));
  const got = [(await app(`flows/${flow.data.id}/start`, {})).status, (await app(`flows/${flow.data.id}/answer`, { run: 'x', yes: true })).status, (await app('rollouts/r1/stop', {})).status];
  assert.deepEqual(got, [404, 404, 404], 'as every path that is not for a program'); assert.equal((await a.call(`${room}/flows/${flow.data.id}`)).data.runs?.length ?? 0, 0, 'and nothing began');
  assert.equal((await a.call(`${room}/desired`, { to: ['light'], set: { lock: 'shut' } })).status, 200); assert.equal((await a.call(`${room}/guards`, { to: ['light'], name: 'lock' })).status, 200);
  assert.equal((await app('desired/unsay', { to: ['light'], key: 'lock' })).status, 403, 'taking it back moves the thing, too');
  assert.equal((await a.call(`${room}/devices/${lamp.id}`)).data.desired.lock, 'shut'); assert.equal((await a.call(`${room}/desired/unsay`, { to: ['light'], key: 'lock' })).status, 200, 'a person may');
});
