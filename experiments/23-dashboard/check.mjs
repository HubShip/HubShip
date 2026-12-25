// Check 23: tries each way of getting collected values onto a dashboard, and says which of them work.
//   node check.mjs local      on this machine (no account); also asks a real Chrome what a browser keeps
//   node check.mjs deploy     puts two workers and one key-value namespace on the account, under random names
//   node check.mjs account    asks them; the processor time comes from Cloudflare ("wrangler tail")
//   node check.mjs delete     takes all of it away again
// Names, keys and the address stay in .check/ (never in git) and are not printed.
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
const mode = process.argv[2];
const run = (args, cwd = here) => execFileSync(wrangler, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };

if (mode === 'deploy') {
  if (load()) throw new Error('.check/ already holds a deployment: delete it first');
  const tag = randomBytes(6).toString('hex'), state = { name: `check-${tag}`, viewer: `check-${tag}-v`, key: randomBytes(32).toString('hex') };
  save(state);
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
  state.kv = /[0-9a-f]{32}/.exec(run(['kv', 'namespace', 'create', state.name]))?.[0];
  if (!state.kv) throw new Error('no key-value namespace was made');
  save(state);
  const common = { compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, observability: { enabled: true } };
  writeFileSync(join(dir, 'hub.json'), JSON.stringify({ ...common, name: state.name, main: '../src/index.js', assets: { directory: '../public', binding: 'ASSETS' }, kv_namespaces: [{ binding: 'KV', id: state.kv }],
    durable_objects: { bindings: [{ name: 'BOARD', class_name: 'Board' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Board'] }] }, null, 2));
  writeFileSync(join(dir, 'viewer.json'), JSON.stringify({ ...common, name: state.viewer, main: '../src/viewer.js', services: [{ binding: 'HUB', service: state.name }],
    durable_objects: { bindings: [{ name: 'BOARD', class_name: 'Board', script_name: state.name }] } }, null, 2));
  for (const [file, which] of [['hub.json', 'address'], ['viewer.json', 'viewerAddress']]) {
    const out = run(['deploy', '--config', join(dir, file), '--secrets-file', join(dir, 'secrets.json')]);
    state[which] = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
    if (!state[which]) throw new Error(`deployed ${file}, but there is no address`);
    save(state);
  }
  console.log('deployed: two workers and one key-value namespace');
  process.exit(0);
}
if (mode === 'delete') {
  const state = load();
  if (!state) throw new Error('nothing is deployed from here');
  const did = [];
  for (const [what, args] of [['viewer', ['delete', '--name', state.viewer, '--force']], ['hub', ['delete', '--name', state.name, '--force']], ['kv', ['kv', 'namespace', 'delete', '--namespace-id', state.kv, '--skip-confirmation']]]) {
    try { run(args, dir); did.push(`${what}: removed`); } catch (e) { did.push(`${what}: FAILED ${String(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').replace(/https?:\/\/\S+/g, '<address>').slice(0, 200)}`); }
  }
  console.log(did.join('\n'));
  if (did.every((d) => d.endsWith('removed'))) rmSync(join(dir, 'state.json'));
  process.exit(did.every((d) => d.endsWith('removed')) ? 0 : 1);
}
if (mode !== 'local' && mode !== 'account') { console.error('usage: check.mjs local | deploy | account | delete'); process.exit(2); }

const local = mode === 'local', state = local ? { key: randomBytes(16).toString('hex') } : load();
if (!state) throw new Error('deploy first');
const PORT = 8823, base = local ? `http://127.0.0.1:${PORT}` : state.address, auth = { Authorization: `Bearer ${state.key}` };
const tag = Date.now().toString(36).slice(-4);
let server, persist, tail, heard = '', seq = 0;
const pace = () => (local ? null : sleep(1200)); // "wrangler tail" drops records of requests that follow each other closely

async function ask(path, init = {}, from = base) {
  const mark = `${tag}-${seq++}`, started = Date.now();
  try {
    const r = await fetch(`${from}${path}${path.includes('?') ? '&' : '?'}run=${mark}`, { ...init, headers: { ...auth, ...init.headers } });
    const text = await r.text();
    let body = text; try { body = JSON.parse(text); } catch { body = { text: text.slice(0, 60), bytes: text.length }; }
    await pace();
    return { mark, status: r.status, tookMs: Date.now() - started, headers: Object.fromEntries(['x-rows-read', 'cf-cache-status', 'age'].map((h) => [h, r.headers.get(h)]).filter(([, v]) => v)), ...(Array.isArray(body) ? { bytes: text.length } : body && typeof body === 'object' ? body : { value: body }) };
  } catch (e) { return { mark, status: `failed: ${e.cause?.code ?? e.message}`, tookMs: Date.now() - started }; }
}

try {
  if (local) {
    persist = mkdtempSync(join(tmpdir(), 'check-23-'));
    server = spawn(wrangler, ['dev', '--port', String(PORT), '--inspector-port', '9823', '--persist-to', persist, '--var', `CHECK_KEY:${state.key}`], { cwd: here, env, stdio: 'ignore', detached: true });
  } else {
    tail = spawn(wrangler, ['tail', state.name, '--format', 'json'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'ignore'], detached: true });
    tail.stdout.on('data', (d) => { heard += d; });
  }
  for (let good = 0, i = 0; good < (local ? 1 : 15); i++) { // a new worker is not everywhere at once
    let ok = false;
    try { const r = await fetch(`${base}/woke`, { headers: auth }); ok = r.status === 200 && (await r.text()).length < 400; } catch { /* not up yet */ }
    good = ok ? good + 1 : 0;
    if (i > 600) throw new Error('the worker does not answer');
    await sleep(local ? 500 : 1000);
  }

  const nowH = Math.floor(Date.now() / 3_600_000), year = nowH - 8760, out = { where: local ? 'this machine' : 'account' };
  // What is there: a year of hourly summaries, and the values themselves for the last days.
  const seeded = [];
  const seed = async (body) => seeded.push((await ask('/seed', { method: 'POST', body: JSON.stringify(body) })).written);
  for (const i of local ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0]) { await seed({ name: `s${i}`, from: year, hours: 8760 - 168, raw: false, days: 365 }); await seed({ name: `s${i}`, from: nowH - 168, hours: 168, raw: true }); }
  if (!local) for (let i = 1; i < 10; i++) await seed({ name: `s${i}`, from: nowH - 48, hours: 48, raw: true });
  out.rowsWrittenToPrepare = seeded.reduce((a, b) => a + (b ?? 0), 0);

  // 1. Asked when the dashboard is opened (or when "refresh" is pressed).
  const reads = [['raw', 10, nowH - 24, 24, 'a day, every value, 10 graphs'], ['raw', 1, nowH - 168, 168, 'a week, every value, 1 graph'],
    ['hours', 1, nowH - 7200, 7200, '300 days by the hour, 1 graph (as many rows as 30 days of 10 graphs)'], ['hours', 1, year, 8760, 'a year by the hour, 1 graph'], ['days', 1, year, 8760, 'a year by the day, 1 graph'],
    ...(local ? [['hours', 10, year, 8760, 'a year by the hour, 10 graphs'], ['days', 10, year, 8760, 'a year by the day, 10 graphs']] : [])];
  out.asked = [];
  for (const [kind, series, from, hours, what] of reads) out.asked.push({ what, ...(await ask(`/read?kind=${kind}&series=${series}&from=${from}&hours=${hours}`)) });

  // 2. Made ahead and kept in the Object; then only handed out.
  out.madeAhead = { build: await ask(`/build?id=day&kind=raw&series=10&from=${nowH - 24}&hours=24`), buildYear: await ask(`/build?id=year&kind=days&series=1&from=${year}&hours=8760`), handOut: await ask('/kept?id=day') };
  out.madeAhead.oneRowMayHold = [];
  for (const bytes of [500_000, 1_000_000, 1_900_000, 2_100_000, 5_000_000]) out.madeAhead.oneRowMayHold.push(await ask(`/big?bytes=${bytes}`));

  // 3. Made by the clock, with nobody asking.
  await ask(`/wake?in=3&id=byclock&series=10&from=${nowH - 24}&hours=24`);
  await sleep(8000);
  out.byTheClock = await ask('/woke');

  // 4. Kept outside the Object, in the key-value store.
  out.keyValue = { put: await ask('/kv/put?id=day'), get: await ask('/kv/get?id=day') };

  // 5. Kept in front of the entrance.
  out.cache = [];
  for (let i = 0; i < 6; i++) { out.cache.push(await ask(`/cache?id=${tag}`)); await sleep(1000); }
  out.byItself = [];
  for (let i = 0; i < 3; i++) out.byItself.push(await ask(`/edge?fixed=${tag}`).then((r) => ({ ...r, mark: undefined })));

  // 6. Files deployed with the worker.
  const open = await fetch(`${base}/static/page.html`), nothing = await fetch(`${base}/static/none.html`);
  out.files = { withoutKey: { status: open.status, bytes: (await open.text()).length, cache: open.headers.get('cache-control') }, unknownWithoutKey: nothing.status, behindKey: await ask('/gated'), whatAWorkerCanDoWithThem: await ask('/assets-can') };

  // 7. A second worker, only for looking.
  if (!local) out.secondPlace = { throughTheEntrance: await ask('/via-entrance?id=day', {}, state.viewerAddress), straightToTheObject: await ask('/via-object?id=day', {}, state.viewerAddress) };

  // 8. What a browser keeps by itself.
  const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
  if (local && CHROME) {
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: CHROME, headless: true }), context = await browser.newContext(), page = await context.newPage();
    const k = `key=${state.key}`, get = (p, path, how) => p.evaluate(async ([u, c]) => (await (await fetch(u, c ? { cache: c } : {})).json()).made, [path, how]);
    await page.goto(`${base}/page?${k}`);
    const b = {};
    const first = await get(page, `/fixed?${k}&day=1`);
    b.sameOnSecondAsk = (await get(page, `/fixed?${k}&day=1`)) === first;
    await page.reload();
    b.sameAfterReload = (await get(page, `/fixed?${k}&day=1`)) === first;
    const other = await context.newPage();
    await other.goto(`${base}/page?${k}`);
    b.sameInAnotherTab = (await get(other, `/fixed?${k}&day=1`)) === first;
    b.newWhenAskedToRefresh = (await get(page, `/fixed?${k}&day=1`, 'reload')) !== first;
    b.otherDayIsItsOwn = (await get(page, `/fixed?${k}&day=2`)) !== first;
    const today = await get(page, `/today?${k}`);
    b.todayKeptForItsTime = (await get(page, `/today?${k}`)) === today;
    await sleep(11_000);
    b.todayNewAfterItsTime = (await get(page, `/today?${k}`)) !== today;
    await browser.close();
    out.browser = b;
  }

  if (tail) {
    await sleep(8000);
    const events = [];
    let depth = 0, start = -1, inString = false, escaped = false;
    for (let i = 0; i < heard.length; i++) {
      const c = heard[i];
      if (inString) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inString = false; continue; }
      if (c === '"') inString = true; else if (c === '{') { if (depth++ === 0) start = i; } else if (c === '}' && depth > 0 && --depth === 0) { try { events.push(JSON.parse(heard.slice(start, i + 1))); } catch { /* not an event */ } }
    }
    const cpu = (mark) => { const e = events.find((x) => x.event?.request?.url?.endsWith(`run=${mark}`)); return e ? { cpuMs: e.cpuTime, outcome: e.outcome } : {}; };
    const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x.mark) Object.assign(x, cpu(x.mark)); Object.values(x).forEach(walk); } };
    walk(out);
    out.objectSide = events.filter((e) => !e.event?.request?.url).map((e) => ({ cpuMs: e.cpuTime, wallMs: e.wallTime, outcome: e.outcome, entrypoint: e.entrypoint, kind: e.event?.rpcMethod ?? (e.event?.scheduledTime ? 'alarm' : undefined) }));
    out.fileRequestsSeenByTheWorker = events.filter((e) => e.event?.request?.url?.includes('/static/')).length;
    writeFileSync(join(dir, `tail-${tag}.txt`), heard, { mode: 0o600 });
  }
  const text = JSON.stringify(out, null, 1);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, `result-${local ? 'local' : 'account'}-${tag}.json`), text + '\n');
  console.log(text);
} catch (e) { console.error(String(e.message).replace(/https?:\/\/\S+/g, '<address>')); process.exitCode = 1; } finally {
  for (const child of [server, tail]) if (child) { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } }
  if (persist) rmSync(persist, { recursive: true, force: true });
}
