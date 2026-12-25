// Check 10. Puts new code over a worker that has connections open, three times, and writes down what each
// connection and each object sees: does it close, when does the new code answer, is memory lost.
//
//   node 10-live-update/live.mjs      deploys v1 now, waits until Durable Objects work, then runs (about 16 minutes)
//   LIVE_LOCAL=1 node 10-live-update/live.mjs
//                                     a rehearsal on this machine: "deploying" restarts "wrangler dev", so every
//                                     connection drops. It only shows that this script runs; it measures nothing.
//
// The connections, each to its own object:
//   silent       can sleep (acceptWebSocket). Sends nothing; one message at the end of each phase.
//   minute       can sleep. One message a minute, like a device that reports once a minute.
//   busy         can sleep, but one message every 5 seconds keeps the object awake.
//   plain        an ordinary WebSocket (accept), one message every 5 seconds. The object cannot sleep.
//   plain-quiet  an ordinary WebSocket that sends nothing. The object cannot sleep either.
//
// The phases: default (deferred, at most 300 s), immediate, deferred 30s.
// Everything goes to .check/live.jsonl. "since" is seconds after the phase's "wrangler deploy" was started;
// the new code takes effect somewhere inside that command, and the first "door" line with the new version shows when.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './setup.mjs';

const WebSocket = createRequire(import.meta.url)('ws');
const here = dirname(fileURLToPath(import.meta.url));
const wrangler = join(here, '..', 'node_modules', '.bin', 'wrangler');
const LOCAL = process.env.LIVE_LOCAL === '1';
const state = load();
const key = LOCAL ? 'local' : state.key;
const base = LOCAL ? 'http://127.0.0.1:8799' : address();
const auth = { Authorization: `Bearer ${key}` };
const SECOND = LOCAL ? 100 : 1000; // the rehearsal runs ten times as fast
const KINDS = {
  silent: { every: 0 },
  minute: { every: 60 },
  busy: { every: 5 },
  plain: { every: 5, plain: true },
  'plain-quiet': { every: 0, plain: true },
};
const SLOW = 100; // seconds a request stays in flight across each deployment
const PHASES = [
  { name: 'default', flags: [], watch: 420 },
  { name: 'immediate', flags: ['--durable-objects-code-update-mode', 'immediate'], watch: 150 },
  { name: 'deferred-30s', flags: ['--durable-objects-code-update-mode', 'deferred', '30s'], watch: 150 },
];

/** The same account as check 08, so the same workers.dev subdomain: only the name differs. */
function address() {
  const own = join(state.dir, 'address');
  if (existsSync(own)) return readFileSync(own, 'utf8').trim().replace(/\/+$/, '');
  const dir08 = join(here, '..', '08-free-limits', '.check');
  const theirs = JSON.parse(readFileSync(join(dir08, 'state.json'), 'utf8'));
  return readFileSync(join(dir08, 'address'), 'utf8').trim().replace(/\/+$/, '').replace(theirs.name, state.name);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = () => new Date().toTimeString().slice(0, 8);
const hide = (text) => String(text).replaceAll(state.name, '<name>').replace(/[a-z0-9-]+\.workers\.dev/g, '<address>').replace(/\b[0-9a-f]{32}\b/g, '<id>');
const logFile = join(state.dir, LOCAL ? 'live-local.jsonl' : 'live.jsonl');
const events = [];
let phase = 'start', deployStart = null;
const since = () => (deployStart ? Math.round((Date.now() - deployStart) / 100) / 10 : null);
function note(what, entry = {}, show = true) {
  const event = { at: new Date().toISOString(), phase, since: since(), what, ...entry };
  events.push(event);
  appendFileSync(logFile, JSON.stringify(event) + '\n');
  if (show) console.error(`${clock()} [${phase}${deployStart ? ` +${since()}s` : ''}] ${what} ${hide(JSON.stringify(entry)).slice(0, 400)}`);
}

async function ask(path, ms = 20_000) {
  try {
    const r = await fetch(base + path, { headers: auth, signal: AbortSignal.timeout(ms) });
    const text = await r.text();
    try { return JSON.parse(text); } catch { return { status: r.status, text: text.replace(/\s+/g, ' ').slice(0, 100) }; }
  } catch (e) { return { failed: e.cause?.code ?? e.name ?? e.message }; }
}
const seen = (reply) => reply?.object?.version ?? reply?.object?.error ?? hide(JSON.stringify(reply));

// ---- deploying

const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', NO_COLOR: '1', FORCE_COLOR: '0' };
function run(args, ms = 180_000) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [wrangler, ...args], { cwd: here, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), ms);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
  });
}

