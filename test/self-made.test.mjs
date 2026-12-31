// A trial (core/src/made.js): the product deployed straight from the repository, with the settings file at the top
// (wrangler.jsonc) and no Secrets put in. It makes its own keys at its first request; whoever opens "/" first makes
// the first passkey; what it made outlives a new start.   node --test test/self-made.test.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { passkey, sleep } from './local.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8951, origin = `http://127.0.0.1:${PORT}`, host = '127.0.0.1';
const store = mkdtempSync(join(tmpdir(), 'self-made-'));
let child = null;

/** Starts it as Cloudflare's build would deploy it: the settings file at the top of the repository, nothing more. LOCAL: plain HTTP, on this machine only. */
async function start(vars = {}) {
  let log = '';
  child = spawn(process.execPath, [join(root, 'node_modules/.bin/wrangler'), 'dev', '--config', join(root, 'wrangler.jsonc'), '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--persist-to', store,
    ...Object.entries({ LOCAL: '1', ...vars }).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
  { cwd: root, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${origin}/not-here`)).status === 404) return; } catch { /* not up yet */ }
    if (i > 360) { await stop(); throw new Error('the product did not start:\n' + log); }
    await sleep(500);
  }
}
async function stop() {
  if (!child) return;
  const c = child; child = null;
  try { process.kill(-c.pid, 'SIGTERM'); } catch { /* gone */ }
  if (c.exitCode === null && c.signalCode === null) await new Promise((r) => c.on('exit', r));
}
after(async () => { await stop(); rmSync(store, { recursive: true, force: true }); });

const front = async () => { const r = await fetch(`${origin}/`, { redirect: 'manual' }); return { status: r.status, to: r.headers.get('Location') }; };
/** A browser, as far as the product can tell: it keeps the cookie and says where it is. */
function browser(door) {
  let cookie = '';
  return async (path, body) => {
    const r = await fetch(`${origin}/${door}/api/${path}`, body === undefined ? { headers: { Cookie: cookie } } : { method: 'POST', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const set = r.headers.get('Set-Cookie');
    if (set) cookie = set.split(';')[0];
    return { status: r.status, data: await r.json().catch(() => null) };
  };
}

test('the two settings files describe the same Objects', () => {
  const read = (file) => JSON.parse(readFileSync(join(root, file), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'));
  const top = read('wrangler.jsonc'), dev = read('core/wrangler.jsonc');
  for (const part of ['compatibility_date', 'durable_objects', 'migrations', 'workers_dev', 'preview_urls']) assert.deepEqual(top[part], dev[part], part);
  assert.deepEqual([top.main, top.vars], ['core/src/index.js', { SELF_MADE: '1' }]);
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts.build.includes('--dry-run'), true, 'what the screen suggests as the build command must do no harm');
});

let door, code, device;
test('deployed with nothing put in: "/" leads the first one who opens it to the first passkey', async () => {
  await start();
  for (const path of ['/not-here', '/api/state', `/${'x'.repeat(43)}/`]) assert.equal((await fetch(origin + path)).status, 404, path);
  const first = await front();
  assert.equal(first.status, 302);
  [, door, code] = /^\/([\w-]{43})\/#setup=([\w-]{43})$/.exec(first.to) ?? [];
  assert.ok(door && code, `"/" leads to the door, with the code: ${first.to?.replace(/[\w-]{20,}/g, '…')}`);
  assert.deepEqual(await front(), first, 'asked twice, it is the same door and the same code');
  assert.equal((await fetch(`${origin}/${door}/`)).status, 200);

  const me = browser(door), key = passkey(host);
  assert.deepEqual([(await me('state')).data.signedIn, (await me('state')).data.hasPasskey], [false, false]);
  assert.equal((await me('passkey/start', {})).status, 401, 'without the code, nobody makes a passkey');
  assert.equal((await me('passkey/start', { code: 'x'.repeat(43) })).status, 401);
  assert.equal((await me('passkey/finish', { code, ...key.create((await me('passkey/start', { code })).data, origin) })).status, 200);
  assert.equal((await me('signin/finish', key.get((await me('signin/start', {})).data, origin))).status, 200);
  assert.equal((await me('state')).data.signedIn, true);

  // Whoever comes after that is led to the door, with no code, and the code is spent.
  assert.deepEqual(await front(), { status: 302, to: `/${door}/` });
  const late = browser(door);
  assert.equal((await late('passkey/start', { code })).status, 401);
  assert.equal((await late('state')).data.hasPasskey, true, 'the page says "sign in", not "make the first passkey": the owner sees that someone was here first');

  // The key it made for itself marks the keys of devices, and seals what the owner hands over.
  device = (await me('namespaces/main/devices', { name: 'porch' })).data;
  assert.match(device.key ?? '', /^main\.d/);
  assert.equal((await fetch(`${origin}/${device.key}`, { method: 'POST', body: JSON.stringify({ state: { temp: 21 } }) })).status, 200);
  assert.equal((await fetch(`${origin}/${device.key.slice(0, -2)}xx`, { method: 'POST', body: '{}' })).status, 404, 'a made-up key');
  assert.equal((await me('secrets', { name: 'plug_token', value: 'tok-12345' })).status, 200);
});

test('a new deploy (the same store, a fresh start) keeps the door, the passkey and the keys', async () => {
  await stop(); await start();
  assert.deepEqual(await front(), { status: 302, to: `/${door}/` });
  assert.equal((await fetch(`${origin}/${device.key}`, { method: 'POST', body: JSON.stringify({ state: { temp: 22 } }) })).status, 200);
  assert.equal((await browser(door)('state')).data.hasPasskey, true);
});

test('with a Secret put in, nothing is made here: it is an install like any other, and this one is closed', async () => {
  await stop(); await start({ MINT_KEY: 'k'.repeat(43) });
  assert.deepEqual([(await front()).status, (await fetch(`${origin}/${door}/`)).status, (await fetch(`${origin}/${device.key}`, { method: 'POST', body: '{}' })).status], [404, 404, 404]);
});
