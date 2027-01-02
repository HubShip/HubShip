// What the tests share: the product running on this machine (wrangler dev), and a passkey that answers as a browser and an
// authenticator would. No Cloudflare account.
import { spawn } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sha = (x) => createHash('sha256').update(x).digest();
export const b64u = (x) => Buffer.from(x).toString('base64url');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Waits until check() says something, looking again every 100 ms. */
export async function until(check, seconds = 20) {
  for (const end = Date.now() + seconds * 1000; ;) { const x = await check(); if (x) return x; if (Date.now() > end) throw new Error('it did not happen: ' + check); await sleep(100); }
}
const running = [];
export const stopAll = () => { for (const stop of running.splice(0)) stop(); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => { stopAll(); process.exit(1); }); // a test that is cut short leaves nothing running
const free = () => new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });

/** One HubShip: its own port and its own empty store (or that of one before: store, after stop()). */
export async function start(o = {}) { return process.env.HUBSHIP_AT ? there(process.env.HUBSHIP_AT) : here(o); }
/** One that is deployed already: HUBSHIP_AT names a file that only the owner can read, with its console URL (or, before it was ever opened, its address with CONSOLE_PATH). */
function there(file) {
  const url = new URL(readFileSync(file, 'utf8').trim()), hub = { origin: url.origin, log: () => '', stop: async () => {} };
  return dress(hub, url.pathname, url.pathname.split('/').length === 3 ? (console_) => writeFileSync(file, console_ + '\n', { mode: 0o600 }) : url.href);
}
async function here({ vars = {}, store = mkdtempSync(join(tmpdir(), 'hubship-')), port, lan = false, main } = {}) {
  port ??= await free();
  const child = spawn(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'dev', ...(main ? [main] : []), '--config', join(root, 'core/wrangler.jsonc'), '--port', String(port), '--inspector-port', String(await free()), '--persist-to', store, ...(lan ? ['--ip', '0.0.0.0'] : []),
    ...Object.entries({ LOCAL: '1', ...vars }).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
  { cwd: join(root, 'core'), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = ''; for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { log += d; });
  let meant = false; const kill = () => { meant = true; try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } };
  child.on('exit', (code, signal) => { if (!meant) console.error(`HubShip stopped by itself (${code ?? signal}):\n` + log.slice(-3000).replace(/\/[pcsdawf][\w-]{44}/g, '/…')); }); // says why, if it ever happens in the middle of a test
  running.push(() => { kill(); rmSync(store, { recursive: true, force: true }); });
  const origin = `http://127.0.0.1:${port}`;
  for (const end = Date.now() + 120_000; ; await sleep(200)) {
    if ((await fetch(`${origin}/none`).then((r) => r.status, () => 0)) === 404) break;
    if (Date.now() > end || child.exitCode !== null) { stopAll(); throw new Error('it did not start:\n' + log); }
  }
  const hub = { origin, store, log: () => log, stop: async () => { kill(); if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.on('exit', r)); } };
  return dress(hub, '/console/');
}
function dress(hub, entrance, known) {
  const { origin } = hub;
  /** The console, as a browser sees it: it keeps the cookie, and says where it is. */
  hub.browser = () => {
    let cookie = '';
    const call = async (path, body, { from = origin } = {}) => {
      const raw = body instanceof Uint8Array || typeof body === 'string';
      const r = await fetch(`${hub.console}api/${path}`, body === undefined ? { headers: { Cookie: cookie } } : { method: 'POST', headers: { Cookie: cookie, Origin: from }, body: raw ? body : JSON.stringify(body) });
      const set = r.headers.get('Set-Cookie'); if (set) cookie = set.split(';')[0];
      const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch { /* a download */ }
      return { status: r.status, data, headers: r.headers };
    };
    return { call, get: async (path) => (await call(path)).data, forget: () => { cookie = ''; }, cookie: () => cookie };
  };
  Object.assign(hub, hub.browser());
  /** Opens the console for the first time, as its path alone leads there; then the URLs are known. */
  hub.open = async () => {
    if (typeof known === 'string') hub.console = known;
    else { const r = await fetch(origin + entrance, { redirect: 'manual' }); if (r.status !== 302) throw new Error(`the path of the console answered ${r.status}`); hub.console = origin + r.headers.get('Location'); known?.(hub.console); }
    await hub.get('state');
    const c = await hub.get('connections'); hub.shared = `${origin}/${c.shared[0].url}`; hub.connect = `${origin}/${c.connect[0].url}`;
    return hub;
  };
  hub.key = async (can = 'move', name = 'test') => `${origin}/${(await hub.call('keys', { name, can })).data.url}`;
  return hub;
}
export const post = async (url, body, headers = {}) => { const r = await fetch(url, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }); return { status: r.status, data: await r.json().catch(() => null), headers: r.headers }; };
export const get = async (url) => { const r = await fetch(url); return { status: r.status, data: await r.json().catch(() => null), headers: r.headers }; };

/** A passkey that lives in a test. */
export function passkey(host = '127.0.0.1') {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), id = randomBytes(20); let count = 0;
  const auth = (flags, tail = Buffer.alloc(0)) => { const n = Buffer.alloc(4); n.writeUInt32BE(count); return Buffer.concat([sha(host), Buffer.from([flags]), n, tail]); };
  const client = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  return {
    id: b64u(id),
    create(o, origin) { const len = Buffer.alloc(2); len.writeUInt16BE(id.length); return { clientDataJSON: b64u(client('webauthn.create', o.challenge, origin)), authenticatorData: b64u(auth(0x45, Buffer.concat([Buffer.alloc(16), len, id, Buffer.from('a0', 'hex')]))), publicKey: b64u(publicKey.export({ type: 'spki', format: 'der' })) }; },
    get(o, origin, { flags = 0x05, bump = 0 } = {}) { count += bump; const c = client('webauthn.get', o.challenge, origin), a = auth(flags); return { id: b64u(id), clientDataJSON: b64u(c), authenticatorData: b64u(a), signature: b64u(sign('sha256', Buffer.concat([a, sha(c)]), privateKey)) }; },
  };
}
