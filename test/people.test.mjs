// Who may come in, taking everything out and back in, and back to the first state, against the real product on this machine.
//   node --test test/people.test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import WebSocket from 'ws';
import { get, passkey, post, start, stopAll, until } from './local.mjs';
after(stopAll);
const create = async (b, key, hub, more = {}) => b.call('passkey/finish', { ...more, ...key.create((await b.call('passkey/start', more)).data, hub.origin) });
const signIn = async (b, key, hub, o) => b.call('signin/finish', key.get((await b.call('signin/start', {})).data, o ?? hub.origin, { bump: 1 }));

test('open at first; with a passkey everyone signs in; viewers see the dashboard only; RESET', async () => {
  let hub = await (await start()).open(); const stranger = hub.browser(), me = passkey();
  assert.equal((await stranger.get('state')).in, true); assert.equal((await stranger.call('people', { name: 'x', role: 'viewer' })).status, 409);
  const page = new WebSocket(`${hub.console}api/live`.replace('http', 'ws'), { origin: hub.origin }); await new Promise((r) => page.on('open', r)); const shut = new Promise((r) => page.on('close', r));
  assert.equal((await create(hub, me, hub)).status, 400); assert.equal((await create(hub, me, hub, { name: 'Mika' })).status, 200); await shut;
  assert.deepEqual((await hub.get('state')).me, { name: 'Mika', role: 'admin' });
  assert.equal((await stranger.get('state')).in, undefined); assert.equal((await stranger.call('devices')).status, 401); assert.equal((await create(stranger, passkey(), hub, { name: 'Eve' })).status, 401);
  assert.equal((await stranger.call('devices', {}, { from: 'https://evil.example' })).status, 403);
  assert.equal((await signIn(stranger, me, hub, 'https://evil.example')).status, 401); assert.equal((await signIn(stranger, passkey(), hub)).status, 401); assert.equal((await signIn(stranger, me, hub)).status, 200); stranger.forget();

  const { code } = (await hub.call('people', { name: 'Ken', role: 'viewer' })).data, ken = hub.browser(), kens = passkey(); assert.equal((await create(ken, kens, hub, { code })).status, 200);
  assert.deepEqual((await ken.get('state')).me, { name: 'Ken', role: 'viewer' }); assert.equal((await create(hub.browser(), passkey(), hub, { code })).status, 401); // it works once
  await hub.call('options', { zone: 'Asia/Tokyo' }); await post(`${hub.shared}/climate`, { temp: 20, note: 'secret words' }); await hub.call('cards', { channel: 'climate', period: 'today' });
  const { cards } = await ken.get('cards'); const day = Math.floor((Date.now() + 9 * 3_600_000) / 86_400_000) * 86_400_000 - 9 * 3_600_000, asked = async (b, x) => (await b.call('days', { asks: [{ ...x, kind: 'raw', days: [[day, 0]] }] })), rows = (r) => r.data.trim().split('\n').map(JSON.parse).flatMap((l) => l.r ?? []);
  assert.deepEqual(rows(await asked(ken, { card: cards[0].id })).map((r) => r[2]), [{ temp: 20 }]); // only what is on the card: numbers of fields that are not hidden
  assert.equal((await asked(ken, { channel: 'climate' })).status, 404); assert.equal((await ken.call('days', { asks: [{ card: cards[0].id, kind: 'raw', days: [[day - 40 * 86_400_000, 0]] }] })).data.includes('"r"'), false);
  for (const p of ['devices', 'channels', 'settings', 'export', 'connections']) assert.equal((await ken.call(p)).status, 403, p); assert.equal((await ken.call('cards', { channel: 'x' })).status, 403);
  const k = (await hub.get('settings')).people.find((p) => p.name === 'Ken'); await hub.call('people/remove', { id: k.id }); assert.equal((await ken.call('cards')).status, 401);
  assert.equal((await hub.call('people/remove', { id: (await hub.get('settings')).people[0].id })).status, 409);
  const old = hub.console, door = (await hub.call('door', {})).data.url; hub.console = `${hub.origin}/${door}/`; assert.equal((await fetch(old)).status, 404); assert.equal((await hub.get('state')).me.name, 'Mika');

  await hub.stop(); const again = await start({ store: hub.store, vars: { RESET: 'x' } }); await again.open(); // the path of the console leads to a new console URL
  assert.notEqual(again.console.slice(-46), hub.console.slice(-46)); assert.equal((await again.get('state')).open, true); assert.equal((await again.get('channels')).channels[0].name, 'climate'); assert.equal((await post(again.shared.replace(/:\d+/, ':' + new URL(again.origin).port) + '/climate', { temp: 1 })).status, 200);
  assert.equal((await fetch(again.origin + '/console/', { redirect: 'manual' })).headers.get('Location'), '/?opened'); // the same value does it once
});
test('destinations: who is told and when; an Automation only names one', async () => {
  const hub = await (await start()).open(), got = [], other = createServer((q, r) => { got.push(q.url.slice(1)); q.resume(); r.statusCode = 201; r.end(); }); await new Promise((r) => other.listen(0, '127.0.0.1', r)); after(() => other.close());
  const browser = async (who, name) => { const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), b = (x) => Buffer.from(x).toString('base64url'), r = await who.call('notify/subscribe', { endpoint: `http://127.0.0.1:${other.address().port}/${name}`, keys: { p256dh: b(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b(crypto.getRandomValues(new Uint8Array(16))) } }); assert.equal(r.status, 200, JSON.stringify(r.data)); };
  assert.deepEqual((await hub.get('destinations')).destinations, []); // nobody is told until somebody says so
  assert.equal((await create(hub, passkey(), hub, { name: 'Mika' })).status, 200); const { code } = (await hub.call('people', { name: 'Ken', role: 'viewer' })).data, ken = hub.browser(); assert.equal((await create(ken, passkey(), hub, { code })).status, 200); await browser(hub, 'mika'); await browser(ken, 'ken');
  const { people } = await hub.get('destinations'), kens = people.find((p) => p.name === 'Ken').id, minute = new Date().getUTCMinutes(), h = new Date().getUTCHours(), clock = (n) => `${String((h + n + 24) % 24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`; await hub.call('options', { zone: 'UTC' });
  const push = (people) => ({ ways: [{ by: 'push', ...(people ? { people } : {}) }] }), night = (await hub.call('destinations', { name: 'Night watch', ...push([kens]) })).data.id, every = (await hub.call('destinations', { name: 'Everyone', own: true, ...push() })).data.id, make = (name, to) => hub.call('automations', { name, when: { on: 'record', channel: name }, then: [{ do: 'notify', text: name, ...(to === undefined ? {} : { to }) }] }), tell = async (channel, n) => { const was = got.length; await post(`${hub.shared}/${channel}`, { a: 1 }); await until(async () => (await hub.get('notices')).notices[0].text === channel); await until(() => got.length >= was + n); await new Promise((r) => setTimeout(r, 300)); return got.slice(was).sort(); };
  assert.equal((await make('wide', every)).status, 200); assert.equal((await make('narrow', night)).status, 200); assert.equal((await make('silent')).status, 200); assert.equal((await make('none', 99)).status, 400);
  assert.deepEqual(await tell('wide', 2), ['ken', 'mika']); assert.deepEqual(await tell('narrow', 1), ['ken']); assert.deepEqual(await tell('silent', 0), []); assert.deepEqual((await hub.get('destinations')).destinations.map((d) => [d.name, d.ways[0].browsers, d.used]), [['Everyone', 2, ['wide']], ['Night watch', 1, ['narrow']]]);
  const shut = { between: [clock(2), clock(4)] }, open = { between: [clock(-1), clock(1)] }; // the hours are changed here, and not in the Automation
  await hub.call(`destinations/${night}`, { name: 'Night watch', ...push([kens]), ...shut }); assert.deepEqual(await tell('narrow', 0), []); const [n] = (await hub.get('notices')).notices; assert.deepEqual([n.dest, n.quiet], ['Night watch', 1]);
  await hub.call(`destinations/${night}`, { name: 'Night watch', ...push([kens]), ...open }); assert.deepEqual(await tell('narrow', 1), ['ken']);
  assert.equal((await hub.call(`destinations/${night}/remove`, {})).status, 409); for (const bad of [{ name: '' }, { name: 'x', ...push([]) }, { name: 'x', ...push([77]) }, { name: 'x', between: ['9', '10:00'] }, { name: 'x', days: [7] }]) assert.equal((await hub.call('destinations', { ...push(), ...bad })).status, 400, JSON.stringify(bad));
  const was = got.length; assert.deepEqual((await hub.call(`destinations/${every}/test`, {})).data.sent, [{ by: 'push', n: 2 }]); assert.deepEqual(got.slice(was).sort(), ['ken', 'mika']); assert.equal((await ken.call('notices')).status, 403);
  const ask = await post(`${await hub.key('ai-move', 'AI')}`, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'propose_automation', arguments: { automation: { name: 'P', when: { on: 'webhook' }, then: [{ do: 'notify', text: 'x' }] }, why: 'You asked' } } }); assert.equal(ask.status, 200); await until(() => got.length === was + 4); // what HubShip itself says goes where somebody wanted it
  assert.equal((await ken.call('destinations')).status, 403); await hub.call('people/remove', { id: kens }); assert.deepEqual(await tell('narrow', 1), ['mika']); // nobody is left there: then everyone
});
test('everything out, and into an empty one', async () => {
  const hub = await (await start()).open(), d = (await post(hub.connect, { id: 'x:1' })).data.url;
  await hub.call('options', { zone: 'Europe/Paris' }); await post(`${d}/climate`, Array.from({ length: 3000 }, (_, i) => ({ time: new Date(Date.now() - i * 60_000).toISOString(), data: { temp: i } }))); await hub.call('devices/d1', { name: 'Room', tags: ['up'] }); await hub.call('devices/d1/settings', { set: { a: 1 } });
  await hub.call('channels/climate', { fields: { temp: { label: 'Temperature', unit: '°C' }, tmep: { hidden: true } } }); await hub.call('automations', { name: 'Hook', when: { on: 'webhook' }, then: [{ do: 'notify', text: 'x' }] }); await hub.call('files?name=a.bin', new Uint8Array(1_500_000).fill(7)); await hub.call('secrets', { name: 's', value: 'hidden-value' });
  await hub.call('look', { name: 'Our house', band: 'leaf', photo: { type: 'image/jpeg', data: btoa('a picture') } });
  const out = (await hub.call('export')).data; assert.ok(!out.includes('hidden-value')); for (const t of [hub.connect, hub.shared, hub.console, d]) assert.ok(!out.includes(t.split('/')[4]));
  assert.equal((await hub.call('import', out)).status, 409);
  const csv = (await hub.call('channels/climate/csv?hours=168&tag=up')).data.split('\r\n'); assert.equal(csv.length, 3002); assert.match(csv[1], /\+0[12]:00,Room,\d+$/); // not the one that is hidden
  const two = await (await start()).open(); assert.equal((await two.call('import', out.slice(0, out.length - 40))).status, 400); assert.equal((await two.get('devices')).devices.length, 0);
  const { good } = await two.get('state'), r = await two.call('import', out); assert.equal(r.status, 200, JSON.stringify(r.data)); { const s = await two.get('state'); assert.notEqual(s.good.split(' ')[0], good.split(' ')[0]); } // what the browsers held does not count any more
  { const s = await two.get('state'), { photo, ...look } = s.look; assert.equal(s.zone, 'Europe/Paris'); assert.equal((await two.get('channels')).channels[0].fields.find((f) => f.name === 'tmep').hidden, true); assert.deepEqual(look, { name: 'Our house', band: 'leaf', icon: 0 }); assert.equal(await (await fetch(`${two.console.split('#')[0]}photo?v=${photo}`)).text(), 'a picture'); }
  const back = (await post(two.connect, { id: 'x:1' })).data; assert.deepEqual(back.settings, { a: 1 }); const dev = (await two.get('devices')).devices; assert.deepEqual([dev.length, dev[0].id, dev[0].name, dev[0].tags], [1, 'd1', 'Room', ['up']]);
  assert.equal((await get(`${await two.key()}/channels/climate?hours=100&where=temp%3E2998`)).data.records.length, 1); assert.ok((await two.get('automations')).automations[0].url); const f = (await two.get('files')).files[0]; assert.equal((await (await fetch(`${two.origin}/${f.url}`)).arrayBuffer()).byteLength, 1_500_000);
});
