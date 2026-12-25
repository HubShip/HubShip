// Check 28: does looking at values get cheaper when the stretches are asked together, or over the open connection?
//   node check.mjs deploy     puts one worker on the account, under a random name
//   node check.mjs account    asks in four ways; what Cloudflare ran for each comes from "wrangler tail"
//   node check.mjs delete     takes it away again
// The name, the key and the address stay in .check/ (never in git) and are not printed.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), stateFile = join(dir, 'state.json');
const wrangler = join(here, '..', '..', 'node_modules', '.bin', 'wrangler');
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hide = (t) => String(t).replace(/https?:\/\/\S+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>');
const run = (args) => execFileSync(wrangler, args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };
const mode = process.argv[2];

if (mode === 'deploy') {
  if (load()) throw new Error('.check/ already holds a deployment: delete it first');
  const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') };
  save(state);
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
  writeFileSync(join(dir, 'worker.json'), JSON.stringify({ name: state.name, main: '../src/index.js', compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, observability: { enabled: true },
    durable_objects: { bindings: [{ name: 'PLACE', class_name: 'Place' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Place'] }] }, null, 2));
  let out;
  try { out = run(['deploy', '--config', join(dir, 'worker.json'), '--secrets-file', join(dir, 'secrets.json')]); } catch (e) { console.error(hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-8).join('\n')); process.exit(1); } finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
  state.address = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
  if (!state.address) throw new Error('deployed, but there is no address');
  save(state);
  console.log('deployed: one worker');
  process.exit(0);
}
if (mode === 'delete') {
  const state = load();
  if (!state) throw new Error('nothing is deployed from here');
  try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); console.log('worker: removed'); } catch (e) { console.log(`worker: FAILED ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; }
  process.exit();
}
if (mode !== 'account') { console.error('usage: check.mjs deploy | account | delete'); process.exit(2); }

const state = load();
if (!state) throw new Error('deploy first');
const auth = { Authorization: `Bearer ${state.key}` }, pace = () => sleep(1500); // "wrangler tail" drops records that follow each other closely
const out = { steps: [] }, marks = [], mark = (what) => marks.push([what, Date.now()]);
let heard = '';
const nowH = Math.floor(Date.now() / 3_600_000), today = Math.floor(nowH / 24);
const parts = [{ kind: 'raw', from: today * 24, hours: 24 }, { kind: 'raw', from: (today - 1) * 24, hours: 24 }, { kind: 'hours', from: (today - 7) * 24, hours: 7 * 24 }];
const get = async (path) => { const t = Date.now(), r = await fetch(state.address + path, { headers: auth }), text = await r.text(); await pace(); return { status: r.status, bytes: text.length, rowsRead: Number(r.headers.get('x-rows-read')), ms: Date.now() - t - 0 }; };
const post = async (path, body) => { const r = await fetch(state.address + path, { method: 'POST', headers: auth, body: JSON.stringify(body) }); await pace(); return r.status === 200 ? r.json() : { failed: r.status }; };

for (let i = 0; i < 60; i++) { const r = await fetch(`${state.address}/screens`, { headers: auth }).catch(() => null); if (r?.status === 200) break; await sleep(2000); }
// Values as ten devices would leave them: one a minute, for today so far, yesterday, and the week before as summaries.
let written = 0;
for (let i = 0; i < 10; i++) written += (await post('/seed', { name: `s${i}`, from: (today - 7) * 24, hours: nowH - (today - 7) * 24 + 1, raw: true })).written ?? 0;
out.rowsSeeded = written;
const tail = spawn(wrangler, ['tail', state.name, '--format', 'json'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'ignore'], detached: true });
tail.stdout.on('data', (d) => { heard += d; });
await sleep(8000);

try {
  mark('one request for each stretch (three requests)');
  const a = [await get(`/d/day?d=${today}`), await get(`/d/day?d=${today - 1}`), await get(`/d/range?kind=hours&from=${(today - 7) * 24}&hours=${7 * 24}`)];
  out.steps.push({ what: marks.at(-1)[0], requests: 3, bytes: a.reduce((s, x) => s + x.bytes, 0), rowsRead: a.reduce((s, x) => s + x.rowsRead, 0), ms: a.map((x) => x.ms - 1500) });
  mark('the three stretches in one answer (one request)');
  const b = await get(`/d/several?parts=${encodeURIComponent(JSON.stringify(parts))}`);
  out.steps.push({ what: marks.at(-1)[0], requests: 1, status: b.status, bytes: b.bytes, rowsRead: b.rowsRead, ms: [b.ms - 1500] });
  mark('a screen connects and stays');
  const ws = new WebSocket(`${state.address.replace(/^http/, 'ws')}/live?key=${state.key}`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('no connection')); });
  const ask = (what) => new Promise((ok) => { const t = Date.now(); ws.onmessage = (m) => ok({ bytes: m.data.length, rowsRead: JSON.parse(m.data).rowsRead, ms: Date.now() - t }); ws.send(JSON.stringify({ ask: what })); setTimeout(() => ok({ failed: 'no answer in 20 s' }), 20_000); });
  await pace();
  mark('the three stretches over the open connection, one message each (three messages)');
  const c = []; for (const p of parts) { c.push(await ask([p])); await pace(); }
  out.steps.push({ what: marks.at(-1)[0], messagesIn: 3, bytes: c.reduce((s, x) => s + (x.bytes ?? 0), 0), rowsRead: c.reduce((s, x) => s + (x.rowsRead ?? 0), 0), ms: c.map((x) => x.ms), failed: c.filter((x) => x.failed).length });
  mark('the three stretches over the open connection, in one message');
  const d = await ask(parts); await pace();
  out.steps.push({ what: marks.at(-1)[0], messagesIn: 1, ...d });
  mark('forty small questions over the open connection (to see how messages are counted)');
  let answered = 0; for (let i = 0; i < 40; i++) { const r = await ask([{ kind: 'days', from: today * 24, hours: 24 }]); if (!r.failed) answered++; await sleep(300); }
  out.steps.push({ what: marks.at(-1)[0], messagesIn: 40, answered });
  await pace();
  mark('after');
  ws.close();
  await sleep(10_000);
  const events = [];
  let depth = 0, start = -1, inString = false, escaped = false;
  for (let i = 0; i < heard.length; i++) {
    const ch = heard[i];
    if (inString) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') inString = false; continue; }
    if (ch === '"') inString = true; else if (ch === '{') { if (depth++ === 0) start = i; } else if (ch === '}' && depth > 0 && --depth === 0) { try { events.push(JSON.parse(heard.slice(start, i + 1))); } catch { /* not an event */ } }
  }
  const kindOf = (e) => {
    const ev = e.event || {}, who = e.entrypoint === 'Place' ? 'object' : 'entrance';
    if (ev.getWebSocketEvent) return `${who}: websocket ${ev.getWebSocketEvent.webSocketEventType}`;
    if (ev.rpcMethod) return `${who}: call ${ev.rpcMethod}`;
    if (ev.request) return `${who}: request ${new URL(ev.request.url).pathname}`;
    return `${who}: ${Object.keys(ev)[0] ?? 'other'}`;
  };
  out.whatCloudflareRan = marks.slice(0, -1).map(([what, from], i) => {
    const mine = events.filter((e) => e.eventTimestamp >= from && e.eventTimestamp < marks[i + 1][1]), kinds = {};
    for (const e of mine) { const k = kindOf(e); kinds[k] ??= { times: 0, cpuMsMost: 0 }; kinds[k].times++; kinds[k].cpuMsMost = Math.max(kinds[k].cpuMsMost, e.cpuTime ?? 0); }
    return { what, ran: Object.entries(kinds).map(([k, v]) => `${k} ×${v.times} (cpu ≤ ${v.cpuMsMost} ms)`) };
  });
  out.outcomesOtherThanOk = events.filter((e) => e.outcome !== 'ok').map((e) => `${kindOf(e)}: ${e.outcome}`);
} finally { try { process.kill(-tail.pid, 'SIGTERM'); } catch { /* gone */ } }
const text = hide(JSON.stringify(out, null, 1));
writeFileSync(join(dir, `result-${Date.now().toString(36).slice(-4)}.json`), text);
console.log(text);
process.exit(0);
