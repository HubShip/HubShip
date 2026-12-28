// Goes through the foundation from outside: the doors, the first passkey, signing in, what is new, taking
// everything out and putting it back into a newly installed place.   npm test
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { newKeys } from '../release/sign.mjs';
import { CODE, DOOR, UPDATER, b64u, distributor, install, passkey, shelf, shelve, stopAll } from './local.mjs';

let a; // the first installation
let key;
before(async () => { a = await install(8811); key = passkey(a.host); });
after(stopAll);

test('everything without a door looks the same', async () => {
  const seen = new Set();
  for (const path of ['/', '/api/state', '/favicon.ico', '/admin', `/${b64u(randomBytes(32))}`, `/${b64u(randomBytes(32))}/api/state`, `/${UPDATER}/more`, `/${DOOR}/nothing`]) {
    const r = await fetch(a.base + path);
    seen.add(`${r.status} ${await r.text()} ${[...r.headers.keys()].filter((h) => !['date', 'content-length'].includes(h)).sort().join(',')}`);
  }
  assert.equal(seen.size, 1, [...seen].join(' | '));
  assert.match([...seen][0], /^404 /);
  assert.equal((await fetch(`${a.base}/${UPDATER}`, { method: 'POST' })).status, 404);
});

test('the updater key reads the version and nothing else', async () => {
  const s = await (await fetch(`${a.base}/${UPDATER}`)).json();
  assert.deepEqual(s, { version: '0.0.0-dev', schema: 2, ok: true, approved: null, autoSecurity: 'on' });
});

