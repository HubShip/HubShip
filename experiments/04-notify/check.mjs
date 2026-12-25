// Checks that a Worker can send Web Push by itself, without a browser and without an account:
// this script plays the browser (it makes the keys and decrypts) and the push service (it receives the request).
// Run from experiments/: npm run check:04   (under a minute)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { authorization, b64u, encrypt, messageKeys, newSenderKeys, standardExample } from './src/webpush.js';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 8795;
const PUSH_PORT = 8798;
const base = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => (await fetch(base + path, { method: 'POST', body: JSON.stringify(body) })).json();

// The stand-in push service: keeps what it receives, answers with the status it is told to.
const received = [];
let answerWith = 201;
const pushService = createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => { received.push({ headers: req.headers, body: new Uint8Array(Buffer.concat(chunks)) }); res.writeHead(answerWith).end(); });
}).listen(PUSH_PORT, '127.0.0.1');

// The stand-in browser: its own key pair and secret, as a real browser makes when it subscribes.
const curve = { name: 'ECDH', namedCurve: 'P-256' };
const browser = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
const browserPublic = new Uint8Array(await crypto.subtle.exportKey('raw', browser.publicKey));
const auth = crypto.getRandomValues(new Uint8Array(16));
const subscription = { endpoint: `http://127.0.0.1:${PUSH_PORT}/push/abc`, keys: { p256dh: b64u.encode(browserPublic), auth: b64u.encode(auth) } };

/** What the browser does when a push arrives: the other half of RFC 8291. */
async function decrypt(body) {
  const salt = body.slice(0, 16);
  const senderPublic = body.slice(21, 21 + body[20]);
  const theirs = await crypto.subtle.importKey('raw', senderPublic, curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, browser.privateKey, 256));
  const { key, nonce } = await messageKeys(shared, auth, salt, browserPublic, senderPublic);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + body[20])));
  return new TextDecoder().decode(plain.slice(0, plain.lastIndexOf(2)));
}

/** What the push service does with the Authorization header: checks the signature and the claims. */
async function checkAuthorization(header, expectedKey) {
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header ?? '');
  if (!m) return { ok: false };
  const [, head, claims, signature, k] = m;
  const key = await crypto.subtle.importKey('raw', b64u.decode(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const signatureGood = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64u.decode(signature), new TextEncoder().encode(`${head}.${claims}`));
  const c = JSON.parse(new TextDecoder().decode(b64u.decode(claims)));
  const now = Date.now() / 1000;
  return { signatureGood, keyIsTheSenders: k === expectedKey, audience: c.aud, expiresWithinADay: c.exp > now && c.exp <= now + 86400, contact: c.sub };
}

const persist = mkdtempSync(join(tmpdir(), 'check-04-'));
const server = spawn(
  join(here, '..', 'node_modules', '.bin', 'wrangler'),
  ['dev', '--port', String(PORT), '--inspector-port', '9295', '--persist-to', persist, '--var', 'ALLOW_LOCAL_PUSH:1'],
  { cwd: here, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore', detached: true },
);
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + '/nothing')).status === 404) break; } catch { /* not up yet */ }
    if (i > 240) throw new Error('the worker did not start');
    await sleep(500);
  }
  const result = { standardExample: { inNode: await standardExample(), inTheWorker: (await (await fetch(base + '/selftest')).json()).standardExample } };

  // Subscribe, be told, and look at what arrived.
  const senderKey = await (await fetch(base + '/key')).text();
  const message = { title: '止まりました', body: '機器 A が、3分のあいだ何も送っていません' };
  result.subscribe = await post('/subscribe', subscription);
  result.notify = await post('/notify', message);
  const got = received[0];
  result.arrived = {
    contentEncoding: got.headers['content-encoding'],
    ttl: got.headers.ttl,
    bytes: got.body.length,
    authorization: await checkAuthorization(got.headers.authorization, senderKey),
    browserReadsTheSameMessage: (await decrypt(got.body)) === JSON.stringify(message),
  };
  // The same key after the object has been asked again: it is stored, not made anew.
  result.keyIsKept = (await (await fetch(base + '/key')).text()) === senderKey;

  // A message that would not fit is not sent at all.
  result.tooLong = { answer: await post('/notify', { title: '長い', body: 'あ'.repeat(2000) }), reachedThePushService: received.length > 1 };

  // A subscription the push service says is gone must be forgotten.
  answerWith = 410;
  result.gone = { firstTry: await post('/notify', message), secondTry: await post('/notify', message) };

  // An address that is not a push service is not taken.
  result.strangerRefused = await post('/subscribe', { ...subscription, endpoint: 'https://example.com/collect' });

  // Roughly what one message costs to prepare. On this machine, in Node: the real number must be read on the account.
  const sender = await newSenderKeys();
  const rounds = 200;
  const started = performance.now();
  for (let i = 0; i < rounds; i++) {
    await encrypt(JSON.stringify(message), subscription);
    await authorization('https://fcm.googleapis.com/x', sender, 'mailto:webpush@example.com');
  }
  result.roughMsToPrepareOne = Math.round(((performance.now() - started) / rounds) * 100) / 100;
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  pushService.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone already */ }
  rmSync(persist, { recursive: true, force: true });
}
