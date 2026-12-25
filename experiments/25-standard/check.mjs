// Check 25: how far the hub goes by itself, counted from end to end with a real browser.
//   node check.mjs local      on this machine (no account)
//   node check.mjs deploy     puts one worker on the account, under a random name
//   node check.mjs account    the same steps against it; what Cloudflare ran for each step comes from "wrangler tail"
//   node check.mjs delete     takes it away again
// The name, the key and the address stay in .check/ (never in git) and are not printed.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), stateFile = join(dir, 'state.json');
const wrangler = join(here, '..', '..', 'node_modules', '.bin', 'wrangler');
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hide = (t) => String(t).replace(/https?:\/\/\S+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>');
const mode = process.argv[2];
const run = (args) => execFileSync(wrangler, args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };

if (mode === 'deploy') {
  if (load()) throw new Error('.check/ already holds a deployment: delete it first');
  const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') };
  save(state);
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
  writeFileSync(join(dir, 'hub.json'), JSON.stringify({ name: state.name, main: '../src/index.js', compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, observability: { enabled: true },
    assets: { directory: '../public' }, durable_objects: { bindings: [{ name: 'PLACE', class_name: 'Place' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Place'] }] }, null, 2));
  let out;
  try { out = run(['deploy', '--config', join(dir, 'hub.json'), '--secrets-file', join(dir, 'secrets.json')]); } catch (e) { console.error(hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-8).join('\n')); process.exit(1); }
  state.address = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
  if (!state.address) throw new Error('deployed, but there is no address');
  save(state);
  console.log('deployed: one worker');
  process.exit(0);
}
if (mode === 'delete') {
  const state = load();
  if (!state) throw new Error('nothing is deployed from here');
  try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); console.log('worker: removed'); } catch (e) { console.log(`worker: FAILED ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300)}`); process.exit(1); }
  process.exit(0);
}
if (mode !== 'local' && mode !== 'account') { console.error('usage: check.mjs local | deploy | account | delete'); process.exit(2); }

const local = mode === 'local', state = local ? { key: randomBytes(16).toString('hex') } : load();
if (!state) throw new Error('deploy first');
const PORT = 8825, base = local ? `http://127.0.0.1:${PORT}` : state.address, auth = { Authorization: `Bearer ${state.key}` };
const tag = Date.now().toString(36).slice(-4);
const pace = () => (local ? null : sleep(1200)); // "wrangler tail" drops records of requests that follow each other closely
let server, persist, tail, heard = '', browser;
const marks = [], mark = (what) => marks.push([what, Date.now()]);
const post = async (path, body) => { const r = await fetch(base + path, { method: 'POST', headers: auth, body: JSON.stringify(body) }); await pace(); return r.status === 200 ? r.json() : { failed: r.status }; };
// A connection that stays: a device, or one more screen.
const connect = (path) => new Promise((ok, no) => {
  const ws = new WebSocket(`${base.replace(/^http/, 'ws')}${path}?key=${state.key}`), got = [];
  ws.onmessage = (m) => { got.push(m.data); ws.waiting?.(m.data); ws.waiting = null; };
  ws.onopen = () => ok({ ws, got, closed: () => ws.readyState !== 1, say: (text) => new Promise((answered) => { ws.waiting = answered; ws.send(text); setTimeout(() => answered(null), 10_000); }) });
  ws.onerror = () => no(new Error('a connection failed'));
});

try {
  if (local) {
    persist = mkdtempSync(join(tmpdir(), 'check-25-'));
    server = spawn(wrangler, ['dev', '--port', String(PORT), '--inspector-port', '9825', '--persist-to', persist, '--var', `CHECK_KEY:${state.key}`], { cwd: here, env, stdio: 'ignore', detached: true });
  } else {
    tail = spawn(wrangler, ['tail', state.name, '--format', 'json'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'ignore'], detached: true });
    tail.stdout.on('data', (d) => { heard += d; });
  }
  for (let good = 0, i = 0; good < (local ? 1 : 15); i++) { // a new worker is not everywhere at once
    let ok = false;
    try { const r = await fetch(`${base}/screens`, { headers: auth }); ok = r.status === 200 && (await r.text()).length < 100; } catch { /* not up yet */ }
    good = ok ? good + 1 : 0;
    if (i > 600) throw new Error('the worker does not answer');
    await sleep(local ? 500 : 1000);
  }
  const nowH = Math.floor(Date.now() / 3_600_000), today = Math.floor(nowH / 24), rawFrom = (today - 2) * 24, out = { where: local ? 'this machine' : 'account', steps: [] };

  // What is there: ten names. A year of daily summaries, 30 days of hourly summaries, and every value since the day before yesterday.
  mark('prepare');
  let written = 0;
  for (let i = 0; i < 10; i++) for (const body of [{ from: (today - 365) * 24, hours: 0, days: 365 }, { from: nowH - 720, hours: rawFrom - (nowH - 720), raw: false }, { from: rawFrom, hours: nowH + 1 - rawFrom, raw: true }]) written += (await post('/seed', { name: `s${i}`, ...body })).written ?? 0;
  out.rowsWrittenToPrepare = written;

  const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
  if (!CHROME) throw new Error('no Chrome on this machine');
  const { chromium } = await import('playwright-core');
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const context = await browser.newContext(), page = await context.newPage();
  const board = (p, fn, ...args) => p.evaluate(([f, a]) => window.board[f](...a), [fn, args]);
  const step = async (what, fn, ...args) => { mark(what); const r = await board(page, fn, ...args); out.steps.push({ what, ...r }); await pace(); return r; };
  const day = (d) => `/d/day?d=${d}`, range = (kind, from, hours) => `/d/range?kind=${kind}&from=${from}&hours=${hours}`;

  // 1. The page itself: a file, no key, no values.
  mark('the page');
  const opened = await page.goto(`${base}/board/#${state.key}`);
  out.thePage = { status: opened.status(), withoutAKey: (await fetch(`${base}/board/`)).status, valuesWithoutAKey: (await fetch(`${base}${day(today)}`)).status };
  await pace();

  // 2. Days.
  await step('today, first time', 'open', day(today));
  await step('today, again within the minute', 'open', day(today));
  mark('the page, loaded again'); await page.reload(); await pace();
  await step('today, after loading the page again', 'open', day(today));
  await step('yesterday, first time', 'open', day(today - 1));
  await step('yesterday, again', 'open', day(today - 1));
  const other = await context.newPage();
  mark('another tab'); await other.goto(`${base}/board/#${state.key}`); await pace();
  mark('yesterday, in another tab'); out.steps.push({ what: 'yesterday, in another tab', ...(await board(other, 'open', day(today - 1))) }); await pace();
  await other.close();
  await step('yesterday, with "refresh" pressed', 'open', day(today - 1), 'reload');
  await step('the day before yesterday, first time', 'open', day(today - 2));

  // 3. Longer stretches, as summaries.
  await step('7 days by the hour, first time', 'open', range('hours', nowH - 168, 168));
  await step('7 days by the hour, again', 'open', range('hours', nowH - 168, 168));
  await step('30 days by the hour, first time', 'open', range('hours', nowH - 720, 720));
  await step('a year by the day, first time', 'open', range('days', (today - 365) * 24, 8760));

  // 4. Narrowing down what is already in the browser.
  await step('yesterday, to narrow it down', 'open', day(today - 1));
  const asked = await board(page, 'requestsForValues');
  mark('narrowing down');
  out.narrowing = { threeGraphsOfTen: await board(page, 'filter', ['s0', 's3', 's7'], 0), threeGraphsLastSixHours: await board(page, 'filter', ['s0', 's3', 's7'], 6 * 3600), allAgain: await board(page, 'filter', Array.from({ length: 10 }, (_, i) => `s${i}`), 0) };
  out.narrowing.requestsItTook = (await board(page, 'requestsForValues')) - asked;
  await pace();

  // 5. Left open: a device sends a value a second, and the page draws each one as it comes.
  mark('the screen connects'); await board(page, 'live'); await pace();
  mark('the device connects'); const device = await connect('/device'); await pace();
  mark('30 values, one a second, one screen');
  const told = [];
  for (let i = 0; i < 30; i++) { told.push(await device.say(JSON.stringify({ n: `s${i % 10}`, v: 20 + i / 10 }))); await sleep(1000); }
  const seen = await page.evaluate(() => ({ arrived: window.board.state.live, lastDrawMs: window.board.state.lastDrawMs }));
  out.live = { sent: 30, arrivedAtThePage: seen.arrived, drawingAllTenGraphsEachTimeMs: seen.lastDrawMs, screensToldEachTime: [...new Set(told)].join(','), requestsForValuesItTook: (await board(page, 'requestsForValues')) - asked };

  // 6. Twenty more screens.
  mark('20 more screens connect');
  const screens = [];
  for (let i = 0; i < 20; i++) { screens.push(await connect('/live')); await sleep(local ? 20 : 300); }
  await pace();
  out.manyScreens = { connected: (await fetch(`${base}/screens`, { headers: auth }).then((r) => r.json())).screens };
  await pace();
  mark('10 values, one a second, 21 screens');
  const toldMany = [];
  for (let i = 0; i < 10; i++) { toldMany.push(await device.say(JSON.stringify({ n: `s${i % 10}`, v: 30 + i }))); await sleep(1000); }
  await sleep(1000);
  out.manyScreens.screensToldEachTime = [...new Set(toldMany)].join(',');
  out.manyScreens.eachScreenGot = [...new Set(screens.map((s) => s.got.length))].join(',');

  // 7. Nothing happens for a while. Is anything run? Are they still connected afterwards?
  mark('quiet for 100 seconds');
  await sleep(100_000);
  mark('one value after the quiet');
  const after = await device.say(JSON.stringify({ n: 's0', v: 99 }));
  await sleep(1500);
  out.afterTheQuiet = { deviceStillConnected: !device.closed(), screensTold: after, pageStillConnected: !(await page.evaluate(() => window.board.state.closed)), arrivedAtThePage: (await page.evaluate(() => window.board.state.live)) - seen.arrived - 10, nodeScreensStillConnected: screens.filter((s) => !s.closed()).length };
  mark('everybody leaves');
  for (const s of screens) s.ws.close();
  device.ws.close();

  // 8. How many points a browser draws how fast (made-up values, nothing asked).
  if (local) { out.drawing = []; for (const perGraph of [1440, 8760, 100_000]) out.drawing.push({ graphs: 10, pointsEach: perGraph, ...(await board(page, 'made', perGraph)) }); }
  await browser.close(); browser = null;

  if (tail) {
    await sleep(10_000);
    const events = [];
    let depth = 0, start = -1, inString = false, escaped = false;
    for (let i = 0; i < heard.length; i++) {
      const c = heard[i];
      if (inString) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inString = false; continue; }
      if (c === '"') inString = true; else if (c === '{') { if (depth++ === 0) start = i; } else if (c === '}' && depth > 0 && --depth === 0) { try { events.push(JSON.parse(heard.slice(start, i + 1))); } catch { /* not an event */ } }
    }
    const kindOf = (e) => {
      const ev = e.event || {}, who = e.entrypoint === 'Place' ? 'object' : 'entrance';
      if (ev.getWebSocketEvent) return `${who}: websocket ${ev.getWebSocketEvent.webSocketEventType}`;
      if (ev.rpcMethod) return `${who}: call ${ev.rpcMethod}`;
      if (ev.request) return `${who}: request ${new URL(ev.request.url).pathname}`;
      return `${who}: ${Object.keys(ev)[0] ?? 'other'}`;
    };
    out.whatCloudflareRan = marks.map(([what, from], i) => {
      const mine = events.filter((e) => e.eventTimestamp >= from && e.eventTimestamp < (marks[i + 1]?.[1] ?? Infinity)), kinds = {};
      for (const e of mine) { const k = kindOf(e); kinds[k] ??= { times: 0, cpuMsMost: 0 }; kinds[k].times++; kinds[k].cpuMsMost = Math.max(kinds[k].cpuMsMost, e.cpuTime ?? 0); }
      return { what, ran: Object.entries(kinds).map(([k, v]) => `${k} ×${v.times} (cpu ≤ ${v.cpuMsMost} ms)`) };
    });
    out.outcomesOtherThanOk = events.filter((e) => e.outcome !== 'ok').map((e) => `${kindOf(e)}: ${e.outcome}`);
    writeFileSync(join(dir, `tail-${tag}.txt`), heard, { mode: 0o600 });
  }
  const text = JSON.stringify(out, null, 1);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, `result-${local ? 'local' : 'account'}-${tag}.json`), text + '\n');
  console.log(text);
} catch (e) { console.error(hide(e.stack || e.message).replaceAll(state.key, '<key>')); process.exitCode = 1; } finally {
  if (browser) await browser.close().catch(() => {});
  for (const child of [server, tail]) if (child) { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } }
  if (persist) rmSync(persist, { recursive: true, force: true });
}
