// A trial (core/src/made.js): the product deployed straight from the repository, with the settings file at the top
// (wrangler.jsonc) and no Secrets put in. It makes its own keys at its first request. The screen has one random address;
// nobody signs in until a manager makes a passkey, and then everyone does; a Secret named RESET brings the way in back
// to the beginning.   node --test test/self-made.test.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { passkey, sleep } from './local.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8951, origin = `http://127.0.0.1:${PORT}`, host = '127.0.0.1';
const store = mkdtempSync(join(tmpdir(), 'self-made-'));
let child = null;
// Stands in for the repository's main branch: the product reads the newest version number from there.
const HERE = JSON.parse(readFileSync(join(root, 'version.json'), 'utf8')).version;
let latest = JSON.stringify({ version: HERE });
const shelf = createServer((req, res) => { res.setHeader('Connection', 'close'); res.end(latest); });
await new Promise((done) => shelf.listen(0, '127.0.0.1', done));

/** Starts it as Cloudflare's build would deploy it: the settings file at the top of the repository, nothing more. LOCAL: plain HTTP, on this machine only. */
async function start(vars = {}) {
  let log = '';
  child = spawn(process.execPath, [join(root, 'node_modules/.bin/wrangler'), 'dev', '--config', join(root, 'wrangler.jsonc'), '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--persist-to', store,
    ...Object.entries({ LOCAL: '1', LATEST: `http://127.0.0.1:${shelf.address().port}/version.json`, ...vars }).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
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
after(async () => { shelf.close(); await stop(); rmSync(store, { recursive: true, force: true }); });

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
  assert.deepEqual([top.main, top.vars], ['core/src/index.js', { SELF_MADE: '1', LATEST: 'https://raw.githubusercontent.com/HubShip/HubShip/main/version.json' }]);
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts.build.includes('--dry-run'), true, 'what the screen suggests as the build command must do no harm');
});

let door, device, aoi;
const stateOf = async (b) => (await b('state')).data;
const post = (key, body) => fetch(`${origin}/${key}`, { method: 'POST', body: JSON.stringify(body) });

test('deployed with nothing put in: "/" leads to the screen until it has been opened; whoever has the address can do everything', async () => {
  await start();
  for (const path of ['/not-here', '/api/state', `/${'x'.repeat(43)}/`, `/${'x'.repeat(43)}/api/state`]) assert.equal((await fetch(origin + path)).status, 404, path);
  const first = await front();
  [, door] = /^\/([\w-]{43})\/$/.exec(first.to ?? '') ?? [];
  assert.ok(first.status === 302 && door, '"/" leads to the door');
  assert.deepEqual(await front(), first, 'asked twice before the screen was opened: the same door');
  assert.equal((await fetch(`${origin}/${door}/`)).status, 200);

  const me = browser(door);
  assert.deepEqual(await stateOf(me), { version: HERE, signedIn: true, hasPasskey: false, made: true, open: true, first: true, schema: 2, namespaces: [{ id: 'main', name: 'Main', created: 0, can: 'owner' }], passkeys: [], log: (await stateOf(me)).log });
  assert.equal((await stateOf(me)).first, undefined, 'said once');
  assert.deepEqual(await front(), { status: 404, to: null }, 'the screen has been opened: "/" is not there any more');

  // With no signing in, everything works: a device, its key, a Secret. The key it made for itself marks and seals them.
  device = (await me('namespaces/main/devices', { name: 'porch' })).data;
  assert.match(device.key ?? '', /^main\.d/);
  assert.equal((await post(device.key, { state: { temp: 21 } })).status, 200);
  assert.equal((await post(device.key.slice(0, -2) + 'xx', {})).status, 404, 'a made-up key');
  assert.equal((await me('secrets', { name: 'plug_token', value: 'tok-12345' })).status, 200);
  // But nobody can be added: there is no telling people apart yet.
  assert.deepEqual([(await me('accounts', { name: 'Ben', role: 'manager' })).status, (await me('people', { name: 'Ben', reach: { main: 'see' } })).status], [409, 409]);
  assert.deepEqual((await me('accounts')).data, { open: true, managers: [], waiting: [], viewers: [], operators: [] });
});

