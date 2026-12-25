// Telling the owner through the browser's notices (Web Push), on this machine. The test plays the browser
// (it makes the keys and decrypts) and the push service (it receives the request and checks who sent it).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { b64u, encrypt, messageKeys } from '../core/src/webpush.js';
import { install, shelve, stopAll, until } from './local.mjs';

const curve = { name: 'ECDH', namedCurve: 'P-256' };
const received = [];
let a, service, answerWith = 201, subscription, browser, browserPublic, auth;

before(async () => {
  a = await install(8861);
  await a.owner();
  service = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { received.push({ headers: req.headers, body: new Uint8Array(Buffer.concat(chunks)) }); res.writeHead(answerWith, { Connection: 'close' }).end(); });
  });
  await new Promise((r) => service.listen(0, '127.0.0.1', r));
  browser = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  browserPublic = new Uint8Array(await crypto.subtle.exportKey('raw', browser.publicKey));
  auth = crypto.getRandomValues(new Uint8Array(16));
  subscription = { endpoint: `http://127.0.0.1:${service.address().port}/push/abc`, keys: { p256dh: b64u.encode(browserPublic), auth: b64u.encode(auth) } };
});
after(() => { service.close(); stopAll(); });

/** What the browser does when a push arrives: the other half of RFC 8291. */
async function decrypt(body) {
  const salt = body.slice(0, 16), senderPublic = body.slice(21, 21 + body[20]);
  const theirs = await crypto.subtle.importKey('raw', senderPublic, curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, browser.privateKey, 256));
  const { key, nonce } = await messageKeys(shared, auth, salt, browserPublic, senderPublic);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + body[20])));
  return JSON.parse(new TextDecoder().decode(plain.slice(0, plain.lastIndexOf(2))));
}

test('the encryption gives exactly the bytes of the example in the standard (RFC 8291)', async () => {
  const raw = b64u.decode('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const jwk = { kty: 'EC', crv: 'P-256', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', x: b64u.encode(raw.slice(1, 33)), y: b64u.encode(raw.slice(33, 65)) };
  const keys = { privateKey: await crypto.subtle.importKey('jwk', jwk, curve, false, ['deriveBits']), publicKey: await crypto.subtle.importKey('raw', raw, curve, true, []) };
  const body = await encrypt('When I grow up, I want to be a watermelon',
    { keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } },
    { salt: b64u.decode('DGv6ra1nlYgDCS1FRnbzlw'), keys });
  assert.equal(b64u.encode(body), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('only known push services are taken as addresses to send to', async () => {
  for (const endpoint of ['https://example.com/push', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.example.com/x', 'not an address']) {
    assert.equal((await a.call('push/subscribe', { ...subscription, endpoint })).status, 400, endpoint);
  }
  assert.equal((await a.call('push/subscribe', { ...subscription, endpoint: 'https://fcm.googleapis.com/fcm/send/abc' })).status, 200);
  await a.call('push/unsubscribe', { endpoint: 'https://fcm.googleapis.com/fcm/send/abc' });
  assert.equal((await a.call('push/subscribe', subscription)).status, 200);
  assert.equal((await a.call('push')).data.browsers, 1);
});

test('a notice reaches the browser, readable only there, and signed by this place', async () => {
  const key = (await a.call('push')).data.key;
  const r = await a.call('push/test', { text: 'こんにちは' });
  assert.deepEqual(r.data.pushed.map((p) => p.status), [201]);
  const got = received.at(-1);
  assert.deepEqual(await decrypt(got.body), { title: 'test', body: 'こんにちは', ns: null });
  assert.ok(!Buffer.from(got.body).toString('latin1').includes('test'), 'not readable on the way');
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(got.headers.authorization);
  const sender = await crypto.subtle.importKey('raw', b64u.decode(m[4]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, sender, b64u.decode(m[3]), new TextEncoder().encode(`${m[1]}.${m[2]}`)));
  const claims = JSON.parse(new TextDecoder().decode(b64u.decode(m[2])));
  assert.equal(m[4], key);
  assert.equal(claims.aud, new URL(subscription.endpoint).origin);
  assert.match(claims.sub, /^https:\/\//);
  assert.equal(got.headers['content-encoding'], 'aes128gcm');
});

test('a Workflow that tells the owner sends a notice', async () => {
  const f = (await a.call('namespaces/main/flows', { name: '玄関', when: { hook: true }, steps: [{ notify: { text: '誰か来ました' } }] })).data.id;
  const { key } = (await a.call(`namespaces/main/flows/${f}/key`, {})).data;
  const before = received.length;
  await fetch(`${a.base}/${key}`, { method: 'POST', body: '{"id":"1"}' });
  assert.ok(await until(() => received.length === before + 1));
  assert.ok(await until(async () => (await a.call('namespaces/main/notices')).data.notices[0].pushed?.[0].status === 201), 'whether it arrived is written down');
  assert.deepEqual(await decrypt(received.at(-1).body), { title: '玄関', body: '誰か来ました', ns: 'main' });
});

test('a browser that no longer wants notices is forgotten; none of this is in an export', async () => {
  const out = (await a.call('export')).data;
  assert.ok(!out.includes('p256dh') && !out.includes('"kept"') && !out.includes('privateJwk') && !out.includes('"address"'));
  answerWith = 410;
  assert.deepEqual((await a.call('push/test', {})).data.pushed.map((p) => p.status), [410]);
  assert.equal((await a.call('push')).data.browsers, 0);
  assert.deepEqual((await a.call('push/test', {})).data.pushed, []);
});

test('once a day the hub looks after itself: a newer version, an allowance that runs out, a version that went back; each told once', async () => {
  answerWith = 201; received.length = 0;
  shelve([{ version: '1.0.0', kind: 'feature' }, { version: '1.1.0', kind: 'feature' }]);
  let b = await install(8863, { LOOK_SECONDS: '2' }, { version: '1.0.0' }); await b.owner();
  const heard = () => Promise.all(received.map(async (r) => (await decrypt(r.body)).say));
  await b.call('push/subscribe', subscription);
  // Before anybody listened it may have looked already: what is told then is in the log.
  const log = async () => (await b.call('state')).data.log.filter((l) => l.what === 'told').map((l) => JSON.parse(l.detail).say).reverse();
  assert.ok(await until(async () => (await log()).length === 1)); assert.deepEqual(await log(), [['newer', '1.1.0']]);
  const { key } = (await b.call('namespaces/main/devices', { name: 'busy' })).data;
  await b.call('namespaces/main/desired', { to: 'all', set: { every: 1 } }); await fetch(`${b.base}/${key}`, { method: 'POST', body: '{"now":{"temp":1}}' });
  assert.ok(await until(async () => (await heard()).some((s) => s?.[0] === 'tight')));
  assert.ok((await heard()).find((s) => s?.[0] === 'tight')[1] > 100);
  await new Promise((r) => setTimeout(r, 5000)); assert.equal((await log()).length, 2, 'the same is not told again');
  const { store, vars } = b; await b.stop();
  b = await install(8864, vars, { version: '0.9.0', store });
  assert.ok(await until(async () => (await heard()).some((s) => s?.[0] === 'back'), 40)); assert.deepEqual((await heard()).find((s) => s?.[0] === 'back'), ['back', '0.9.0', '1.0.0']);
});
