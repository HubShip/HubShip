// Asks the worker to do each piece of work a number of times, and collects what it cost.
// On this machine: npm run check:06:local                                        (under a minute; times are this machine's)
// On the account:  npm run check:06 -- https://<name>.<subdomain>.workers.dev   (about two minutes)
//
// On the account the processor time comes from Cloudflare: this script listens with "wrangler tail" while it
// asks (that uses the login of whoever runs it). If that gives nothing, the same numbers are in the dashboard,
// under the worker's Logs, one line per request.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './setup.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const wrangler = join(here, '..', 'node_modules', '.bin', 'wrangler');
const local = process.argv.includes('--local');
const target = process.argv.slice(2).find((a) => /^https?:\/\//.test(a));
if (!local && !target) {
  console.error('Give the address the deploy printed:  npm run check:06 -- https://<name>.<subdomain>.workers.dev');
  process.exit(2);
}
const state = local ? { dir: null, key: randomBytes(16).toString('hex') } : load();
const PORT = 8796;
const base = local ? `http://127.0.0.1:${PORT}` : target.replace(/\/+$/, '');
const auth = { Authorization: `Bearer ${state.key}` };
const tag = Date.now().toString(36).slice(-4);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };

// How many rounds of each piece to ask for in one request. Rising, so that the point where the free plan's
// 10 ms is used up shows as a request that fails.
const PLAN = [
  ['worker', 'nothing', [1]],
  ['worker', 'hmac', [100, 1000]],
  ['worker', 'ecdsa', [10, 50, 200]],
  ['worker', 'ed25519', [10, 50, 200]],
  ['worker', 'rsa', [10, 50, 200]],
  ['worker', 'webpush', [1, 5, 20, 50]],
  ['worker', 'sha256', [10, 100]],
  ['worker', 'json', [10, 100]],
  ['worker', 'pbkdf2', [1, 2, 5]],
  ['object', 'webpush', [20, 50]],
  ['object', 'ecdsa', [200]],
  ['object', 'pbkdf2', [1, 5]],
];

/** Splits a stream of JSON objects printed one after another, whatever their line breaks. */
function objectsIn(textSoFar) {
  const found = [];
  let depth = 0, start = -1, inString = false, escaped = false;
  for (let i = 0; i < textSoFar.length; i++) {
    const c = textSoFar[i];
    if (inString) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inString = false; continue; }
    if (c === '"') inString = true;
    else if (c === '{') { if (depth++ === 0) start = i; }
    else if (c === '}' && depth > 0 && --depth === 0) { try { found.push(JSON.parse(textSoFar.slice(start, i + 1))); } catch { /* not an event */ } }
  }
  return found;
}

