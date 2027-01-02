// The protocol as the guide tells it (docs/guide/protocol.md, docs/guide/app.md), against the real product on this machine.
//   node --test test/protocol.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { get, post, sleep, start, stopAll, until } from './local.mjs';

let hub, key;
before(async () => { hub = await (await start()).open(); await hub.call('options', { zone: 'Asia/Tokyo' }); key = await hub.key(); });
after(stopAll);
const connect = async (id, more) => (await post(hub.connect, { id, ...more })).data;
const records = async (channel, q = 'hours=24') => (await get(`${key}/channels/${channel}?${q}`)).data.records;
const line = async (url) => { const ws = new WebSocket(url.replace('http', 'ws')), got = []; ws.on('message', (m) => got.push(String(m) === 'pong' ? 'pong' : JSON.parse(m))); await new Promise((r, no) => { ws.on('open', r); ws.on('error', no); }); return { ws, got, say: (x) => ws.send(typeof x === 'string' ? x : JSON.stringify(x)), next: (f) => until(() => got.find(f)) }; };

test('a wrong URL under one of the paths gets the same answer, whatever is wrong with it', async () => {
  const other = (u) => u.slice(0, -1) + (u.endsWith('A') ? 'B' : 'A'), token = (u) => u.split('/')[4];
  const wrong = [`${hub.origin}/device/`, `${hub.origin}/device/login`, `${hub.origin}/device/${'c'.padEnd(45, 'x')}`, other(hub.connect), `${hub.shared}/a/b`, hub.console + 'nothing', `${hub.origin}/api/${token(hub.connect)}`, `${hub.origin}/console/${token(hub.shared)}/climate`, `${hub.origin}/device/${token(hub.console)}/`];
  for (const u of wrong) for (const method of ['GET', 'POST']) { const r = await fetch(u, { method, redirect: 'manual', ...(method === 'POST' ? { body: '{}' } : {}) }); assert.equal(r.status, 404, `${method} ${u}`); assert.equal(await r.text(), '{"error":"not found"}'); }
});
test('sending once is enough, and two in the same millisecond are both kept', async () => {
  const all = await Promise.all([1, 2, 3, 4, 5].map((n) => post(`${hub.shared}/climate`, { temp: 20 + n })));
  assert.ok(all.every((r) => r.status === 200)); assert.equal(JSON.stringify(all[0].data), '{}'); // the shared URL hands nothing over
  const r = await records('climate'); assert.equal(r.length, 5); assert.equal(new Set(r.map((x) => x.time)).size, 5); assert.equal(r[0].device, null); assert.match(r[0].time, /\+09:00$/);
});
test('what is not a record is refused', async () => {
  for (const b of ['nothing', '5', 'null', '[1]', '[{"data":1}]', '[{"time":"soon","data":{}}]', '[{"time":"2027-02-31T00:00:00Z","data":{}}]']) assert.equal((await post(`${hub.shared}/climate`, b)).status, 400, b);
});
test('connecting: the same identifier is the same device, and only the newest URL works', async () => {
  const a = await connect('aa:01', { model: 'm', version: '1' }), b = await connect('aa:01', { model: 'm', version: '2' });
  assert.notEqual(a.url, b.url); assert.deepEqual([a.settings, a.commands], [{}, []]); assert.ok(Date.parse(a.expires) - Date.now() > 6.9 * 86400_000);
  assert.equal((await post(`${a.url}/climate`, { temp: 1 })).status, 404); assert.equal((await post(`${b.url}/climate`, { temp: 1 })).status, 200);
  const l = (await get(`${key}/devices`)).data.devices.filter((d) => d.identifier === 'aa:01'); assert.equal(l.length, 1); assert.equal(l[0].version, '2');
});
test('with a time: offsets, none, seconds; and the same time replaces', async () => {
  const d = await connect('aa:02'), id = (await get(`${key}/devices/aa:02`)).data.id, now = Date.now(), at = (ms) => new Date(now - ms).toISOString(), local = (ms) => new Date(now - ms + 9 * 3600_000).toISOString();
  const r = await post(`${d.url}/times`, [{ time: at(1000), data: { n: 1 } }, { time: local(2000).replace('Z', '+09:00'), data: { n: 2 } }, { time: local(3000).replace('Z', '+0900'), data: { n: 3 } }, { time: local(4000).replace('Z', ''), data: { n: 4 } }, { time: Math.floor(now / 1000) - 5, data: { n: 5 } }]);
  assert.equal(r.status, 200); assert.equal(r.data.zone, 'Asia/Tokyo'); // it was read in this zone, and is told so
  const ms = Object.fromEntries((await records('times')).map((x) => [x.data.n, Date.parse(x.time)])); assert.deepEqual([1, 2, 3, 4].map((n) => now - ms[n]), [1000, 2000, 3000, 4000]); assert.ok(Math.abs(now - ms[5] - 5000) < 1000);
  await post(`${d.url}/times`, [{ time: at(1000), data: { m: 9 } }]);
  const again = await records('times'); assert.equal(again.length, 5); assert.deepEqual(again.at(-1), { time: again.at(-1).time, device: id, data: { m: 9 } }); // as a whole
});
test('settings as a whole, changes, and the present state', async () => {
  const d = await connect('aa:03');
  await post(`${key}/settings`, { to: 'aa:03', set: { light: 'on', interval: 60 } });
  assert.deepEqual((await get(d.url)).data.settings, { light: 'on', interval: 60 });
  const r = await post(d.url, { change: { light: 'off' } }); assert.deepEqual(r.data.settings, { light: 'off', interval: 60 });
  await post(d.url, { state: { light: 'off', interval: 30 } });
  const v = (await get(`${key}/devices/aa:03`)).data; assert.deepEqual([v.settings, v.state], [{ light: 'off', interval: 60 }, { light: 'off', interval: 30 }]);
  await post(`${key}/settings`, { to: 'aa:03', set: { interval: null } }); assert.deepEqual((await post(`${d.url}/climate`, { temp: 3 })).data.settings, { light: 'off' });
});
test('Commands: in order, until they are done or too late', async () => {
  const d = await connect('aa:04'), one = (await post(`${key}/commands`, { to: 'aa:04', name: 'beep', args: { n: 1 } })).data.id, two = (await post(`${key}/commands`, { to: 'aa:04', name: 'beep' })).data.id, late = (await post(`${key}/commands`, { to: 'aa:04', name: 'beep', timeout: 1 })).data.id;
  assert.deepEqual((await get(d.url)).data.commands.map((c) => c.id), [one, two, late]); await sleep(1100);
  const c = (await get(d.url)).data.commands; assert.deepEqual(c.map((x) => x.id), [one, two]); assert.deepEqual(c[0].args, { n: 1 });
  assert.deepEqual((await post(d.url, { done: [{ id: one, ok: true }, { id: two, ok: false }] })).data.commands, []);
  for (const [id, r] of [[one, 'succeeded'], [two, 'failed'], [late, 'timed out']]) assert.equal((await get(`${key}/commands/${id}`)).data.result, r);
  const other = await connect('aa:05'), three = (await post(`${key}/commands`, { to: 'aa:04', name: 'x' })).data.id; await post(other.url, { done: [{ id: three, ok: true }] });
  assert.equal((await get(`${key}/commands/${three}`)).data.result, null); // another device cannot say so
});
test('staying connected: everything at the start, changes at once, and "200" when it is kept', async () => {
  const d = await connect('aa:06'); await post(`${key}/settings`, { to: 'aa:06', set: { a: 1 } });
  const l = await line(d.url), first = await l.next((m) => m.settings); assert.deepEqual([first.settings, first.commands], [{ a: 1 }, []]); assert.ok(first.time);
  await until(async () => (await get(`${key}/devices/aa:06`)).data.connected);
  l.say({ n: 7, channel: 'lines', records: [{ time: new Date().toISOString(), data: { v: 1 } }] }); assert.deepEqual(await l.next((m) => m.n === 7), { n: 7, status: 200 }); assert.equal((await records('lines')).length, 1);
  l.say({ n: 8, channel: 'lines', records: 5 }); assert.equal((await l.next((m) => m.n === 8)).status, 400);
  await post(`${key}/settings`, { to: 'aa:06', set: { a: 2 } }); await l.next((m) => m.settings?.a === 2);
  const { id } = (await post(`${key}/commands`, { to: 'aa:06', name: 'go' })).data; await l.next((m) => m.commands?.[0]?.id === id);
  l.say({ n: 9, done: [{ id, ok: true }], state: { a: 2 } }); await l.next((m) => m.n === 9); assert.equal((await get(`${key}/commands/${id}`)).data.result, 'succeeded');
  l.say('ping'); await l.next((m) => m === 'pong');
  const closed = new Promise((r) => l.ws.on('close', r)); await connect('aa:06'); await closed;
  await assert.rejects(line(d.url), /404/); // the URL from before
});
test('without an identifier: for the moment only', async () => {
  const d = (await post(hub.connect, {})).data; assert.equal((await post(`${d.url}/guests`, { v: 1 })).status, 200); assert.equal((await records('guests'))[0].device, null);
});
test('periods, conditions, tags and pages', async () => {
  const a = await connect('p:1'), b = await connect('p:2'), t0 = Date.parse('2026-06-01T00:00:00+09:00'), rows = (k) => Array.from({ length: 1500 }, (_, i) => ({ time: new Date(t0 + i * 60_000).toISOString(), data: { v: i, who: k } }));
  await post(`${a.url}/pages`, rows('a')); await post(`${b.url}/pages`, rows('b'));
  let url = `${key}/channels/pages?from=2026-06-01&to=2026-06-02`, all = [], turns = 0; while (url) { const r = (await get(url)).data; all.push(...r.records); url = r.next; turns++; }
  assert.equal(all.length, 2880); assert.ok(turns > 1); assert.ok(all.every((r, i) => !i || r.time >= all[i - 1].time)); assert.equal(new Set(all.map((r) => r.time + r.device)).size, 2880);
  assert.deepEqual((await records('pages', 'from=2026-06-01&to=2026-06-02&where=v%3E1437')).map((r) => r.data.v), [1438, 1438, 1439, 1439]);
  const id = (await get(`${key}/devices/p:2`)).data.id; await hub.call(`devices/${id}`, { tags: ['upstairs', 'north side'] });
  assert.deepEqual([...new Set((await records('pages', 'from=2026-06-01&to=2026-06-02&tag=upstairs')).map((r) => r.device))], [id]);
  assert.equal((await get(`${key}/channels/pages`)).status, 400); // there is always a period
  assert.deepEqual((await post(`${key}/settings`, { to: { tag: 'upstairs' }, set: { x: 1 } })).data, { ok: true, devices: 1, changed: 1 });
  assert.ok((await post(`${key}/settings`, { to: 'all', set: { x: 1 } })).data.devices >= 8);
});
test('what an API key may not do', async () => {
  const look = await hub.key('look'); assert.equal((await get(`${look}/devices`)).status, 200); assert.equal((await post(`${look}/settings`, { to: 'aa:03', set: { a: 1 } })).status, 403);
  const id = (await get(`${key}/devices/aa:03`)).data.id; await hub.call(`devices/${id}`, { manual: { settings: ['lock'], commands: ['open'] } });
  assert.equal((await post(`${key}/settings`, { to: id, set: { lock: 'off' } })).status, 403); assert.equal((await post(`${key}/commands`, { to: id, name: 'open' })).status, 403);
  assert.equal((await hub.call(`devices/${id}/settings`, { set: { lock: 'off' } })).status, 200); // a person may
  const r = await fetch(`${look}/devices`, { method: 'OPTIONS' }); assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const keys = (await hub.get('settings')).keys; assert.ok(keys.every((k) => !k.url)); await hub.call('keys/remove', { id: keys.at(-1).id }); assert.equal((await get(`${look}/devices`)).status, 404);
});
test('what the console changes about devices', async () => {
  const d = await connect('c:1'), id = (await get(`${key}/devices/c:1`)).data.id; await post(`${d.url}/kept`, { v: 1 });
  await hub.call(`devices/${id}/revoke`, {}); assert.equal((await get(d.url)).status, 404); await connect('c:1');
  const now = (await hub.call(`devices/${id}/reset`, {})).data.id; assert.notEqual(now, id); assert.equal((await get(`${key}/devices/c:1`)).data.id, now); assert.equal((await records('kept'))[0].device, id);
  await hub.call(`devices/${id}`, { identifier: 'c:2' }); await connect('c:2'); assert.equal((await get(`${key}/devices/c:2`)).data.id, id);
  assert.equal((await hub.call(`devices/${id}`, { identifier: 'c:1' })).status, 409);
  await hub.call('options', { accept: false }); assert.equal((await post(hub.connect, { id: 'stranger' })).status, 404); assert.equal((await post(hub.connect, { id: 'c:2' })).status, 200);
  await hub.call('devices', { identifier: 'known', name: 'Known' }); assert.equal((await post(hub.connect, { id: 'known' })).status, 200); await hub.call('options', { accept: true });
  await hub.call(`devices/${id}/remove`, {}); assert.equal((await records('kept'))[0].device, id);
  await hub.call('connections', { kind: 'connect', name: 'shop' }); const c = (await hub.get('connections')).connect; assert.equal(c.length, 2); await hub.call('connections/remove', { kind: 'connect', id: c[1].id }); assert.equal((await post(`${hub.origin}/${c[1].url}`, { id: 'c:2' })).status, 404);
});
test('a program for a device, kept in HubShip', async () => {
  const bytes = new Uint8Array(2_500_000).map((_, i) => i * 7), f = (await hub.call('files?name=app.bin', bytes)).data, url = `${hub.origin}/${f.url}`, r = await fetch(url), got = new Uint8Array(await r.arrayBuffer());
  assert.equal(r.headers.get('content-length'), String(bytes.length)); assert.deepEqual(Buffer.compare(got, bytes), 0);
  const d = await connect('aa:07'); await hub.call('program', { to: 'aa:07', version: '2', url }); assert.deepEqual((await get(d.url)).data.program, { version: '2', url });
});
