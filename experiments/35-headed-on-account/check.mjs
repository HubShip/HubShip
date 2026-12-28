// Check 35: the provisional core with a head in front of every path and still files before it, on an account; and, with
// that one worker, what else only an account can show.
//   node check.mjs up        puts it there under a random name, signs in, and looks at the head
//   node check.mjs names     how a client is answered that names itself in this way or that (1010)
//   node check.mjs back      putting a place back: with a device connected, with a device that moved away, with many rows
//   node check.mjs before    notes a moment and values, for: node check.mjs hours (some hours later)
//   node check.mjs quota     uses up the free requests of the day (only just before 09:00 in Japan), and looks at the answers
//   node check.mjs down      takes it away
// The name, the keys, the cookie and the address stay in .check/ (never in git) and are not printed.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Agent, request } from 'node:https';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Device } from '../../clients/js/device.js';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..'), dir = join(here, '.check'), file = join(dir, 'state.json'), mode = process.argv[2];
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64u = (x) => Buffer.from(x).toString('base64url'), hash = (x) => createHash('sha256').update(x).digest('hex');
const hide = (t) => String(t).replace(/https?:\/\/[^\s"]+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>'), run = (args) => execFileSync(join(root, 'node_modules', '.bin', 'wrangler'), args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const load = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null), save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(file, JSON.stringify(s) + '\n', { mode: 0o600 }); };
let s = load(); const say = (what, got) => console.log(hide(`${what}: ${JSON.stringify(got)}`));
const down = () => { try { run(['delete', '--name', s.name, '--force']); rmSync(dir, { recursive: true, force: true }); console.log('worker: removed'); } catch (e) { console.log(`worker: NOT removed: ${hide(e.stderr || e.message).slice(-200)}`); process.exitCode = 1; } };
const call = async (path, body) => { const r = await fetch(`${s.base}/${s.door}/api/${path}`, body === undefined ? { headers: { Cookie: s.cookie ?? '' } } : { method: 'POST', headers: { Cookie: s.cookie ?? '', Origin: s.origin }, body: JSON.stringify(body) }), set = r.headers.get('Set-Cookie'); if (set) { s.cookie = set.split(';')[0]; save(s); } const t = await r.text(); try { return { status: r.status, data: JSON.parse(t) }; } catch { return { status: r.status, data: t.slice(0, 60) }; } };
const at = 'namespaces/main', send = async (key, m) => { const r = await fetch(`${s.base}/${key}`, { method: 'POST', body: JSON.stringify(m) }); return { status: r.status, body: await r.json().catch(() => null) }; };
const until = async (f, sec = 30) => { for (let i = 0; i < sec * 2; i++) { if (await f()) return true; await sleep(500); } return false; };

if (mode === 'up') {
  if (s) throw new Error('.check/ already holds one: node check.mjs down');
  s = { name: `check-${randomBytes(6).toString('hex')}`, head: b64u(randomBytes(9)).replace(/[-_]/g, 'x'), door: b64u(randomBytes(32)) }; save(s);
  const code = b64u(randomBytes(32));
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ HEAD: s.head, DOOR_HASH: hash(s.door), UPDATER_HASH: hash(randomBytes(32)), SETUP_HASH: hash(code), MINT_KEY: b64u(randomBytes(32)), SEAL_KEY: b64u(randomBytes(32)) }), { mode: 0o600 });
  writeFileSync(join(dir, 'worker.json'), JSON.stringify({ name: s.name, main: join(root, 'core/src/index.js'), compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, define: { __VERSION__: '"0.0.0-dev"' }, observability: { enabled: false },
    durable_objects: { bindings: [{ name: 'HOME', class_name: 'Home' }, { name: 'PLACE', class_name: 'Place' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Home', 'Place'] }],
    assets: { directory: join(root, 'core/still'), binding: 'ASSETS', run_worker_first: [`/${s.head}/*`], not_found_handling: '404-page' } }));
  try {
    s.origin = run(['deploy', '--config', 'worker.json', '--secrets-file', 'secrets.json']).match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)[0]; s.base = `${s.origin}/${s.head}`; save(s);
    const { passkey } = await import('../../test/local.mjs'), key = passkey(new URL(s.origin).hostname);
    let well = 0; await until(async () => { const ok = (await call('passkey/start', { code })).data?.challenge && (await fetch(`${s.origin}/x`)).headers.get('content-type') === 'text/html'; well = ok ? well + 1 : 0; return well >= 20; }, 120); // for a while after a first deploy, some answers are still Cloudflare's own "nothing here yet"
    const made = await call('passkey/finish', { code, ...key.create((await call('passkey/start', { code })).data, s.origin) }); const inside = await call('signin/finish', key.get((await call('signin/start', {})).data, s.origin));
    say('the owner is in, through the head', [made.status, inside.status]); if (inside.status !== 200) throw new Error(JSON.stringify([made.data, inside.data]));
    const look = async (path, init) => { const r = await fetch(s.origin + path, init), t = await r.text(); return [r.status, r.headers.get('content-type'), createHash('sha256').update(t).digest('hex').slice(0, 8)]; };
    say('a path that is none, outside the head', await look('/wp-login.php')); say('a path that is none, under the head', await look(`/${s.head}/wp-login.php`)); say('the door without the head', await look(`/${s.door}/`)); say('the door under the head', (await look(`/${s.head}/${s.door}/`)).slice(0, 2)); say('POST outside', await look('/x', { method: 'POST' }));
    const d = (await call(`${at}/devices`, { name: 'one' })).data; say('a device visits', (await send(d.key, { now: { temp: 21 } })).status);
    const line = new Device(`${s.base.replace('https', 'wss')}/${d.key}`).state({ led: 'on' }).start(); say('a device on a line', await until(async () => (await call(`${at}/devices/${d.id}`)).data.connected)); line.stop();
    const app = (await call(`${at}/apps`, { name: 'app', can: 'see' })).data; say('a program with a key', (await fetch(`${s.base}/${app.key}/devices`)).status);
  } catch (e) { console.log('FAILED', hide(e.stderr || e.stack).slice(-600)); down(); process.exitCode = 1; } finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
  process.exit();
}
if (!s) throw new Error('nothing is there: node check.mjs up');
if (mode === 'down') { down(); process.exit(); }
if (mode === 'names') {
  const d = (await call(`${at}/devices`, { name: 'names' })).data, url = new URL(`${s.base}/${d.key}`);
  const ask = (ua) => new Promise((ok) => { const r = request(url, { method: 'POST', headers: { ...(ua === null ? {} : { 'User-Agent': ua }), 'Content-Length': 2 } }, (a) => { let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => ok([a.statusCode, a.headers['content-type'] ?? null, a.statusCode === 200 ? 'the product' : t.slice(0, 120), a.headers['retry-after'] ?? null])); }); r.on('error', (e) => ok([e.message])); r.end('{}'); });
  for (const ua of [null, '', 'HubShip-arduino/0.0.0', 'HubShip-js/0.0.0', 'HubShip-python/0.0.0', 'ESP32HTTPClient', 'Python-urllib/3.12', 'python-requests/2.32', 'curl/8.5.0', 'Wget/1.21', 'Go-http-client/2.0', 'Java/17', 'libwww-perl/6.0', 'MicroPython', 'node', 'Mozilla/5.0']) say(ua === null ? '(no User-Agent)' : `"${ua}"`, await ask(ua));
}
if (mode === 'back') {
  const names = async (ns = at) => (await call(`${ns}/devices`)).data.devices.map((d) => d.name).sort(), log = [];
  const on = (await call(`${at}/devices`, { name: 'connected' })).data, away = (await call(`${at}/devices`, { name: 'moves' })).data, many = (await call(`${at}/devices`, { name: 'many' })).data, other = (await call('namespaces', { name: 'Other' })).data.id;
  const line = new Device(`${s.base.replace('https', 'wss')}/${on.key}`, { log: (...x) => log.push(hide(x.join(' '))) }).state({ led: 'before' }).start(); await until(() => log.includes('connected'));
  const COL = Array.from({ length: 15 }, (_, i) => `v${i}`), HOURS = 480; let n = 1;
  for (let h = 0; h < HOURS; h += 40) { const ago = Array.from({ length: 40 }, (_, i) => (HOURS - h - i) * 3600); const r = await send(many.key, { boot: 7, n, have: n, rows: { ago, ...Object.fromEntries(COL.map((c, k) => [c, ago.map((_, i) => (h + i + k) % 50)])) } }); n += 40; if (r.status !== 200) say('refused', r); }
  const count = async () => { const set = (await call(`${at}/devices/${many.id}`)).data.dataset, now = Math.floor(Date.now() / 1000); const r = (await call(`${at}/datasets/${set}/points?name=v3&from=${now - 30 * 86400}&to=${now}&by=hour`)).data; return r.hours?.length ?? r.points?.length ?? r; };
  say('hours kept of one of fifteen values', await count());
  await call(`${at}/moments`, { why: 'large' }); const m = (await call(`${at}/moments`)).data.moments[0].moment;
  const moved = await call(`${at}/devices/${away.id}/move`, { to: other }); say('one device moves to the other place', [moved.status, await names(), await names(`namespaces/${other}`)]);
  await send(many.key, { now: { v3: 999 } }); line.state({ led: 'after' }); line.flush?.(); await until(async () => (await call(`${at}/devices/${on.id}`)).data.state?.led === 'after');
  const t = Date.now(), b = await call(`${at}/back`, { moment: m }), took = Date.now() - t; say('put back', { status: b.status, ms: took }); say('and it answers again after', { ms: (await count(), Date.now() - t), hours: await count() });
  say('the device that was connected: comes back by itself, and says what it is now', [await until(async () => { const d = (await call(`${at}/devices/${on.id}`)).data; return d.connected && d.state?.led === 'after'; }, 90), (await call(`${at}/devices/${on.id}`)).data.state, log.slice(-3)]); line.stop();
  say('the device that had moved is now in', { here: (await names()).includes('moves'), there: (await names(`namespaces/${other}`)).includes('moves') });
  await send(away.key, { state: { where: 'x' } }); const where = async (ns) => { const d = (await call(`${ns}/devices`)).data.devices.find((x) => x.name === 'moves'); return d ? Boolean((await call(`${ns}/devices/${d.id}`)).data.state?.where) : null; }; say('what it says goes to', { here: await where(at), there: await where(`namespaces/${other}`) });
}
if (mode === 'before' || mode === 'hours') {
  if (mode === 'before') { s.clock = (await call(`${at}/devices`, { name: 'clock' })).data; s.marks = []; }
  const v = (s.marks.at(-1)?.v ?? 0) + 1; await send(s.clock.key, { state: { v } }); await sleep(1500); s.marks.push({ v, at: Date.now(), moment: (await call(`${at}/moment`)).data.moment }); save(s); say('marks', s.marks.map((m) => [m.v, Math.round((Date.now() - m.at) / 60000)]));
  if (mode === 'hours') {
    for (const m of s.marks.slice(0, -1)) for (const after of [30, 60, 75, 90, 105, 120, 180]) { const ago = Math.round((Date.now() - m.at) / 1000) - after, r = (await call(`${at}/moment?ago=${ago}`)).data; say(`the name of ${after} s after mark ${m.v} (${Math.round(ago / 60)} min ago) holds it`, r.moment ? r.moment >= m.moment : r); }
    const m = s.marks[0], b = await call(`${at}/back`, { ago: Math.round((Date.now() - m.at) / 1000) - 300 }); say('put back by time, to five minutes after mark 1', [b.status, (await call(`${at}/devices/${s.clock.id}`)).data.state]);
  }
}
if (mode === 'quota') {
  const left = Math.round((new Date().setUTCHours(24, 0, 0, 0) - Date.now()) / 60000); if (left > 45) throw new Error(`only in the last 45 minutes before the day of Cloudflare ends (${left} left)`);
  const d = (await call(`${at}/devices`, { name: 'quota' })).data, agent = new Agent({ keepAlive: true, maxSockets: 60 }), url = `${s.base}/`; let sent = 0, stop = null;
  const one = () => new Promise((ok) => { const r = request(url, { agent, headers: { 'User-Agent': 'HubShip-check/0.0.0' } }, (a) => { let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => { sent++; if (a.statusCode === 429 || a.statusCode === 503) stop ??= { status: a.statusCode, body: t.slice(0, 200), type: a.headers['content-type'], retry: a.headers['retry-after'] ?? null }; ok(); }); }); r.on('error', () => ok()); r.end(); });
  const t = Date.now(); await Promise.all(Array.from({ length: 60 }, async () => { while (!stop && sent < 100_500 && Date.now() - t < 1500_000) await one(); })); agent.destroy();
  say('sent', { sent, seconds: Math.round((Date.now() - t) / 1000), stop }); if (!stop) process.exit();
  await sleep(5000); const see = async (what, u, init) => { const r = await fetch(u, init).catch((e) => ({ status: e.message, headers: new Headers(), text: async () => '' })), b = await r.text(); say(what, [r.status, r.headers.get('content-type'), r.headers.get('retry-after'), b.replace(/\s+/g, ' ').slice(0, 160)]); };
  await see('a device visits', `${s.base}/${d.key}`, { method: 'POST', body: '{}' }); await see('the page', `${s.base}/${s.door}/`, { headers: { Accept: 'text/html' } }); await see('a still page, outside the head', `${s.origin}/wp-login.php`);
  for (const [road, u] of [['visits', `${s.base}/${d.key}`], ['a line', `${s.base.replace('https', 'wss')}/${d.key}`]]) { const log = [], x = new Device(u, { log: (...a) => log.push(hide(a.join(' '))) }).measured({ temp: 1 }).start(); await until(() => log.some((l) => /3[56]\d\d s|4\d\d\d s/.test(l)), 60); x.stop(); say(`the library, ${road}`, log.slice(-4)); }
}
process.exit();