let server, persist, tail, heard = '', tailProblem = null;
if (local) {
  persist = mkdtempSync(join(tmpdir(), 'check-06-'));
  server = spawn(wrangler, ['dev', '--port', String(PORT), '--inspector-port', '9296', '--persist-to', persist, '--var', `CHECK_KEY:${state.key}`], { cwd: here, env, stdio: 'ignore', detached: true });
  for (let i = 0; ; i++) {
    try { if ((await fetch(base)).status === 404) break; } catch { /* not up yet */ }
    if (i > 240) throw new Error('the worker did not start');
    await sleep(500);
  }
} else {
  tail = spawn(wrangler, ['tail', state.name, '--format', 'json'], { cwd: here, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  tail.stdout.on('data', (d) => { heard += d; });
  tail.stderr.on('data', (d) => { tailProblem = String(d).trim().split('\n').at(-1).slice(0, 200); });
  tail.on('exit', (code) => { if (code) tailProblem ??= `wrangler tail stopped with ${code}`; });
  await sleep(10_000); // give it time to connect
}

/**
 * A newly deployed worker is not everywhere at once. For a minute or two Cloudflare itself may answer in its
 * place: no connection at all (the very first worker of an account), 404 "error code: 1042", or a 500.
 * Waits until the door has answered as the worker does, many times in a row.
 */
async function settle() {
  const started = Date.now();
  const strays = {};
  for (let good = 0; good < (local ? 1 : 15);) {
    let seen;
    try { const r = await fetch(`${base}/pieces`); seen = `${r.status} ${(await r.text()).slice(0, 30).trim()}`; } catch (e) { seen = `failed: ${e.cause?.code ?? e.message}`; }
    if (seen === '404 not found') good++; else { good = 0; strays[seen] = (strays[seen] ?? 0) + 1; }
    if (Date.now() - started > 10 * 60_000) throw new Error('the worker does not settle: ' + JSON.stringify(strays));
    if (!local) await sleep(1000);
  }
  return { afterMs: Date.now() - started, strays };
}

const strays = []; // answers that came from Cloudflare itself, not from the worker, while asking
async function ask(where, op, n, seq) {
  for (let attempt = 0; ; attempt++) {
    const mark = `${tag}-${seq}${attempt ? `r${attempt}` : ''}`;
    const started = Date.now();
    let row;
    try {
      const r = await fetch(`${base}/${where === 'object' ? 'object/' : ''}cpu/${op}?n=${n}&run=${mark}`, { headers: auth });
      const body = await r.text();
      let parsed = null;
      try { parsed = JSON.parse(body); } catch { /* an error page */ }
      row = { mark, where, op, n, status: r.status, good: parsed?.good, clockMs: parsed?.clockMs, tookMs: Date.now() - started, error: parsed ? undefined : body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 120) };
    } catch (e) {
      row = { mark, where, op, n, status: `failed: ${e.cause?.code ?? e.message}`, tookMs: Date.now() - started };
    }
    // "Worker exceeded resource limits" (error 1102, sent as a 503) is the answer this check is looking for:
    // the work did not fit. Anything else odd is asked again.
    if (row.status === 200 || /1102|exceeded resource limits/i.test(row.error ?? '') || attempt >= 2) return row;
    strays.push({ mark, status: row.status, error: row.error });
    await sleep(1500);
  }
}

try {
  const settled = await settle();
  const wrong = await fetch(`${base}/pieces`, { headers: { Authorization: 'Bearer wrong' } });
  const door = { withoutKey: 404, wrongKey: wrong.status, settled };
  if (door.wrongKey !== 404) throw new Error('the door is not right, stopping: ' + JSON.stringify(door));
  const pieces = await (await fetch(`${base}/pieces`, { headers: auth })).json();

  const rows = [];
  let seq = 0;
  for (const [where, op, counts] of PLAN) {
    // On the account, one request a second: "wrangler tail" drops most records of requests that follow each other closely.
    const pace = () => (local ? null : sleep(1200));
    await ask(where, op, 0, `w${seq++}`); // makes the keys, so that their cost is not in the rounds below
    await pace();
    for (const n of counts) {
      const row = await ask(where, op, n, seq++);
      await pace();
      rows.push(row);
      if (row.status !== 200) break; // no point in asking for more of what already did not fit
    }
  }

  // One request over the limit may be let through. What if every request is over it? On the account only:
  // the same heavy request (one password check, about twice the free plan's 10 ms) forty times a second apart,
  // then forty times with no pause.
  const over = { spaced: [], atOnce: [] };
  if (!local && !process.argv.includes('--no-sustained')) {
    await ask('worker', 'pbkdf2', 0, `w${seq++}`);
    for (let i = 0; i < 40; i++) { over.spaced.push(await ask('worker', 'pbkdf2', 1, `s${i}`)); await sleep(1200); }
    for (let i = 0; i < 40; i++) over.atOnce.push(await ask('worker', 'pbkdf2', 1, `b${i}`));
    await sleep(5000);
    over.afterwards = await ask('worker', 'nothing', 1, 'after');
  }

  // Match what Cloudflare reported to the requests, by the mark in the address.
  let events = [];
  let objectSide = [];
  if (tail) {
    await sleep(8_000); // the last events arrive a little late
    events = objectsIn(heard);
    for (const row of [...rows, ...over.spaced, ...over.atOnce]) {
      const e = events.find((x) => x.event?.request?.url?.endsWith(`run=${row.mark}`));
      if (e) Object.assign(row, { outcome: e.outcome, cpuMs: e.cpuTime, wallMs: e.wallTime });
    }
    // The object's side of a request carries no address, so it cannot be matched by the mark. Listed as they came:
    // one for each request in the "object" rows, warm-ups (n = 0, one before each piece) included.
    objectSide = events.filter((e) => !e.event?.request?.url).map((e) => ({ outcome: e.outcome, cpuMs: e.cpuTime, wallMs: e.wallTime, entrypoint: e.entrypoint, at: e.eventTimestamp }));
  }
  for (const row of rows) {
    // For "object" rows this is only the worker's side, which waits for the object: the object's own time is in objectSide.
    if (row.where === 'worker' && typeof row.cpuMs === 'number' && row.n > 0) row.cpuMsPerRound = Math.round((row.cpuMs / row.n) * 1000) / 1000;
    if (local && row.n > 0 && typeof row.clockMs === 'number') row.clockMsPerRound = Math.round((row.clockMs / row.n) * 1000) / 1000;
  }
  const result = {
    run: tag, where: local ? 'this machine' : 'account', pieces, door, rows, strays,
    objectSide: tail ? objectSide : undefined,
    overTheLimitEveryTime: local ? undefined : Object.fromEntries(['spaced', 'atOnce'].map((k) => [k, {
      asked: over[k].length,
      answered: over[k].filter((r) => r.status === 200).length,
      firstRefused: over[k].findIndex((r) => r.status !== 200) + 1 || null,
      refusedWith: [...new Set(over[k].filter((r) => r.status !== 200).map((r) => `${r.status} ${r.error ?? ''}`.trim()))],
      cpuMs: over[k].map((r) => r.cpuMs ?? null),
      outcomes: [...new Set(over[k].map((r) => r.outcome).filter(Boolean))],
    }]).concat([['afterwards', over.afterwards?.status]])),
    cloudflareReported: tail ? { events: events.length, withProcessorTime: events.filter((e) => typeof e.cpuTime === 'number').length, fieldsOfOneEvent: events[0] ? Object.keys(events[0]) : [], problem: tailProblem } : 'not asked: this machine',
    read: local
      ? 'clockMsPerRound is the time on this machine, in the local runtime. It only shows which pieces are heavy.'
      : 'cpuMs is what Cloudflare measured for the whole request. If it is missing, open the worker in the dashboard, then Logs, and read the CPU time of the requests whose address has run=' + tag + '-<number>.',
  };
  console.log(JSON.stringify(result, null, 2));
  if (state.dir) writeFileSync(join(state.dir, `cpu-${tag}.json`), JSON.stringify(result, null, 2) + '\n');
  if (state.dir && tail) writeFileSync(join(state.dir, `tail-${tag}.txt`), heard); // what Cloudflare sent, as it came (it holds the address: keep it out of git)
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  for (const child of [server, tail]) { if (child) { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone already */ } } }
  if (persist) rmSync(persist, { recursive: true, force: true });
}