test('the door opens a page that may load only its own files', async () => {
  const r = await fetch(`${a.base}/${DOOR}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('Content-Security-Policy'), /default-src 'none'/);
  assert.equal(r.headers.get('Referrer-Policy'), 'no-referrer');
  for (const f of ['app.js', 'app.css']) assert.equal((await fetch(`${a.base}/${DOOR}/${f}`)).status, 200);
  assert.deepEqual((await a.call('state')).data, { version: '0.0.0-dev', signedIn: false, hasPasskey: false });
});

test('nothing is given out before signing in', async () => {
  for (const path of ['export', 'updates']) assert.equal((await a.call(path)).status, 401);
  for (const path of ['import', 'settings', 'signout', 'passkey/remove', 'passkey/start', 'passkey/finish']) assert.equal((await a.call(path, {})).status, 401, path);
  assert.equal((await a.call('passkey/start', { code: b64u(randomBytes(32)) })).status, 401);
});

test('the set-up code makes the first passkey, once', async () => {
  const options = (await a.call('passkey/start', { code: CODE })).data;
  assert.equal(options.rp.id, a.host);
  const elsewhere = await a.call('passkey/finish', { code: CODE, ...key.create(options, 'https://example.com') });
  assert.equal(elsewhere.status, 400);
  const made = await a.call('passkey/finish', { code: CODE, ...key.create(options, a.origin) });
  assert.deepEqual([made.status, made.data], [200, { ok: true }]);
  assert.equal((await a.call('passkey/start', { code: CODE })).status, 401, 'the code is spent');
  assert.equal((await a.call('state')).data.hasPasskey, true);
});

test('signing in needs the passkey, this address, and a fresh challenge', async () => {
  const stranger = passkey(a.host);
  let o = (await a.call('signin/start', {})).data;
  assert.equal((await a.call('signin/finish', stranger.get(o, a.origin))).status, 401, 'a key that is not here');
  assert.equal((await a.call('signin/finish', { ...stranger.get(o, a.origin), id: key.id })).status, 401, 'another key under the right id');
  assert.equal((await a.call('signin/finish', key.get(o, 'https://example.com'))).status, 401, 'signed on another address');
  assert.equal((await a.call('signin/finish', key.get(o, a.origin, { flags: 0x01 }))).status, 401, 'the person was not checked');
  assert.equal((await a.call('signin/finish', passkey('example.com').get(o, a.origin))).status, 401);
  assert.equal((await a.call('signin/finish', key.get(o, a.origin), { origin: 'https://example.com' })).status, 403, 'sent from another site');

  const good = key.get(o, a.origin, { bump: 1 });
  const r = await a.call('signin/finish', good);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('Set-Cookie'), /^__Host-s=[\w-]+; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Strict$/);
  const s = (await a.call('state')).data;
  assert.equal(s.signedIn, true);
  assert.equal(s.passkeys.length, 1);

  a.forget();
  assert.equal((await a.call('signin/finish', good)).status, 401, 'the same answer a second time');
  o = (await a.call('signin/start', {})).data;
  assert.equal((await a.call('signin/finish', key.get(o, a.origin))).status, 401, 'a counter that did not go up');
  o = (await a.call('signin/start', {})).data;
  assert.equal((await a.call('signin/finish', key.get(o, a.origin, { bump: 1 }))).status, 200);
});

test('the owner can add a second passkey, and the last one stays', async () => {
  const second = passkey(a.host);
  const o = (await a.call('passkey/start', {})).data;
  assert.deepEqual(o.excludeCredentials.map((c) => c.id), [key.id]);
  assert.equal((await a.call('passkey/finish', second.create(o, a.origin))).status, 200);
  assert.equal((await a.call('passkey/remove', { id: second.id })).status, 200);
  assert.equal((await a.call('passkey/remove', { id: key.id })).status, 409);
});

test('everything goes out, and back into a newly installed place', async () => {
  assert.equal((await a.call('settings', { nonsense: 'x' })).status, 400);
  assert.equal((await a.call('settings', { approved: '1.2' })).status, 400);
  assert.equal((await a.call('settings', { approved: '1.2.0', autoSecurity: 'off' })).status, 200);
  const shop = (await a.call('namespaces', { name: 'Shop' })).data.id, gate = (await a.call(`namespaces/${shop}/devices`, { name: 'gate', tags: ['door'] })).data;
  await fetch(`${a.base}/${gate.key}`, { method: 'POST', body: JSON.stringify({ state: { open: false }, rows: { ago: Array.from({ length: 900 }, (_, i) => (900 - i) * 60), temp: Array.from({ length: 900 }, (_, i) => i / 10) } }) });
  await a.call('people', { name: 'Kai', reach: { [shop]: 'use' } });
  const out = await a.call('export');
  assert.equal(out.status, 200);
  assert.match(out.headers.get('Content-Disposition'), /attachment/);
  const lines = out.data.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines[0].export, 2);
  assert.deepEqual(lines.at(-1), { end: true, places: 2 });
  assert.ok(!lines.some((l) => l.row?.key && l.table === 'device'), 'no keys of devices');
  assert.ok(!/passkey"|spki|sessions|challenges|used_codes/.test(out.data.replace(/"what":"[^"]*"/g, '')), 'no keys in the export');
  assert.equal((await a.call('import', out.data, { raw: true })).status, 409, 'not into a place that has data');

  const b = await install(8812);
  const key2 = passkey(b.host);
  await b.call('passkey/finish', { code: CODE, ...key2.create((await b.call('passkey/start', { code: CODE })).data, b.origin) });
  assert.equal((await b.call('signin/finish', key2.get((await b.call('signin/start', {})).data, b.origin))).status, 200);
  assert.equal((await b.call('import', out.data.split('\n').slice(0, -2).join('\n'), { raw: true })).status, 400, 'cut short');
  assert.equal((await b.call('import', out.data.split('\n').filter((l) => !l.includes('"table":"device"')).join('\n'), { raw: true })).status, 400, 'a row is missing');
  assert.equal((await b.call('import', 'nonsense', { raw: true })).status, 400);
  assert.equal((await b.call('import', out.data.replace(/"schema":\d+/, '"schema":99'), { raw: true })).status, 409, 'from a newer version');
  assert.equal((await b.call('import', out.data.replace('"table":"settings"', '"table":"passkeys"'), { raw: true })).status, 400);
  assert.equal((await b.call('state')).data.settings.approved, null, 'nothing was written by the refused ones');
  assert.deepEqual((await b.call('namespaces')).data.namespaces.map((n) => [n.name, n.devices]), [['Main', 0]]);
  const back = await b.call('import', out.data, { raw: true });
  assert.deepEqual([back.status, back.data.ok], [200, true], JSON.stringify(back.data));
  const s = (await b.call('state')).data;
  assert.deepEqual(s.settings, { approved: '1.2.0', autoSecurity: 'off' });
  assert.equal(s.log[0].what, 'import');
  assert.ok(s.log.some((l) => l.what === 'passkey added'), 'the history came along');
  assert.equal((await (await fetch(`${b.base}/${UPDATER}`)).json()).approved, '1.2.0');
  const [d] = (await b.call(`namespaces/${shop}/devices`)).data.devices;
  assert.deepEqual([d.id, d.name, d.tags, d.state, d.hasKey], [gate.id, 'gate', ['door'], { open: false }, false]);
  assert.equal((await b.call(`namespaces/${shop}/datasets/${d.dataset}/points?name=temp`)).data.points.length, 900);
  assert.deepEqual((await b.call('people')).data.people.map((p) => [p.name, p.reach, p.passkeys]), [['Kai', { [shop]: 'use' }, 0]]);
  assert.equal((await fetch(`${b.base}/${gate.key}`, { method: 'POST', body: '{}' })).status, 404, 'the old key opens nothing here');
  const { key: fresh } = (await b.call(`namespaces/${shop}/devices/${d.id}/key`, {})).data;
  assert.equal((await fetch(`${b.base}/${fresh}`, { method: 'POST', body: '{}' })).status, 200);
});

test('the owner sees what is new, from a list that must be signed', async () => {
  shelve([{ version: '0.0.0', kind: 'feature' }, { version: '0.0.1', kind: 'security' }, { version: '0.0.2', kind: 'security', withdrawn: true }, { version: '0.1.0', kind: 'feature' }]);
  // The product under test calls itself 0.0.0-dev, which is not a release: it is told nothing is comparable.
  const dev = (await a.call('updates')).data;
  assert.equal(dev.why, undefined);
  assert.deepEqual([dev.known, dev.fixes, dev.waiting], [true, [], []]);
  const { news, readList } = await import('../core/src/releases.js');
  const bytes = readFileSync(join(shelf, 'manifest.json')), sig = readFileSync(join(shelf, 'manifest.json.sig'), 'utf8');
  const list = await readList(bytes, sig, [distributor.publicKey]);
  assert.deepEqual(news(list, '0.0.0'), { fixes: [{ version: '0.0.1', kind: 'security' }], waiting: [{ version: '0.1.0', kind: 'feature' }] });
  await assert.rejects(readList(bytes, sig, [newKeys().publicKey]), /not signed/);
  await assert.rejects(readList(Buffer.from(bytes.toString().replace('0.1.0', '9.9.9')), sig, [distributor.publicKey]), /not signed/);

  shelve([{ version: '0.1.0', kind: 'feature' }], newKeys().privatePem);
  assert.deepEqual((await a.call('updates')).data, { known: false, why: 'the list of releases is not signed by a trusted key' });
  shelve([{ version: '0.1.0', kind: 'feature' }], distributor.privatePem, { now: Date.now() - 60 * 86_400_000 });
  assert.deepEqual((await a.call('updates')).data, { known: false, why: 'the list of releases has expired' });
});

test('a trial: a place is asked to live near a part of the world, once, when it is made', async () => {
  // On this machine the wish is taken and nothing comes of it; on an account it does (check 32).
  assert.equal((await a.call('namespaces', { name: 'Far', near: 'moon' })).status, 400, 'Cloudflare would throw at a part of the world it does not know');
  const far = (await a.call('namespaces', { name: 'Far', near: 'weur', zone: 'Europe/Paris' })).data.id, seen = (await a.call(`namespaces/${far}`)).data;
  assert.deepEqual([seen.near, seen.zone], ['weur', 'Europe/Paris']);
  assert.equal((await a.call(`namespaces/${far}/settings`, { near: 'apac' })).status, 400, 'it does not move: said once');
  assert.equal((await a.call('namespaces/main')).data.near, null);
  // "Only in the EU" is no wish but another kind of Object. This machine has none: it says so, and no place without an Object is left in the list (on an account: check 35).
  const count = async () => (await a.call('namespaces')).data.namespaces.length, had = await count();
  for (const bad of [{ within: 'mars' }, { within: 'eu', near: 'weur' }]) assert.equal((await a.call('namespaces', { name: 'EU', ...bad })).status, 400);
  const eu = await a.call('namespaces', { name: 'EU', within: 'eu' }); assert.equal(eu.status, 501, JSON.stringify(eu.data)); assert.equal(await count(), had);
});

test('a trial: a place as it was at a moment before is asked for; on this machine there is no such thing, and it says so', async () => {
  // The storage of this machine keeps no moments before. On an account it works (check 30, and check 33 with this very code).
  assert.equal((await a.call('namespaces/main/back', { ago: 0 })).status, 400); assert.equal((await a.call('namespaces/main/back', { moment: 'not a name' })).status, 400);
  const back = await a.call('namespaces/main/back', { ago: 60 }), moment = await a.call('namespaces/main/moment');
  assert.deepEqual([back.status, moment.status], [501, 200], JSON.stringify([back.data, moment.data])); assert.match(back.data.error, /not implement/); assert.match(moment.data.moment, /^[0-]+$/, 'the name of now is nothing but zeros here');
  for (let i = 1; i <= 11; i++) assert.equal((await a.call('namespaces/main/moments', { why: `change ${i}` })).status, 200); assert.equal((await a.call('namespaces/main/moments', {})).status, 400);
  assert.deepEqual((await a.call('namespaces/main/moments')).data.moments.map((m) => m.why), Array.from({ length: 10 }, (_, i) => `change ${11 - i}`), 'the last ten, the newest first');
  const gone = async () => { const d = (await a.call('namespaces/main/devices', { name: 'gone' })).data; assert.equal((await a.call(`namespaces/main/devices/${d.id}/remove`, {})).status, 200); };
  for (let i = 0; i < 6; i++) await gone(); await a.call('namespaces/main/devices/dNobody00000/remove', {});
  const kept = (await a.call('namespaces/main/moments')).data.moments; assert.deepEqual([kept.filter((m) => m.auto === 'devices').length, kept.filter((m) => m.why).length], [5, 10], 'five by itself, and none of those that people kept is pushed out');
  assert.equal((await a.call('namespaces/main')).status, 200, 'and the place is as it was');
});

test('signing out ends it', async () => {
  assert.equal((await a.call('signout', {})).status, 200);
  assert.equal((await a.call('state')).data.signedIn, false);
});