test('the version is the number in the repository, and a newer one on the main branch is told', async () => {
  const me = browser(door);
  assert.match(HERE, /^\d+\.\d+\.\d+$/);
  assert.deepEqual((await me('updates')).data, { known: true, waiting: [] }, 'the same number: nothing newer');
  const [a, b, c] = HERE.split('.').map(Number);
  latest = JSON.stringify({ version: `${a}.${b + 1}.0` });
  assert.deepEqual((await me('updates')).data, { known: true, waiting: [{ version: `${a}.${b + 1}.0` }] });
  latest = JSON.stringify({ version: `${a}.${b}.${Math.max(c - 1, 0)}` });
  assert.deepEqual((await me('updates')).data.waiting, [], 'an older or equal number is not news');
  latest = 'not a version file';
  assert.equal((await me('updates')).data.known, false);
  latest = JSON.stringify({ version: HERE });
});

test('a manager makes a passkey: from then on everyone signs in, and people can be added as manager or viewer, each by a link that works once', async () => {
  const me = browser(door), key = passkey(host); aoi = { me, key };
  const make = async (b, k, more) => b('passkey/finish', { ...more, ...k.create((await b('passkey/start', more)).data, origin) });
  const signIn = async (b, k) => b('signin/finish', k.get((await b('signin/start', {})).data, origin));
  assert.equal((await make(me, key, {})).status, 400, 'a manager needs a name');
  assert.equal((await make(me, key, { name: 'Aoi' })).status, 200);
  assert.deepEqual([(await stateOf(me)).signedIn, (await stateOf(me)).open], [true, false], 'the browser that made it is in already');
  const stranger = browser(door);
  assert.deepEqual([(await stateOf(stranger)).signedIn, (await stranger('namespaces')).status, (await stranger('passkey/start', { name: 'Eve' })).status], [false, 401, 401], 'the address alone opens nothing now');

  // A second manager.
  const forBen = (await me('accounts', { name: 'Ben', role: 'manager' })).data.code, ben = browser(door), benKey = passkey(host);
  assert.deepEqual((await me('accounts')).data.waiting.map((w) => w.name), ['Ben']);
  assert.equal((await make(ben, benKey, { code: forBen })).status, 200);
  assert.equal((await make(browser(door), passkey(host), { code: forBen })).status, 401, 'the link works once');
  assert.equal((await signIn(ben, benKey)).status, 200);
  assert.deepEqual([(await stateOf(ben)).guest, (await ben('namespaces/main/devices', { name: 'gate' })).status], [undefined, 200], 'a manager does everything');
  // A viewer.
  const forCho = (await me('accounts', { name: 'Cho', role: 'viewer' })).data, cho = browser(door), choKey = passkey(host);
  assert.equal((await make(cho, choKey, { code: forCho.code })).status, 200);
  assert.equal((await signIn(cho, choKey)).status, 200);
  const seen = await stateOf(cho);
  assert.deepEqual([seen.guest, seen.viewer, seen.name, seen.namespaces.map((n) => n.can)], [true, true, 'Cho', ['see']]);
  assert.deepEqual([(await cho('namespaces/main/devices')).status, (await cho('namespaces/main/devices', { name: 'no' })).status, (await cho('accounts')).status, (await cho('door', {})).status], [200, 403, 404, 404], 'a viewer looks, and nothing more');
  // A trial: a third role. An operator sends Commands and sets desired state, and changes nothing else.
  const gate = (await me('namespaces/main/devices')).data.devices.find((d) => d.name === 'gate');
  const forDai = (await me('accounts', { name: 'Dai', role: 'operator' })).data, dai = browser(door), daiKey = passkey(host);
  assert.equal((await make(dai, daiKey, { code: forDai.code })).status, 200);
  assert.equal((await signIn(dai, daiKey)).status, 200);
  const op = await stateOf(dai);
  assert.deepEqual([op.guest, op.operator, op.viewer, op.namespaces.map((n) => n.can)], [true, true, undefined, ['use']]);
  assert.deepEqual([(await dai('namespaces/main/devices')).status, (await dai('namespaces/main/commands', { to: gate.id, name: 'open' })).status, (await dai('namespaces/main/desired', { to: gate.id, set: { lamp: true } })).status],
    [200, 200, 200], 'an operator looks and operates');
  assert.deepEqual([(await dai('namespaces/main/devices', { name: 'no' })).status, (await dai('namespaces/main/controls', { to: gate.id, controls: [] })).status, (await dai('namespaces/main/joining', { many: 1 })).status, (await dai('namespaces/main/settings', { cap: 100 })).status, (await dai('accounts')).status, (await dai('door', {})).status],
    [403, 403, 403, 403, 404, 404], 'and adds no device, writes no definition, issues no URL, changes no setting, sees no people');
  assert.equal((await cho('namespaces/main/commands', { to: gate.id, name: 'open' })).status, 403, 'a viewer does not operate');
  assert.equal((await me('accounts/remove', { id: forDai.id })).status, 200);
  assert.equal((await stateOf(dai)).signedIn, false, 'removed: out');

  // Who is here, and when each was last in.
  const list = (await me('accounts')).data;
  assert.deepEqual([list.managers.map((m) => [m.name, m.used > 0]), list.waiting, list.viewers.map((v) => [v.name, v.passkeys, v.used > 0, v.invited])], [[['Aoi', true], ['Ben', true]], [], [['Cho', 1, true, false]]]);

  // Someone leaves: only they are out. The last manager stays.
  assert.equal((await me('passkey/remove', { id: benKey.id })).status, 200);
  assert.equal((await stateOf(ben)).signedIn, false);
  assert.equal((await me('passkey/remove', { id: key.id })).status, 409, 'the last manager cannot be removed');
  assert.equal((await me('accounts/remove', { id: forCho.id })).status, 200);
  assert.deepEqual([(await stateOf(cho)).signedIn, (await signIn(cho, choKey)).status], [false, 401]);
  assert.deepEqual((await me('accounts')).data.managers.map((m) => m.name), ['Aoi']);
});

