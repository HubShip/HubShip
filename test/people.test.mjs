// Namespaces, and people the owner invites into some of them.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { DOOR, install, passkey, sleep, stopAll, until } from './local.mjs';
const WebSocket = createRequire(import.meta.url)('ws');

let a, room, shed, guest, guestKey, person, lamp, old, cookies = '';
const tell = (of, name) => ({ name, when: { of, event: 'press' }, steps: [{ notify: { text: 'pressed' } }] });
const press = (key) => fetch(`${a.base}/${key}`, { method: 'POST', body: JSON.stringify({ events: [{ type: 'press' }] }) });
const at = (ns, path) => `namespaces/${ns}/${path}`;
/** A page that stays open. */
const live = (cookie, ns, origin = a.origin) => new Promise((ok) => { const ws = new WebSocket(`${a.ws}/${DOOR}/api/namespaces/${ns}/live`, { headers: { Cookie: cookie, Origin: origin } }), l = { got: [], closed: null, ws }; ws.on('message', (m) => l.got.push(JSON.parse(m))); ws.on('close', (c) => { l.closed = c; }); ws.on('open', () => ok(l)); ws.on('error', () => ok(null)); });

before(async () => {
  a = await install(8901); await a.owner();
  room = (await a.call('namespaces', { name: 'Room', zone: 'Asia/Tokyo' })).data.id; shed = (await a.call('namespaces', { name: 'Shed' })).data.id;
  old = (await a.call(at('main', 'devices'), { name: 'old' })).data; lamp = (await a.call(at(room, 'devices'), { name: 'lamp' })).data;
});
after(stopAll);

