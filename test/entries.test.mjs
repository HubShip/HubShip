// A trial (docs/research/entry-variations.ja.md): more ways in for devices, on this machine. A URL for provisioning
// that does not end, a device that comes back by itself, and devices that have no URL of their own and say only a name.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Device, join } from '../clients/js/device.js';
import { install, stopAll, until } from './local.mjs';

let a;
const at = 'namespaces/main', get = async (path) => (await a.call(`${at}/${path}`)).data, put = async (path, body = {}) => { const r = await a.call(`${at}/${path}`, body); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
const say = async (address, message) => { const r = await fetch(address, { method: 'POST', body: JSON.stringify(message) }); return { status: r.status, data: r.ok ? await r.json() : null }; };
const listed = async (name) => (await get('devices')).devices.filter((d) => d.name === name);
const values = async (id, name = 'temp') => (await get(`datasets/${(await get(`devices/${id}`)).dataset}/points?name=${name}`)).points.map((p) => p[1]);
before(async () => { a = await install(8931); await a.owner(); });
after(stopAll);

test('a URL for provisioning that does not end; a device that is listed already is not let in again by default', async () => {
  const j = await put('joining', { many: 2, hours: null }), open = (await get('joining')).keys.find((k) => k.id === j.id);
  assert.deepEqual([open.until, open.mode, open.again, open.left], [null, 'own', false, 2]);
  const one = await join(`${a.base}/${j.key}`, { chip: 'aa:1', name: 'first' });
  assert.ok(one.key); assert.equal((await say(`${a.base}/${one.key}`, { now: { temp: 20 } })).status, 200);
  assert.deepEqual(await join(`${a.base}/${j.key}`, { chip: 'aa:1' }), { wait: 600 }, 'the same chip, and nobody said it may come back');
  assert.equal((await say(`${a.base}/${one.key}`, { now: { temp: 21 } })).status, 200, 'its URL is still the one');
  for (const bad of [{ hours: 0 }, { hours: 24 * 366 }, { mode: 'open' }, { mode: 'name', again: true }, { again: 'yes' }]) assert.equal((await a.call(`${at}/joining`, bad)).status, 400, JSON.stringify(bad));
});

test('a device that was set up anew comes back by itself: the same entry, a new URL, and the old one ends', async () => {
  const j = await put('joining', { many: 1, hours: null, again: true }), first = await join(`${a.base}/${j.key}`, { chip: 'bb:1', name: 'pump' });
  assert.equal((await say(`${a.base}/${first.key}`, { now: { temp: 1 } })).status, 200);
  const second = await join(`${a.base}/${j.key}`, { chip: 'bb:1', name: 'another name' });
  assert.ok(second.key && second.key !== first.key); assert.equal(second.wait, undefined);
  assert.equal((await say(`${a.base}/${first.key}`, { now: { temp: 2 } })).status, 404, 'the old URL');
  assert.equal((await say(`${a.base}/${second.key}`, { now: { temp: 3 } })).status, 200);
  const [d, ...more] = await listed('pump');
  assert.equal(more.length, 0); assert.equal((await listed('another name')).length, 0, 'it is the entry it was'); assert.deepEqual(await values(d.id), [1, 3]);
  assert.ok((await get(`devices/${d.id}`)).events.some((e) => e.type === 'came back'));
  assert.equal(await join(`${a.base}/${j.key}`, { chip: 'bb:2' }), null, 'coming back took no room, and there was room for one');
});

test('devices that say only a name: listed by speaking, by both roads, as many as there is room for', async () => {
  const j = await put('joining', { many: 2, hours: null, mode: 'name', tags: ['shared'] }), shared = `${a.base}/${j.key}`;
  assert.equal((await say(`${shared}/kitchen`, { state: { fw: '1' }, now: { temp: 18 } })).status, 200);
  assert.equal((await say(`${shared}/kitchen`, { now: { temp: 19 } })).status, 200);
  const [kitchen, ...more] = await listed('kitchen');
  assert.equal(more.length, 0); assert.deepEqual([kitchen.entry, kitchen.hasKey, kitchen.tags, kitchen.state], [j.id, false, ['shared'], { fw: '1' }]); assert.deepEqual(await values(kitchen.id), [18, 19]);

  const name = '居間 1', wanted = [], device = new Device(`${a.ws}/${j.key}/${encodeURIComponent(name)}`).onDesired((w) => wanted.push(w)).state({ fw: '2' }).start();
  assert.ok(await until(async () => (await listed(name))[0]?.state?.fw === '2'));
  const [room] = await listed(name); await put('desired', { to: room.id, set: { led: 'on' } });
  assert.ok(await until(() => wanted.some((w) => w.led === 'on'))); assert.equal((await get(`devices/${room.id}`)).connected, true); device.stop();

  assert.equal((await say(`${shared}/garage`, { now: { temp: 1 } })).status, 404, 'no room for a third name');
  assert.equal((await listed('garage')).length, 0); assert.equal((await get('joining')).keys.find((k) => k.id === j.id).left, 0);
  assert.equal((await say(`${shared}/kitchen`, { now: { temp: 20 } })).status, 200, 'the names that are in go on');
  assert.equal((await say(shared, { chip: 'cc:1', name: 'x' })).status, 404, 'nothing is handed out by this URL');
  assert.equal((await say(`${shared}/${'n'.repeat(61)}`, { now: { temp: 1 } })).status, 404); assert.equal((await say(`${shared}/kitchen/more`, { now: { temp: 1 } })).status, 404);
  assert.equal((await fetch(`${shared}/kitchen`)).status, 404, 'only what a device does');

  // One of them is given a URL of its own: from then on it is a device like any other, and the name is free again.
  const own = await put(`devices/${kitchen.id}/key`);
  assert.equal((await say(`${a.base}/${own.key}`, { now: { temp: 21 } })).status, 200); assert.deepEqual([(await get(`devices/${kitchen.id}`)).entry, await values(kitchen.id)], [null, [18, 19, 20, 21]]);

  // The shared URL is closed: nobody speaks through it any more; what was collected stays.
  await put(`joining/${j.id}/remove`);
  assert.equal((await say(`${shared}/${encodeURIComponent(name)}`, { now: { temp: 5 } })).status, 404); assert.equal((await listed(name)).length, 1);
});

test('names are taken only where the people said so, and one waits where they asked to be asked', async () => {
  const own = await put('joining', { many: 5, hours: 1 });
  assert.equal((await say(`${a.base}/${own.key}/kitchen`, { now: { temp: 1 } })).status, 404, 'a URL that hands out URLs takes no names');
  const j = await put('joining', { many: 5, hours: 1, mode: 'name', ask: true });
  assert.deepEqual((await say(`${a.base}/${j.key}/shed`, { now: { temp: 7 } })).data, { wait: 60 });
  const [shed] = await listed('shed'); assert.equal(shed.waiting, true); assert.deepEqual(await values(shed.id), []);
  await put(`devices/${shed.id}/approve`);
  assert.equal((await say(`${a.base}/${j.key}/shed`, { now: { temp: 8 } })).status, 200); assert.deepEqual(await values(shed.id), [8]);
});
