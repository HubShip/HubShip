// Check 35: the provisional core with a head in front of every path and still files before it, on an account; and, with
// that one worker, what else only an account can show.
//   node check.mjs up        puts it there under a random name, signs in, and looks at the head
//   node check.mjs names     how a client is answered that names itself in this way or that (1010)
//   node check.mjs back      putting a place back: with a device connected, with a device that moved away, with many rows
//   node check.mjs renew     puts the core as it is now in the same place; what is in it stays
//   node check.mjs eu        a place that is only in the European Union: does everything still find it
//   node check.mjs live      a program of one's own listens on a line, also while the place sleeps
//   node check.mjs press     puts a place back by pressing the button on the screen, in a browser
//   node check.mjs board     the sketch of the guide (docs/guide/board.ja.md), as it stands there, on a real ESP32
//   node check.mjs many      300 devices connected, 30 visiting, a program that reads: 75 minutes, and what it took
//   node check.mjs large     a place of 950 MB (the free plan gives one Object 1 GB) is put back: how long it takes
//   node check.mjs large rows   the same with 20000 hours of values, 60 in each: many small rows (40000 rows written)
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
import { Device } from '../../test/earlier/device.js';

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
if (mode === 'renew') { run(['deploy', '--config', 'worker.json']); await sleep(15_000); say('renewed; the owner is still in', (await call('namespaces')).status); }
if (mode === 'eu') {
  const t = Date.now(), made = await call('namespaces', { name: 'EU', within: 'eu' }); say('made', [made.status, made.data.id?.[0] ?? made.data, `${Date.now() - t} ms`]); const eu = `namespaces/${made.data.id}`;
  const d = (await call(`${eu}/devices`, { name: 'there' })).data, a = Date.now(); say('a device visits', [(await send(d.key, { now: { temp: 5 }, state: { x: 1 } })).status, `${Date.now() - a} ms`]);
  const near = (await call(`${at}/devices`, { name: 'here' })).data, times = async (key) => { const l = []; for (let i = 0; i < 10; i++) { const b = Date.now(); await send(key, { now: { temp: i } }); l.push(Date.now() - b); } return l.sort((x, y) => x - y)[5]; }; say('a visit takes, the middle of ten (ms)', { eu: await times(d.key), here: await times(near.key) });
  const line = new Device(`${s.base.replace('https', 'wss')}/${d.key}`).state({ led: 'on' }).start(); say('a line', await until(async () => (await call(`${eu}/devices/${d.id}`)).data.connected)); line.stop();
  const app = (await call(`${eu}/apps`, { name: 'app', can: 'see' })).data; say('a program with a key', (await fetch(`${s.base}/${app.key}/devices`)).status);
  const f = (await call(`${eu}/flows`, { name: 'f', when: { of: d.id, event: 'x' }, steps: [{ notify: { text: 'heard' } }] })).data; await send(d.key, { events: [{ type: 'x' }] }); say('a Workflow runs', await until(async () => (await call(`${eu}/flows/${f.id}`)).data.runs?.length === 1, 15));
  const m = await call(`${eu}/devices/${d.id}/move`, { to: 'main' }); await send(d.key, { state: { x: 2 } }); say('it moves out of the EU, with its address', [m.status, (await call(`${at}/devices/${m.data.id}`)).data.state?.x]);
  const b = await call(`${at}/devices/${near.id}/move`, { to: made.data.id }); await send(near.key, { state: { y: 1 } }); say('another moves in', [b.status, (await call(`${eu}/devices/${b.data.id}`)).data.state?.y]);
  const out = await fetch(`${s.base}/${s.door}/api/${eu}/export`, { headers: { Cookie: s.cookie } }), text = await out.text(), back = await fetch(`${s.base}/${s.door}/api/import`, { method: 'POST', headers: { Cookie: s.cookie, Origin: s.origin }, body: text }); say('taken out, and in again: still one of the EU', [back.status, (await back.json()).places?.[0]?.[0]]);
}
if (mode === 'live') {
  const d = (await call(`${at}/devices`, { name: 'heard' })).data, app = (await call(`${at}/apps`, { name: 'wall' })).data, got = [], ws = new WebSocket(`${s.base.replace('https', 'wss')}/${app.key}/live`); let closed = null; ws.onmessage = (m) => got.push(JSON.parse(m.data)); ws.onclose = (e) => { closed = e.code; };
  say('it opens', await until(() => ws.readyState === 1)); await send(d.key, { now: { temp: 1 }, state: { on: true } }); say('it hears', [await until(() => got.some((m) => m.v === 1)), got.length]);
  await sleep(30_000); const t = Date.now(); await send(d.key, { now: { temp: 2 } }); say('after half a minute of quiet, when the place has slept', [await until(() => got.some((m) => m.v === 2)), `${Date.now() - t} ms`]);
  await call(`${at}/apps/${app.id}/key`, {}); say('the key is changed: the line ends', [await until(() => closed !== null), closed]);
}
if (mode === 'press') {
  const { chromium } = await import('playwright-core'), browser = await chromium.launch({ executablePath: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync), headless: true }), context = await browser.newContext({ locale: 'ja-JP' }), page = await context.newPage(); page.setDefaultTimeout(60_000);
  try {
    const cut = s.cookie.indexOf('='), box = (t) => page.locator('section').filter({ has: page.getByRole('heading', { name: t, exact: true }) }); page.on('dialog', (d) => d.accept()); await context.addCookies([{ name: s.cookie.slice(0, cut), value: s.cookie.slice(cut + 1).split(';')[0], url: s.origin, secure: true, httpOnly: true, sameSite: 'Strict' }]);
    await page.goto(`${s.base}/${s.door}/#/main/place`); const moments = box('戻せる時点'); await moments.getByLabel('何をする前か', { exact: true }).fill('press'); await moments.getByRole('button', { name: 'いまを控える', exact: true }).click(); const line = moments.getByRole('row').filter({ hasText: 'press' }).first(); await line.waitFor();
    const d = (await call(`${at}/devices`, { name: 'after-press' })).data; await sleep(2000); await line.getByRole('button', { name: 'ここへ戻す', exact: true }).click();
    say('pressed on the screen: what came after is gone', await until(async () => { const r = await call(`${at}/devices/${d.id}`); return r.status === 404; }, 30)); await page.waitForTimeout(3000); say('and the page says', (await page.locator('#said').innerText()).slice(0, 200)); say('a way back is listed', await moments.getByRole('row').count());
  } catch (e) { say('FAILED', e.message.slice(0, 400)); } finally { await browser.close(); }
}
if (mode === 'board') {
  // The blocks of the page, put together as the page says: the pin under the includes, the rest before device.begin.
  // The address and the Wi-Fi reach the compiler from the environment (build_config.toml), not from a file.
  const page = readFileSync(join(root, 'docs/guide/board.ja.md'), 'utf8'), c = [...page.matchAll(/```cpp\n([\s\S]*?)```/g)].map((m) => m[1]), lib = join(root, '..', 'hubship-arduino'), box = join(dir, 'guide'), hold = join(dir, 'done');
  const d = (await call(`${at}/devices`, { name: 'desk' })).data, view = async () => (await call(`${at}/devices/${d.id}`)).data;
  const sketch = c[0].replace('#include <HubShip.h>\n', (x) => x + c[1]).replace('  device.begin(ADDRESS);', (x) => c[2] + c[3] + x).replace('"Wi-Fi の名前"', 'TEST_WIFI_SSID').replace('"Wi-Fi のパスワード"', 'TEST_WIFI_PASSWORD').replace('"wss://<自分のアドレス>/<端末の鍵>"', 'TEST_ADDRESS');
  const whole = sketch.replace(/device\.loop\(\);.*\n/, (x) => x + c[5]); // chapter 9: what it has trouble with
  if (/[<"]自分|Wi-Fi の/.test(sketch) || !sketch.includes('onCommand') || !whole.includes('device.problem()')) throw new Error('the page has changed');
  mkdirSync(box, { recursive: true }); rmSync(hold, { force: true }); writeFileSync(join(box, 'guide.ino'), whole);
  writeFileSync(join(box, 'build_config.toml'), '[defines]\nTEST_WIFI_SSID = "TEST_WIFI_SSID"\nTEST_WIFI_PASSWORD = "TEST_WIFI_PASSWORD"\nTEST_ADDRESS = "TEST_ADDRESS"\n');
  writeFileSync(join(box, 'sketch.yaml'), readFileSync(join(lib, 'tests/device/sketch.yaml'), 'utf8').replaceAll('../../', lib)); writeFileSync(join(box, 'test_guide.py'), `import os, time\ndef test_guide(dut):\n    end = time.time() + 300\n    while not os.path.exists(${JSON.stringify(hold)}) and time.time() < end:\n        try: print('BOARD', dut.expect(r'[^\\r\\n]+', timeout=1).group(0).decode(errors='replace'), flush=True)\n        except Exception as e:\n            if 'TIMEOUT' not in type(e).__name__: raise\n    assert os.path.exists(${JSON.stringify(hold)})\n`);
  const { spawn } = await import('node:child_process'), { openSync } = await import('node:fs'), out = openSync(join(dir, 'board.log'), 'w', 0o600); let ended = null;
  const py = spawn('uv', ['run', '--env-file', '.env', 'pytest', box, '--profile', 'esp32', '-s', '-p', 'no:cacheprovider'], { cwd: join(lib, 'tests'), env: { ...process.env, TEST_ADDRESS: `${s.base.replace('https', 'wss')}/${d.key}` }, stdio: ['ignore', out, out] }); py.on('exit', (code) => { ended = code; });
  say('the board is there', await until(async () => ended !== null || (await view()).connected, 200)); if (ended !== null) throw new Error(`pytest ended with ${ended}: see .check/board.log`);
  const points = async () => (await call(`${at}/datasets/${(await view()).dataset}/points?name=temp`)).data.points ?? []; say('its temperature', await until(async () => (await points()).length > 0, 90) && (await points())[0][1]);
  for (const led of ['on', 'off']) { const t = Date.now(); await call(`${at}/desired`, { to: d.id, set: { led } }); say(`the LED is asked to be ${led}, and says so`, [await until(async () => (await view()).state?.led === led, 20), `${Date.now() - t} ms`]); }
  const o = (await call(`${at}/commands`, { to: d.id, name: 'blink', args: { times: 5 } })).data; say('blink', await until(async () => (await view()).commands.find((x) => x.id === o.id)?.result, 20) && (await view()).commands.find((x) => x.id === o.id).result);
  await call(`${at}/desired`, { to: d.id, set: { every: 10 } }); const n = (await points()).length; await sleep(35_000); say('at a pace of ten seconds, values in 35 s', (await points()).length - n);
  writeFileSync(hold, ''); say('the test ends', await until(() => ended !== null, 60) && ended);
}
if (mode === 'many') {
  // Three places, so that each one's own count is of one thing only: 300 on a line, 30 visiting (both say two values a
  // minute, as the table in docs/guide/costs.ja.md has it), and a program with a key that reads once a minute.
  const N = 300, V = 30, MIN = Number(process.argv[3] ?? 75), place = async (name) => (await call('namespaces', { name: `${name}-${randomBytes(2).toString('hex')}` })).data.id, lines = await place('lines'), visits = await place('visits'), reads = await place('reads'), made = []; let read = 0;
  const add = async (ns, n) => { const l = []; for (let i = 0; i < n; i++) { const r = await call(`namespaces/${ns}/devices`, { name: `d${i}` }); if (r.status !== 200) { say('a device was refused', [i, r]); break; } l.push(r.data); } return l; };
  const heard = {}, note = (...what) => { const k = what.filter((x) => typeof x !== 'number').join(' ').slice(0, 60); heard[k] = (heard[k] ?? 0) + 1; }, two = () => ({ temp: 20 + Math.random(), hum: 50 + Math.random() });
  const a = await add(lines, N), b = await add(visits, V), app = (await call(`namespaces/${reads}/apps`, { name: 'wall', can: 'see' })).data; await add(reads, 1); say('made', [a.length, b.length, Boolean(app?.key)]);
  const used = async () => { const t = Date.now(), g = (await call('budget')).data; return { ms: Date.now() - t, places: Object.fromEntries([['lines', lines], ['visits', visits], ['reads', reads]].map(([k, id]) => { const p = g.places.find((x) => x.id === id); return [k, { used: p.used?.today, day: [p.workerRequests, p.objectRequests, p.rowsWritten], kB: Math.round(p.bytes / 1024) }]; })) }; }; say('before', await used());
  for (const d of a) { made.push(new Device(`${s.base.replace('https', 'wss')}/${d.key}`, { log: note }).onMeasure(two).start()); await sleep(200); } for (const d of b) { made.push(new Device(`${s.base}/${d.key}`, { log: note }).onMeasure(two).start()); await sleep(1000); }
  const on = async () => (await call(`namespaces/${lines}/devices`)).data.devices.filter((d) => d.connected ?? d.online).length; say('connected', await on());
  for (let i = 1; i <= MIN; i++) { await sleep(60_000); const r = await fetch(`${s.base}/${app.key}/devices`).catch(() => null); if (r?.status === 200) read++; if (i % 15 === 0) say(`after ${i} minutes`, { connected: await on(), heard, read, ...(await used()) }); }
  const t = Date.now(), first = (await call(`namespaces/${lines}/devices/${a[0].id}`)).data; say('one device, asked for', `${Date.now() - t} ms`); const pts = (await call(`namespaces/${lines}/datasets/${first.dataset}/points?name=temp`)).data.points?.length; say('its values', pts); for (const d of made) d.stop();
}
if (mode === 'names') {
  const d = (await call(`${at}/devices`, { name: 'names' })).data, url = new URL(`${s.base}/${d.key}`);
  const ask = (ua) => new Promise((ok) => { const r = request(url, { method: 'POST', headers: { ...(ua === null ? {} : { 'User-Agent': ua }), 'Content-Length': 2 } }, (a) => { let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => ok([a.statusCode, a.headers['content-type'] ?? null, a.statusCode === 200 ? 'the product' : t.slice(0, 120), a.headers['retry-after'] ?? null])); }); r.on('error', (e) => ok([e.message])); r.end('{}'); });
  for (const ua of [null, '', 'HubShip-arduino/0.0.0', 'HubShip-js/0.0.0', 'HubShip-python/0.0.0', 'ESP32HTTPClient', 'Python-urllib/3.12', 'python-requests/2.32', 'curl/8.5.0', 'Wget/1.21', 'Go-http-client/2.0', 'Java/17', 'libwww-perl/6.0', 'MicroPython', 'node', 'Mozilla/5.0']) say(ua === null ? '(no User-Agent)' : `"${ua}"`, await ask(ua));
}
if (mode === 'back') {
  const names = async (ns = at) => (await call(`${ns}/devices`)).data.devices.map((d) => d.name).sort(), log = [];
  const on = (await call(`${at}/devices`, { name: 'connected' })).data, away = (await call(`${at}/devices`, { name: 'moves' })).data, many = (await call(`${at}/devices`, { name: 'many' })).data, other = (await call('namespaces', { name: 'Other' })).data.id, comes = (await call(`namespaces/${other}/devices`, { name: 'comes' })).data;
  const line = new Device(`${s.base.replace('https', 'wss')}/${on.key}`, { log: (...x) => log.push(hide(x.join(' '))) }).state({ led: 'before' }).start(); await until(() => log.includes('connected'));
  const COL = Array.from({ length: 15 }, (_, i) => `v${i}`), HOURS = 480; let n = 1;
  for (let h = 0; h < HOURS; h += 40) { const ago = Array.from({ length: 40 }, (_, i) => (HOURS - h - i) * 3600); const r = await send(many.key, { boot: 7, n, have: n, rows: { ago, ...Object.fromEntries(COL.map((c, k) => [c, ago.map((_, i) => (h + i + k) % 50)])) } }); n += 40; if (r.status !== 200) say('refused', r); }
  const count = async () => { const set = (await call(`${at}/devices/${many.id}`)).data.dataset, now = Math.floor(Date.now() / 1000); const r = (await call(`${at}/datasets/${set}/points?name=v3&from=${now - 30 * 86400}&to=${now}&by=hour`)).data; return r.hours?.length ?? r.points?.length ?? r; };
  say('hours kept of one of fifteen values', await count());
  await call(`${at}/moments`, { why: 'large' }); const m = (await call(`${at}/moments`)).data.moments[0].moment;
  const moved = await call(`${at}/devices/${away.id}/move`, { to: other }); say('one device moves to the other place', [moved.status, await names(), await names(`namespaces/${other}`)]);
  const came = await call(`namespaces/${other}/devices/${comes.id}/move`, { to: 'main' }); await call(`${at}/devices`, { name: 'new' }); say('one from there moves here, and a new one is added', [came.status, await names()]);
  await send(many.key, { now: { v3: 999 } }); line.state({ led: 'after' }); line.flush?.(); await until(async () => (await call(`${at}/devices/${on.id}`)).data.state?.led === 'after');
  const t = Date.now(), b = await call(`${at}/back`, { moment: m }), took = Date.now() - t; say('put back', { status: b.status, ms: took, moved: b.data.moved }); say('and it answers again after', { ms: (await count(), Date.now() - t), hours: await count() });
  say('the device that was connected: comes back by itself, and says what it is now', [await until(async () => { const d = (await call(`${at}/devices/${on.id}`)).data; return d.connected && d.state?.led === 'after'; }, 90), (await call(`${at}/devices/${on.id}`)).data.state, log.slice(-3)]); line.stop();
  const there_ = moved.data.id; say('the device that had moved is now in', { here: (await call(`${at}/devices/${away.id}`)).status === 200, there: (await call(`namespaces/${other}/devices/${there_}`)).status === 200 });
  say('the one that had come: its address', (await send(comes.key, { state: { ok: 1 } })).status);
  await send(away.key, { state: { where: 'x' } }); say('what it says goes to there', (await call(`namespaces/${other}/devices/${there_}`)).data.state);
}
if (mode === 'large') {
  // The core as it is, with one more road that makes a place large; the road's name is as long as the door's.
  const f = join(dir, 'worker.json'), w = JSON.parse(readFileSync(f, 'utf8')), road = b64u(randomBytes(32)), core = JSON.stringify(join(root, 'core/src/index.js'));
  writeFileSync(join(dir, 'large.js'), `import core, { Home, Place as Real } from ${core};\nexport { Home };\nconst LONG = 1_900_000, bytes = () => { const b = new Uint8Array(LONG), r = crypto.getRandomValues(new Uint8Array(65536)); for (let i = 0; i < LONG; i += r.length) b.set(r.subarray(0, Math.min(r.length, LONG - i)), i); return b; };\nexport class Place extends Real {\n  more(from, n, again) { this.sql.exec('CREATE TABLE IF NOT EXISTS large (n INTEGER PRIMARY KEY, b BLOB)'); for (let i = from; i < from + n; i++) this.sql.exec(again ? 'UPDATE large SET b = ?1 WHERE n = ?2' : 'INSERT INTO large (b, n) VALUES (?1, ?2)', bytes(), i); return this.size(); }\n  hours(from, n, set, src) { const now = Math.floor(Date.now() / 3600000); for (let i = from; i < from + n; i++) this.values.keep(set, 'v' + i % 10, src, Array.from({ length: 60 }, (_, k) => [(now - 1 - Math.floor(i / 10)) * 3600 + k * 60, Math.round(Math.random() * 1000) / 10])); return { MB: this.sql.databaseSize / 1e6, n: this.sql.exec('SELECT count(*) AS n FROM hours').one().n }; }\n  size() { let n = 0; try { n = this.sql.exec('SELECT count(*) AS n FROM large').one().n; } catch { /* none */ } return { MB: Math.round(this.sql.databaseSize / 1e6), n }; }\n}\nexport default { ...core, async fetch(q, env, ctx) { const u = new URL(q.url); if (u.pathname !== '/' + env.HEAD + '/' + env.ROAD) return core.fetch(q, env, ctx); const g = (k) => Number(u.searchParams.get(k)), p = env.PLACE.getByName(u.searchParams.get('ns')); try { return Response.json(u.searchParams.get('set') ? await p.hours(g('from'), g('n'), u.searchParams.get('set'), u.searchParams.get('src')) : g('n') ? await p.more(g('from'), g('n'), g('again')) : await p.size()); } catch (e) { return Response.json({ error: e.message }); } } };\n`, { mode: 0o600 });
  writeFileSync(f, JSON.stringify({ ...w, main: join(dir, 'large.js'), vars: { ROAD: road } }), { mode: 0o600 }); run(['deploy', '--config', 'worker.json']);
  let well = 0; await until(async () => { const q = await fetch(`${s.base}/${road}?ns=main&n=0`); well = q.headers.get('content-type')?.includes('json') ? well + 1 : 0; return well >= 20; }, 120); // the new one is not everywhere at once
  const ns = (await call('namespaces', { name: 'large' })).data.id, here_ = `namespaces/${ns}`, fill = async (from, n, again = 0) => (await fetch(`${s.base}/${road}?ns=${ns}&from=${from}&n=${n}&again=${again}`)).json(), TOTAL = 500, BY = 5;
  const all = async (again) => { const t = Date.now(); let r; for (let i = 0; i < TOTAL; i += BY) { r = await fill(i, BY, again); if (r.error) { say('stopped', [i, r]); break; } } return [r, `${Math.round((Date.now() - t) / 1000)} s`]; };
  const d = (await call(`${here_}/devices`, { name: 'there' })).data, log = [], line = new Device(`${s.base.replace('https', 'wss')}/${d.key}`, { log: (...x) => log.push([Date.now(), hide(x.join(' '))]) }).state({ led: 'on' }).start(); await until(() => log.length);
  const mark = async (why) => { await call(`${here_}/moments`, { why }); return (await call(`${here_}/moments`)).data.moments.find((m) => m.why === why).moment; };
  const back = async (what, m) => { const extra = (await call(`${here_}/devices`, { name: 'after' })).data; log.length = 0; const t = Date.now(), b = await call(`${here_}/back`, { moment: m }), took = Date.now() - t; let first = null; await until(async () => { const r = await call(`${here_}/devices/${extra.id}`); if (r.status === 404) first ??= Date.now() - t; return first !== null; }, 300); const size = await fill(0, 0); await until(() => log.some(([, x]) => x === 'connected'), 120); say(what, { status: b.status, answered: `${took} ms`, 'as it was': `${first} ms`, size, 'the line is back': log.some(([, x]) => x === 'connected') ? `${log.find(([, x]) => x === 'connected')[0] - t} ms` : false, why: b.status === 200 ? undefined : b.data }); };
  if (process.argv[3] === 'rows') {
    const set = (await call(`${here_}/devices/${d.id}`)).data.dataset, some = async (from, n) => (await fetch(`${s.base}/${road}?ns=${ns}&from=${from}&n=${n}&set=${set}&src=${d.id}`)).json(); let r; const t = Date.now(); for (let i = 0; i < 20_000; i += 500) { r = await some(i, 500); if (r.error) { say('stopped', [i, r]); break; } } say('filled', [r, `${Math.round((Date.now() - t) / 1000)} s`]);
    const m = await mark('rows'), look = async () => { const a = Date.now(), x = await some(0, 0); return { ...x, ms: Date.now() - a }; }; say('holds', await look()); await sleep(20_000); const a = Date.now(); await call(`${here_}/devices`); say('the first answer after 20 s of quiet', `${Date.now() - a} ms`);
    await back('put back, many small rows', m); say('holds', await look()); await back('once more', m); say('holds', await look()); line.stop(); process.exit();
  }
  const small = await mark('small'); say('filled', await all(0)); const full = await mark('full');
  await sleep(20_000); let t = Date.now(); await call(`${here_}/devices`); say('the first answer after 20 s of quiet', `${Date.now() - t} ms`); t = Date.now(); await call(`${here_}/devices`); say('the next', `${Date.now() - t} ms`);
  await back('put back, little has changed since', full); await back('once more', full); say('everything written anew', await all(1)); await back('put back, everything has changed since', full); await back('put back to when it was small', small); line.stop();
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
  const k = (await call(`${at}/devices`, { name: 'stays on' })).data, talk = [], open = new Device(`${s.base.replace('https', 'wss')}/${k.key}`, { log: (...a) => talk.push(`${new Date().toISOString().slice(11, 19)} ${hide(a.join(' '))}`) }).state({ led: 'before' }).start(); await until(() => talk.some((l) => l.endsWith('connected')));
  const one = () => new Promise((ok) => { const r = request(url, { agent, headers: { 'User-Agent': 'HubShip-check/0.0.0' } }, (a) => { let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => { sent++; if (a.statusCode === 429 || a.statusCode === 503) stop ??= { status: a.statusCode, body: t.slice(0, 200), type: a.headers['content-type'], retry: a.headers['retry-after'] ?? null }; ok(); }); }); r.on('error', () => ok()); r.end(); });
  const t = Date.now(), today = new Date().toISOString().slice(0, 10); if (s.spent !== today) await Promise.all(Array.from({ length: 60 }, async () => { while (!stop && sent < 100_500 && Date.now() - t < 1500_000) await one(); })); agent.destroy(); if (s.spent !== today) { s.spent = today; s.spentAt = Date.now(); save(s); }
  while (!stop && Date.now() - s.spentAt < 30 * 60_000) { await sleep(10_000); const n = sent; await new Promise((ok) => { request(url, { headers: { 'User-Agent': 'HubShip-check/0.0.0' } }, (a) => { let b = ''; a.on('data', (c) => { b += c; }); a.on('end', () => { sent = n + 1; if (a.statusCode === 429 || a.statusCode === 503) stop = { status: a.statusCode, body: b.slice(0, 200), type: a.headers['content-type'], retry: a.headers['retry-after'] ?? null, after: `${Math.round((Date.now() - s.spentAt) / 1000)} s` }; ok(); }); }).on('error', () => ok()).end(); }); }
  say('sent', { sent, seconds: Math.round((Date.now() - t) / 1000), stop }); if (!stop) process.exit();
  await sleep(5000); const see = async (what, u, init) => { const r = await fetch(u, init).catch((e) => ({ status: e.message, headers: new Headers(), text: async () => '' })), b = await r.text(); say(what, [r.status, r.headers.get('content-type'), r.headers.get('retry-after'), b.replace(/\s+/g, ' ').slice(0, 160)]); };
  await see('a device visits', `${s.base}/${d.key}`, { method: 'POST', body: '{}' }); await see('the page', `${s.base}/${s.door}/`, { headers: { Accept: 'text/html' } }); await see('a still page, outside the head', `${s.origin}/wp-login.php`);
  for (const [road, u] of [['visits', `${s.base}/${d.key}`], ['a line', `${s.base.replace('https', 'wss')}/${d.key}`]]) { const log = [], x = new Device(u, { log: (...a) => log.push(hide(a.join(' '))) }).measured({ temp: 1 }).start(); await until(() => log.some((l) => /3[56]\d\d s|4\d\d\d s/.test(l)), 60); x.stop(); say(`the library, ${road}`, log.slice(-4)); }
  const held = () => open.waiting ?? null; open.measured({ temp: 42 }); open.flush?.(); await sleep(8000); say('the line that was open before: what it logged, and is a value still held there', [talk.slice(-4), typeof held() === 'function' ? open.waiting() : held()]);
  const from = Date.now(); let back = null; while (!back && Date.now() - from < 90 * 60_000) { await sleep(30_000); const x = await fetch(`${s.base}/${d.key}`, { method: 'POST', body: '{}' }).catch(() => null); if (x?.status === 200) back = new Date().toISOString().slice(11, 19); }
  say('it lets requests in again at (UTC)', back); await sleep(5000); const kept = (await call(`${at}/devices/${k.id}`)).data, set = (await call(`${at}/datasets/${kept.dataset}/points?name=temp`)).data; say('the open line afterwards', [talk.slice(-4), kept.connected, set.points?.map((p) => [new Date(p[0] * 1000).toISOString().slice(11, 19), p[1]])]); open.stop();
}
process.exit();