test('each Namespace is a place of its own', async () => {
  assert.deepEqual((await a.call('namespaces')).data.namespaces.map((n) => [n.name, n.devices, n.zone, n.can]), [['Main', 1, 'UTC', 'owner'], ['Room', 1, 'Asia/Tokyo', 'owner'], ['Shed', 0, 'UTC', 'owner']]);
  assert.equal((await a.call(at('nowhere', 'devices'))).status, 404); assert.equal((await a.call(at('nAAAAAAAAAAA', 'devices'), { name: 'x' })).status, 404, 'one that was never made');
  assert.equal((await a.call(at(room, `devices/${old.id}`))).status, 404); assert.equal((await a.call(at(room, 'flows'), tell(old.id, 'x'))).status, 400, 'a Workflow names only devices of its own Namespace');
  assert.equal((await a.call(at(room, 'flows'), tell(lamp.id, 'tell'))).status, 200); assert.equal((await a.call(at('main', 'flows'), tell(old.id, 'main tells'))).status, 200);
  assert.equal((await a.call(`namespaces/${room}`, { name: 'Living room' })).status, 200); assert.equal((await a.call('namespaces')).data.namespaces[1].name, 'Living room');
});
test('an invited person comes in with a passkey of their own, once per invitation', async () => {
  assert.equal((await a.call('people', { name: 'x', reach: { [room]: 'rule' } })).status, 400); assert.equal((await a.call('people', { name: 'x', reach: { nowhere: 'see' } })).status, 400);
  const made = (await a.call('people', { name: 'Kai', reach: { [room]: 'edit' } })).data;
  person = made.id; guest = a.browser(); guestKey = passkey(a.host);
  assert.equal((await guest.call('passkey/start', { code: 'x'.repeat(43) })).status, 401);
  const options = (await guest.call('passkey/start', { code: made.code })).data; assert.deepEqual(options.excludeCredentials ?? [], [], "the owner's passkeys are not named to them");
  assert.equal((await guest.call('passkey/finish', { code: made.code, ...guestKey.create(options, a.origin) })).status, 200); assert.equal((await a.browser().call('passkey/start', { code: made.code })).status, 401, 'the invitation is spent');
  const r = await guest.call('signin/finish', guestKey.get((await guest.call('signin/start', {})).data, a.origin)); assert.equal(r.status, 200); cookies = r.headers.get('Set-Cookie').split(';')[0];
  const state = (await guest.call('state')).data;
  assert.deepEqual([state.guest, state.name, state.namespaces.map((n) => [n.name, n.can]), state.passkeys.length], [true, 'Kai', [['Living room', 'edit']], 1]); assert.ok(!('settings' in state) && !('log' in state));
  assert.deepEqual((await a.call('people')).data.people.map((p) => [p.name, p.reach, p.passkeys, p.invited]), [['Kai', { [room]: 'edit' }, 1, false]]); assert.equal((await a.call('state')).data.passkeys.length, 1, "the owner's list holds only the owner's");
});
test('they reach their Namespace and cannot see that there is more', async () => {
  assert.deepEqual((await guest.call(at(room, 'devices'))).data.devices.map((d) => d.name), ['lamp']); assert.deepEqual((await guest.call('namespaces')).data.namespaces.map((n) => n.name), ['Living room']);
  // Somebody else's place answers exactly as one that does not exist.
  const [theirs, none] = [await guest.call(at('main', 'devices')), await guest.call(at('nAAAAAAAAAAA', 'devices'))]; assert.deepEqual([theirs.status, theirs.data], [404, none.data]);
  assert.equal((await guest.call(at('main', 'desired'), { to: 'all', set: { a: 1 } })).status, 404); assert.equal((await guest.call(at(room, 'desired'), { to: lamp.id, set: { led: 'on' } })).status, 200);
  for (const path of ['export', 'budget', 'secrets', 'people', 'updates']) assert.equal((await guest.call(path)).status, 404, path);
  for (const [path, body] of [['settings', { autoSecurity: 'off' }], ['namespaces', { name: 'Mine' }], ['people', { name: 'Me', reach: { main: 'edit' } }], ['hosts', { host: 'example.com' }], ['import', 'x']]) assert.equal((await guest.call(path, body)).status, 404, path);
  assert.deepEqual((await guest.call('push/test', {})).data, { pushed: [] }, 'a test notice goes to their own browsers only, and they have none yet');
  for (const [path, body] of [['remove', {}], ['export', undefined], ['', { name: 'x' }], ['apps', { name: 'x' }], ['apps', undefined]]) assert.equal((await guest.call(`namespaces/${room}${path && `/${path}`}`, body)).status, 403, path);
  assert.equal((await guest.call(at(room, 'devices'), { name: 'mine' })).status, 200); assert.equal((await guest.call(at(room, 'flows'), { name: 'out', when: { of: lamp.id, event: 'x' }, steps: [{ call: { url: 'https://example.com/x' } }] })).status, 403);
  assert.equal((await guest.call('passkey/remove', { id: (await a.call('state')).data.passkeys[0].id })).status, 409, "not the owner's passkey (and their own last one stays)");
  assert.equal((await guest.call(at(room, 'events'))).data.events.find((e) => e.type === 'desired').by, person, 'who did it is written down');
});
test('let in until a day: after it they reach nothing; a later day, or none, brings it back (a trial)', async () => {
  const soon = Math.floor(Date.now() / 1000) + 4;
  for (const bad of [soon - 100, soon * 1000, 'tomorrow', soon + 0.5]) assert.equal((await a.call(`people/${person}`, { until: bad })).status, 400, String(bad));
  assert.equal((await a.call(`people/${person}`, { until: soon })).status, 200); assert.equal((await guest.call('state')).data.until, soon); assert.equal((await guest.call(at(room, 'devices'))).status, 200);
  await sleep(Math.max(0, (soon + 1) * 1000 - Date.now()));
  assert.equal((await guest.call(at(room, 'devices'))).status, 404, 'as a place that is not there'); assert.deepEqual((await guest.call('state')).data.namespaces, []);
  const listed = (await a.call('people')).data.people[0]; assert.deepEqual([listed.until, listed.ended, listed.reach], [soon, true, { [room]: 'edit' }], 'the owner sees that it ended, and what they were let into');
  assert.equal((await a.call(`people/${person}`, { until: null })).status, 200); assert.equal((await guest.call(at(room, 'devices'))).status, 200); assert.equal((await a.call('people')).data.people[0].until, undefined);
  const made = (await a.call('people', { name: 'for a week', reach: { [shed]: 'see' }, until: soon + 7 * 86400 })).data; assert.equal((await a.call('people')).data.people[1].until, soon + 7 * 86400); await a.call(`people/${made.id}/remove`, {});
});
test('a notice goes to the people of its Namespace; an open page hears at once', async () => {
  const mine = await live(cookies, room); assert.ok(mine); assert.equal(await live(cookies, 'main'), null, 'not their place'); assert.equal(await live(cookies, room, 'https://example.com'), null, 'from another site'); assert.equal(await live('', room), null, 'nobody');
  await press(lamp.key); await press(old.key);
  assert.ok(await until(() => mine.got.some((m) => m.notice?.text === 'pressed'), 10), JSON.stringify(mine.got)); assert.ok(mine.got.some((m) => m.device === lamp.id && m.online === true));
  assert.deepEqual((await guest.call(at(room, 'notices'))).data.notices.map((n) => n.name), ['tell']); assert.deepEqual((await a.call(at('main', 'notices'))).data.notices.map((n) => n.name), ['main tells']);
  await a.call(`people/${person}`, { reach: { [shed]: 'see' } }); assert.ok(await until(() => mine.got.at(-1).bye && mine.ws.readyState >= 2, 10), 'the page of someone who has to leave hears nothing more');
});
test('how much they may do: only look, use, change; it holds at once; removed, they are out', async () => {
  const tries = async () => [(await guest.call(at(room, `devices/${lamp.id}`))).status, (await guest.call(at(room, 'desired'), { to: lamp.id, set: { on: true } })).status, (await guest.call(at(room, 'commands'), { to: 'all', name: 'blink' })).status, (await guest.call(at(room, `devices/${lamp.id}/key`), {})).status, (await guest.call(at(room, 'devices'), { name: 'new' })).status, (await guest.call(at(room, 'flows'), tell(lamp.id, 'x'))).status, (await guest.call(at(room, 'guards'), { to: lamp.id, name: 'on' })).status];
  assert.deepEqual(await tries(), [404, 404, 404, 404, 404, 404, 404]);
  for (const [can, want] of [['see', [200, 403, 403, 403, 403, 403, 403]], ['use', [200, 200, 200, 403, 403, 403, 403]], ['edit', [200, 200, 200, 200, 200, 200, 403]]]) { await a.call(`people/${person}`, { reach: { [room]: can, [shed]: 'see' } }); assert.deepEqual(await tries(), want, can); }
  assert.equal((await guest.call(at(shed, 'devices'), { name: 'spade' })).status, 403, 'each place by itself');
  // To another place, with the key it has: only by someone who may change both.
  const cart = (await a.call(at(room, 'devices'), { name: 'cart' })).data, file = (await a.call(at(shed, 'files?name=x'), Buffer.from('hello'), { raw: true })).data, visit = (body = {}) => fetch(`${a.base}/${cart.key}`, { method: 'POST', body: JSON.stringify(body) });
  for (const to of [shed, 'main', room, 'nAAAAAAAAAAA']) assert.equal((await guest.call(at(room, `devices/${cart.id}/move`), { to })).status, 404, to);
  const there = await a.call(at(room, `devices/${cart.id}/move`), { to: shed }); assert.equal(there.status, 200, JSON.stringify(there.data)); assert.equal(there.data.ns, shed);
  assert.deepEqual(Object.keys(await (await visit({ state: { here: true } })).json()).sort(), ['desired', 'every', 'time']); assert.deepEqual((await a.call(at(shed, `devices/${there.data.id}`))).data.state, { here: true });
  assert.equal(await (await fetch(`${a.base}/${cart.key}/${file.id}`)).text(), 'hello'); assert.equal((await a.call(at(room, `devices/${cart.id}`))).status, 404);
  const ws = new WebSocket(`${a.ws}/${cart.key}`); assert.ok(await new Promise((ok) => { ws.on('message', (m) => ok('time' in JSON.parse(m))); ws.on('error', () => ok(false)); }), 'the open line too'); ws.close();
  await a.call(`people/${person}/remove`, {}); assert.equal((await guest.call(at(room, 'devices'))).status, 401); assert.equal((await guest.call('signin/finish', guestKey.get((await guest.call('signin/start', {})).data, a.origin))).status, 401);
});
test('one Namespace goes out by itself, comes in as a new one, and is removed with everything in it', async () => {
  await fetch(`${a.base}/${old.key}`, { method: 'POST', body: JSON.stringify({ now: { temp: 3 }, state: { v: 1 } }) });
  const out = await a.call('namespaces/main/export'), lines = out.data.trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(lines.every((l) => l.object === undefined || l.object === 'place:main')); assert.equal(lines[0].only, 'Main');
  const back = await a.call('import', out.data, { raw: true }); assert.equal(back.status, 200, JSON.stringify(back.data));
  const twin = back.data.places[0]; assert.notEqual(twin, 'main'); assert.equal((await a.call('namespaces')).data.namespaces.filter((n) => n.name === 'Main').length, 2);
  const d = (await a.call(at(twin, 'devices'))).data.devices; assert.deepEqual(d.map((x) => [x.name, x.state, x.hasKey, x.online]), [['old', { v: 1 }, false, false]]);
  assert.deepEqual((await a.call(at(twin, `datasets/${d[0].dataset}/points?name=temp`))).data.points.map((p) => p[1]), [3]);
  assert.equal((await fetch(`${a.base}/${old.key}`, { method: 'POST', body: '{}' })).status, 200, 'the first one goes on as before');
  assert.equal((await a.call('namespaces/main/remove', {})).status, 409); assert.equal((await a.call(`namespaces/${room}/remove`, {})).status, 200);
  assert.equal((await a.call(at(room, 'devices'))).status, 404); assert.equal((await fetch(`${a.base}/${lamp.key}`, { method: 'POST', body: '{}' })).status, 404, 'its devices are strangers now');
  const csv = await a.call(at('main', `datasets/${(await a.call(at('main', 'devices'))).data.devices[0].dataset}/csv?name=temp`)); assert.match(csv.data, /^time,device,value,lowest,highest,count\n[\d-]+T[\d:]+Z,old,3,,,\n$/); assert.match(csv.headers.get('Content-Type'), /csv/);
});