test('a new address for the screen: the old one stops at once', async () => {
  const old = door, r = await aoi.me('door', {});
  assert.equal(r.status, 200); door = r.data.door;
  assert.ok(/^[\w-]{43}$/.test(door) && door !== old);
  assert.deepEqual([(await fetch(`${origin}/${old}/`)).status, (await aoi.me('state')).status], [404, 404]);
  const moved = browser(door);
  assert.deepEqual([(await fetch(`${origin}/${door}/`)).status, (await stateOf(moved)).signedIn, (await moved('signin/finish', aoi.key.get((await moved('signin/start', {})).data, origin))).status], [200, false, 200], 'the passkey goes with the domain, not with the address');
  assert.deepEqual(await front(), { status: 404, to: null }, '"/" stays closed');
  aoi.me = moved;
});

test('a new deploy (the same store, a fresh start) keeps the address, the passkey and the keys', async () => {
  await stop(); await start();
  assert.deepEqual(await front(), { status: 404, to: null });
  assert.equal((await post(device.key, { state: { temp: 22 } })).status, 200);
  const back = browser(door);
  assert.deepEqual([(await stateOf(back)).hasPasskey, (await back('signin/finish', aoi.key.get((await back('signin/start', {})).data, origin))).status], [true, 200]);
  // Back to no signing in, from the screen.
  assert.equal((await back('auth/off', {})).status, 200);
  assert.deepEqual([(await stateOf(browser(door))).open, (await browser(door)('accounts')).data.managers], [true, []]);
});

test('RESET, set on the Cloudflare account: a new address shown once at "/", nobody left, and everything in the places still there', async () => {
  const me = browser(door), key = passkey(host);
  assert.equal((await me('passkey/finish', { name: 'Aoi', ...key.create((await me('passkey/start', { name: 'Aoi' })).data, origin) })).status, 200); // someone is signed in again
  await stop(); await start({ RESET: 'the first time' });
  const first = await front(), [, fresh] = /^\/([\w-]{43})\/$/.exec(first.to ?? '') ?? [];
  assert.ok(first.status === 302 && fresh && fresh !== door, '"/" leads to a new door');
  assert.equal((await me('state')).status, 404, 'the old address is gone');
  const now = browser(fresh), s = await stateOf(now);
  assert.deepEqual([s.open, s.first, s.hasPasskey, s.signedIn], [true, true, false, true]);
  assert.deepEqual([(await now('namespaces/main/devices')).data.devices.map((d) => d.name).sort(), (await now('secrets')).data.secrets.map((x) => x.name), (await post(device.key, {})).status], [['gate', 'porch'], ['plug_token'], 200], 'the devices, their keys and the Secrets stay');
  // The same value does it once; another value does it again.
  await stop(); await start({ RESET: 'the first time' });
  assert.deepEqual([(await front()).status, (await stateOf(browser(fresh))).open], [404, true]);
  await stop(); await start({ RESET: 'once more' });
  const again = (await front()).to;
  assert.ok(again && again !== `/${fresh}/`);
  door = again.slice(1, -1);
});

test('with a Secret put in, nothing is made here: it is an install like any other, and this one is closed', async () => {
  await stop(); await start({ MINT_KEY: 'k'.repeat(43), RESET: 'once more' });
  assert.deepEqual([(await front()).status, (await fetch(`${origin}/${door}/`)).status, (await post(device.key, {})).status], [404, 404, 404]);
});