let dev = null; // the rehearsal's "wrangler dev"
async function restartLocal(version) {
  if (dev) { const gone = new Promise((r) => dev.once('close', r)); dev.kill('SIGTERM'); await gone; }
  dev = spawn(process.execPath, [wrangler, 'dev', '--port', '8799', '--define', `VERSION:"${version}"`, '--var', 'CHECK_KEY:local', '--persist-to', join(state.dir, 'local-state')], { cwd: here, env, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) {
    if ((await ask('/version', 1000)).worker === version) return;
    await sleep(500);
  }
  throw new Error('the local worker did not start');
}
process.on('exit', () => dev?.kill('SIGTERM'));

async function deploy(version, flags = []) {
  deployStart = Date.now();
  note('deploy starts', { version, flags });
  if (LOCAL) await restartLocal(version);
  else {
    // The output names the address, so it is kept only when the deployment fails, with the address hidden.
    const r = await run(['deploy', '--name', state.name, '--secrets-file', '.check/secrets.json', '--define', `VERSION:"${version}"`, ...flags]);
    if (r.code !== 0) {
      note('deploy failed', { version, code: r.code, tail: hide(r.out).replace(/\s+/g, ' ').slice(-600) });
      throw new Error(`deploying ${version} failed`);
    }
  }
  note('deploy done', { version, tookSeconds: since() });
}

// ---- connections that are kept

const tracks = {};
function send(t, pending) {
  if (t.ws?.readyState !== WebSocket.OPEN) return false;
  const n = ++t.n;
  t.waiting.set(n, { at: Date.now(), pending });
  t.ws.send(JSON.stringify({ n }));
  return true;
}
/** One message, and its answer (or why there was none). */
function request(t, ms = 10_000) {
  return new Promise((resolve) => {
    if (!send(t, resolve)) return resolve({ error: 'not connected' });
    const n = t.n;
    setTimeout(() => { if (t.waiting.delete(n)) resolve({ error: 'no answer' }); }, ms);
  });
}
function hold(kind) {
  const t = tracks[kind] = { kind, ws: null, n: 0, last: null, opens: 0, down: false, stop: false, waiting: new Map() };
  const open = () => {
    if (t.stop) return;
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/live-${kind}${KINDS[kind].plain ? '?kind=plain' : ''}`, { headers: auth });
    let openedAt = 0, timer = null, problem = null;
    ws.on('open', () => {
      t.ws = ws; openedAt = Date.now(); t.opens++; t.down = false; t.last = null;
      note('opened', { kind, opens: t.opens });
      if (KINDS[kind].every) timer = setInterval(() => send(t), KINDS[kind].every * SECOND);
    });
    ws.on('message', (data) => {
      const a = JSON.parse(String(data));
      const sent = t.waiting.get(a.n);
      t.waiting.delete(a.n);
      // "built again": the object's memory is new. For the ones that sleep that is every answer; for the others it is a reset.
      const changed = t.last && t.last.version !== a.version ? 'version' : t.last && t.last.born !== a.born ? 'built again' : null;
      const entry = { kind, n: a.n, version: a.version, openedBy: a.openedBy, born: a.born, count: a.count, ms: sent ? Date.now() - sent.at : null, ...(changed ? { changed, was: t.last.version } : {}) };
      note('answer', entry, changed === 'version' || (changed && KINDS[kind].every === 5) || !t.last);
      t.last = a;
      sent?.pending?.(entry);
    });
    ws.on('unexpected-response', (req, res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => { problem = `${res.statusCode} ${body.replace(/\s+/g, ' ').slice(0, 120)}`; ws.terminate(); });
    });
    ws.on('error', (e) => { problem ??= e.code ?? e.message; });
    ws.on('close', (code, reason) => {
      clearInterval(timer);
      if (t.ws === ws) t.ws = null;
      if (openedAt) note('closed', { kind, code, reason: String(reason).slice(0, 80), afterSeconds: Math.round((Date.now() - openedAt) / 1000), unanswered: t.waiting.size });
      else if (!t.down) { t.down = true; note('cannot connect', { kind, problem: hide(problem ?? code) }); }
      for (const w of t.waiting.values()) w.pending?.({ error: 'closed' });
      t.waiting.clear();
      if (!t.stop) setTimeout(open, 2000);
    });
  };
  open();
}

// ---- asking from outside, all the time

function startPolls() {
  const last = {};
  let i = 0, busyA = false, busyB = false;
  const a = setInterval(async () => {
    if (busyA) return;
    busyA = true;
    const v = await ask('/version', 5000);
    const door = v.worker ?? hide(JSON.stringify(v));
    if (door !== last.doorAlone) note('door', { version: door, was: last.doorAlone });
    last.doorAlone = door;
    busyA = false;
  }, 2 * SECOND);
  const b = setInterval(async () => {
    if (busyB) return;
    busyB = true;
    // The object under the busy connection, and an object that has never existed before.
    const [busy, cold] = await Promise.all([ask('/ask?o=live-busy'), ask(`/ask?o=cold-${Date.now().toString(36)}-${i++}`)]);
    const entry = { door: busy.worker ?? null, busy: seen(busy), cold: seen(cold) };
    const show = entry.door !== last.door || entry.busy !== last.busy || entry.cold !== last.cold;
    note('poll', { ...entry, busyBorn: busy.object?.born }, show);
    Object.assign(last, entry);
    busyB = false;
  }, 5 * SECOND);
  return () => { clearInterval(a); clearInterval(b); };
}

async function inflight(label) {
  const started = Date.now();
  const r = await ask(`/slow?o=slow-${label}&s=${(SLOW * SECOND) / 1000}`, (SLOW + 120) * 1000);
  note('in flight', { askedSeconds: (SLOW * SECOND) / 1000, tookSeconds: Math.round((Date.now() - started) / 100) / 10, door: r.worker ?? null, object: seen(r) });
}
async function poke(kind) {
  const r = await request(tracks[kind]);
  note('poke', { kind, version: r.version ?? null, openedBy: r.openedBy ?? null, opens: tracks[kind].opens, ...(r.error ? { error: r.error } : {}) });
}
async function allConnected(seconds) {
  for (let i = 0; i < seconds; i++) {
    if (Object.values(tracks).every((t) => t.ws)) return true;
    await sleep(1000);
  }
  note('not all connected', { missing: Object.values(tracks).filter((t) => !t.ws).map((t) => t.kind) });
  return false;
}

/** What happened in one phase, from the events. */
function summary(name) {
  const mine = events.filter((e) => e.phase === name);
  const first = (test) => mine.find(test)?.since ?? null;
  const polls = mine.filter((e) => e.what === 'poll');
  const target = polls.at(-1)?.door;
  const out = { deployTook: first((e) => e.what === 'deploy done'), door: first((e) => e.what === 'door' && e.version === target), cold: null, busyObject: null, kinds: {} };
  out.cold = polls.find((e) => e.cold === target)?.since ?? null;
  out.busyObject = polls.find((e) => e.busy === target)?.since ?? null;
  out.newDoorOldObjectSeconds = polls.filter((e) => e.door === target && /^v\d+$/.test(e.busy) && e.busy !== target).length * 5;
  for (const kind of Object.keys(KINDS)) {
    out.kinds[kind] = {
      closed: mine.filter((e) => e.what === 'closed' && e.kind === kind).map((e) => ({ since: e.since, code: e.code })),
      newVersion: first((e) => e.what === 'answer' && e.kind === kind && e.version === target),
      builtAgain: mine.filter((e) => e.what === 'answer' && e.kind === kind && e.changed === 'built again').map((e) => e.since).slice(0, 5),
    };
  }
  out.inFlight = mine.find((e) => e.what === 'in flight') ?? null;
  note('summary', { of: name, target, ...out });
}

// ---- the run

process.on('uncaughtException', (e) => note('uncaught', { error: hide(e?.message ?? e) }));
process.on('unhandledRejection', (e) => note('unhandled', { error: hide(e?.message ?? e) }));

async function main() {
  note('start', { local: LOCAL });
  await deploy('v1'); // deploying works even on a day when the limits were exceeded

  let lastError = null;
  for (let tries = 0; ; tries++) {
    const r = await ask('/ask?o=probe');
    if (r.object?.version) { note('objects work', { tries }); break; }
    const error = seen(r);
    if (error !== lastError) note('objects do not work yet', { error });
    lastError = error;
    if (tries > 2000) throw new Error('gave up waiting for Durable Objects');
    await sleep(30 * SECOND);
  }

  for (const kind of Object.keys(KINDS)) hold(kind);
  const stopPolls = startPolls();
  try {
    // Nothing is deployed here: shows what the connections and a long request do on their own.
    phase = 'baseline';
    await allConnected(30);
    await Promise.all([inflight('baseline'), sleep((SLOW + 20) * SECOND)]);
    await poke('silent');
    await poke('plain-quiet');
    summary('baseline');

    let v = 1;
    for (const p of PHASES) {
      await sleep(20 * SECOND); // the poked objects go back to sleep
      phase = p.name;
      await allConnected(30);
      const slow = inflight(p.name);
      await sleep(5 * SECOND);
      await deploy(`v${++v}`, p.flags);
      await sleep(p.watch * SECOND);
      await poke('silent');
      await poke('plain-quiet');
      await slow;
      summary(p.name);
    }
  } finally {
    phase = 'end';
    stopPolls();
    for (const t of Object.values(tracks)) { t.stop = true; t.ws?.close(1000); }
  }
}

main().then(
  () => { note('done'); setTimeout(() => process.exit(0), 1500); },
  (e) => { note('failed', { error: hide(e?.message ?? e) }); setTimeout(() => process.exit(1), 1500); },
);
