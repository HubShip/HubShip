// What the tests share: the product running on this machine (wrangler dev), a stand-in distributor, and a
// stand-in passkey: a P-256 key that answers as a browser and an authenticator would. No Cloudflare account.
import { spawn } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newKeys, signReleases } from '../release/sign.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sha = (x) => createHash('sha256').update(x).digest();
export const b64u = (x) => Buffer.from(x).toString('base64url');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Waits until check() says yes, looking again every 200 ms. For what an alarm does: on a busy machine it is late. */
export async function until(check, seconds = 30) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) if (await check()) return true;
  return false;
}

export const DOOR = b64u(randomBytes(32)), UPDATER = b64u(randomBytes(32)), CODE = b64u(randomBytes(32));
const running = [];
export const stopAll = () => { for (const stop of running.splice(0)) stop(); };
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => { stopAll(); process.exit(1); }); // a test that is cut short leaves nothing running

// The distributor, standing in: a folder with a signed list, served on this machine.
export const distributor = newKeys();
export const shelf = mkdtempSync(join(tmpdir(), 'core-shelf-'));
export const shelve = (list, privatePem = distributor.privatePem, options) => {
  writeFileSync(join(shelf, 'releases.json'), JSON.stringify(list));
  for (const r of list) { mkdirSync(join(shelf, r.version), { recursive: true }); writeFileSync(join(shelf, r.version, 'worker.mjs'), '//\n'); }
  signReleases(shelf, privatePem, options);
};
let shelfPort = null;
async function shelfHost() {
  if (shelfPort) return shelfPort;
  const host = createServer((req, res) => { res.setHeader('Connection', 'close'); try { res.end(readFileSync(join(shelf, req.url))); } catch { res.writeHead(404).end(); } });
  await new Promise((r) => host.listen(0, '127.0.0.1', r));
  running.push(() => { host.close(); rmSync(shelf, { recursive: true, force: true }); });
  return (shelfPort = host.address().port);
}

/** One installation: its own port and its own empty store (or that of one before: a.store, after a.stop()). vars: extra
 *  settings, as an install would give them. */
export async function install(port, vars = {}, { ip, version, store = mkdtempSync(join(tmpdir(), 'core-test-')) } = {}) {
  if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) throw new Error(`port ${port} is taken: something is running there already`);
  const all = { DOOR_HASH: sha(DOOR).toString('hex'), UPDATER_HASH: sha(UPDATER).toString('hex'), SETUP_HASH: sha(CODE).toString('hex'), LOCAL: '1',
    MINT_KEY: b64u(randomBytes(32)), SEAL_KEY: b64u(randomBytes(32)), RELEASES: `http://127.0.0.1:${await shelfHost()}`, TRUSTED: distributor.publicKey, ...vars };
  // A trial (check 31): HUBSHIP_HEAD=<a word> starts the product with every path under /<word>/, and with still files in
  // front of it that answer whatever is not under that word. Every test then goes through the head without knowing.
  const head = process.env.HUBSHIP_HEAD ?? '', headed = [];
  if (head) {
    const config = join(store, 'headed.json'); mkdirSync(store, { recursive: true });
    writeFileSync(config, JSON.stringify({ name: 'core-dev', main: join(root, 'core/src/index.js'), compatibility_date: '2026-12-01', send_metrics: false, define: { __VERSION__: '"0.0.0-dev"' },
      durable_objects: { bindings: [{ name: 'HOME', class_name: 'Home' }, { name: 'PLACE', class_name: 'Place' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Home', 'Place'] }],
      assets: { directory: join(root, 'core/still'), binding: 'ASSETS', run_worker_first: [`/${head}/*`], not_found_handling: '404-page' } }));
    headed.push('--config', config, '--var', `HEAD:${head}`);
  }
  const child = spawn(process.execPath, [join(root, 'node_modules/.bin/wrangler'), 'dev', ...headed, '--port', String(port), '--inspector-port', String(port + 1000), '--persist-to', store, ...(ip ? ['--ip', ip] : []), ...(version ? ['--define', `__VERSION__:${JSON.stringify(version)}`] : []),
    ...Object.entries(all).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
  { cwd: join(root, 'core'), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  running.push(() => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } rmSync(store, { recursive: true, force: true }); });
  const origin = `http://127.0.0.1:${port}`, base = origin + (head ? `/${head}` : '');
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${base}/${UPDATER}`)).ok) break; } catch { /* not up yet */ }
    if (i > 360) { stopAll(); throw new Error('the product did not start:\n' + log); } // three minutes: a busy machine is slow, not broken
    await sleep(500);
  }
  // A browser, as far as the product can tell: it keeps the cookie and says where it is.
  const browser = () => {
  let cookie = '';
  const call = async (path, body, { origin: from = origin, raw = false } = {}) => {
    const r = await fetch(`${base}/${DOOR}/api/${path}`, body === undefined
      ? { headers: { Cookie: cookie } }
      : { method: 'POST', headers: { Cookie: cookie, Origin: from, 'Content-Type': 'application/json' }, body: raw ? body : JSON.stringify(body) });
    const set = r.headers.get('Set-Cookie');
    if (set) cookie = set.split(';')[0];
    const text = await r.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* a download */ }
    return { status: r.status, data, headers: r.headers };
  };
  return { call, forget: () => { cookie = ''; } };
  };
  const { call, forget } = browser();
  const stop = async () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.on('exit', r)); };
  const me = { base, origin, head, browser, store, vars: all, stop, ws: `ws://127.0.0.1:${port}${head ? `/${head}` : ''}`, host: '127.0.0.1', call, forget, log: () => log };
  /** Makes the first passkey with the set-up code and signs in: an owner, ready to work. */
  me.owner = async () => {
    const key = passkey(me.host);
    await call('passkey/finish', { code: CODE, ...key.create((await call('passkey/start', { code: CODE })).data, origin) });
    const r = await call('signin/finish', key.get((await call('signin/start', {})).data, origin));
    if (r.status !== 200) throw new Error('could not sign in');
    return key;
  };
  return me;
}

/** A passkey that lives in a test. */
export function passkey(host) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const id = randomBytes(20);
  let count = 0;
  const authData = (flags, tail = Buffer.alloc(0)) => {
    const n = Buffer.alloc(4);
    n.writeUInt32BE(count);
    return Buffer.concat([sha(host), Buffer.from([flags]), n, tail]);
  };
  const client = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  return {
    id: b64u(id),
    create(options, origin) {
      const len = Buffer.alloc(2);
      len.writeUInt16BE(id.length);
      return {
        clientDataJSON: b64u(client('webauthn.create', options.challenge, origin)),
        authenticatorData: b64u(authData(0x45, Buffer.concat([Buffer.alloc(16), len, id, Buffer.from('a0', 'hex')]))),
        publicKey: b64u(publicKey.export({ type: 'spki', format: 'der' })),
      };
    },
    get(options, origin, { flags = 0x05, bump = 0 } = {}) {
      count += bump;
      const c = client('webauthn.get', options.challenge, origin), a = authData(flags);
      return { id: b64u(id), clientDataJSON: b64u(c), authenticatorData: b64u(a), signature: b64u(sign('sha256', Buffer.concat([a, sha(c)]), privateKey)) };
    },
  };
}
