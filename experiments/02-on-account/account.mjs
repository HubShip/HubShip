// Plays devices against the worker, then prints what Cloudflare's own counters should show for this run.
// On the account:  npm run check:02 -- https://<name>.<subdomain>.workers.dev   (about 3 minutes)
// On this machine: npm run check:02:local                                        (about 1 minute)
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './setup.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const local = process.argv.includes('--local');
const target = process.argv.slice(2).find((a) => /^https?:\/\//.test(a));
if (!local && !target) {
  console.error('Give the address the deploy printed:  npm run check:02 -- https://<name>.<subdomain>.workers.dev');
  process.exit(2);
}

// On this machine a throwaway key is used, so the key of the deployed worker never appears in a command line.
const state = local ? { dir: null, key: randomBytes(16).toString('hex') } : load();
const PORT = 8792;
const base = local ? `http://127.0.0.1:${PORT}` : target.replace(/\/+$/, '');
const configured = Number(readFileSync(join(here, 'wrangler.jsonc'), 'utf8').match(/"SILENCE_MS":\s*"(\d+)"/)[1]);
const SILENCE = local ? 20_000 : configured;
const MESSAGES = local ? 20 : 200; // per device, on the fast road
const IDLE = local ? 13_000 : 15_000; // long enough for an idle object to fall asleep
const SAMPLES = local ? 1 : 3; // all of them must fit before the first silence alarm
const tag = Date.now().toString(36).slice(-4); // fresh object names for every run
const auth = { Authorization: `Bearer ${state.key}` };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sent = { worker: 0, registryLists: 0 }; // what this script itself asked for

async function call(path, init = {}) {
  const started = Date.now();
  sent.worker++;
  const response = await fetch(base + path, { ...init, headers: { ...auth, ...init.headers } });
  const text = await response.text();
  let body = text;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, body, ms: Date.now() - started };
}

const devices = new Map(); // name -> what this run did to that object
const track = (name, mode) => {
  const d = { name, mode, times: [], rows: 0, alarmsSet: 0, registryRows: 0, messages: 0, posts: 0, puts: 0, connects: 0 };
  devices.set(name, d);
  return d;
};
const took = (d, answer) => { d.times.push(Date.now()); d.rows += answer.rows; d.alarmsSet += answer.alarmsSet ?? 0; d.registryRows += answer.registryRows ?? 0; };

/** A device on the fast road. */
function connect(d) {
  return new Promise((resolve, reject) => {
    sent.worker++;
    d.connects++;
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/d/${d.name}?mode=${d.mode}`, { headers: auth });
    const waiting = [];
    const pushes = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if ('ack' in m) waiting.shift()?.(m); else pushes.push({ at: Date.now(), ...m });
    };
    ws.onopen = () => resolve({
      ws, pushes,
      send: (message) => new Promise((r) => {
        waiting.push((answer) => { d.messages++; took(d, answer); r(answer); });
        ws.send(JSON.stringify(message));
      }),
    });
    ws.onerror = () => reject(new Error('could not connect ' + d.name));
  });
}

const open = [];

/** Many messages one after another, in one way of storing. */
async function count(mode) {
  const d = track(`${mode}-${tag}`, mode);
  const c = await connect(d);
  open.push(c);
  // "changed" always sends the same value: nothing is stored, only the connection's note is rewritten.
  for (let n = 1; n <= MESSAGES; n++) await c.send({ n, reported: { value: mode === 'changed' ? 1 : n } });
  return { name: d.name, messages: d.messages, rowsCountedByTheObject: d.rows };
}

/** The slow road: one request per message. */
async function slow() {
  const d = track(`slow-${tag}`, 'merged');
  const times = [];
  for (let n = 1; n <= MESSAGES / 2; n++) {
    const r = await call(`/d/${d.name}`, { method: 'POST', body: JSON.stringify({ n, reported: { value: n } }) });
    d.posts++;
    took(d, r.body);
    times.push(r.ms);
  }
  times.sort((a, b) => a - b);
  return { name: d.name, posts: d.posts, rowsCountedByTheObject: d.rows, medianMs: times[times.length >> 1], slowestMs: times.at(-1) };
}

/** How long does a command take to reach a device whose object is asleep, compared with one that is awake? */
async function wake(i) {
  const d = track(`wake${i}-${tag}`, 'merged');
  const c = await connect(d);
  open.push(c);
  let last = await c.send({ n: 0, reported: { led: false } });
  const samples = [];
  const push = async (value) => {
    const seen = c.pushes.length;
    const asked = Date.now();
    const r = await call(`/d/${d.name}/desired`, { method: 'PUT', body: JSON.stringify({ led: value }) });
    d.puts++;
    d.rows += r.body.rows;
    for (let k = 0; k < 1000 && c.pushes.length === seen; k++) await sleep(10);
    const got = c.pushes[seen];
    return { ms: got ? got.at - asked : null, born: got?.born ?? null };
  };
  for (let s = 1; s <= SAMPLES; s++) {
    await sleep(IDLE);
    const cold = await push(`cold-${s}`);
    const warm = await push(`warm-${s}`);
    samples.push({ asleepMs: cold.ms, wasAsleep: cold.born !== null && cold.born !== last.born, awakeMs: warm.ms });
    last = await c.send({ n: s, reported: { led: true } });
  }
  return { name: d.name, samples };
}

/** When should the silence alarm have fired for this object? Mirrors alarm() in device.js. */
function alarms(d) {
  if (d.mode === 'naive') return { fired: 1, setAgain: 0 }; // set again by every message, so it fires once, at the end
  let at = d.times[0] + SILENCE;
  let fired = 0;
  let setAgain = 0;
  for (;;) {
    fired++;
    const last = Math.max(...d.times.filter((t) => t <= at));
    if (at - last >= SILENCE) return { fired, setAgain };
    at = last + SILENCE;
    setAgain++;
  }
}

/** Right after the first deploy the address does not answer yet: its certificate takes a few minutes. */
async function waitForAddress() {
  const started = Date.now();
  for (;;) {
    try {
      await fetch(base);
      sent.worker++;
      return Date.now() - started;
    } catch (e) {
      if (Date.now() - started > 10 * 60_000) throw e;
      console.error(`The address does not answer yet (${e.cause?.code ?? e.message}). Trying again in 15 seconds.`);
      await sleep(15_000);
    }
  }
}

async function run() {
  const addressAnsweredAfterMs = await waitForAddress();
  const door = {
    withoutKey: (await fetch(`${base}/devices`)).status,
    wrongKey: (await fetch(`${base}/devices`, { headers: { Authorization: 'Bearer wrong' } })).status,
    webSocketWithoutKey: await new Promise((resolve) => {
      const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/d/door-${tag}`);
      ws.onopen = () => { ws.close(); resolve('opened'); };
      ws.onerror = () => resolve('refused');
    }),
    rightKey: (await call('/devices')).status,
  };
  sent.worker += 3;
  sent.registryLists++;
  if (door.withoutKey !== 404 || door.wrongKey !== 404 || door.webSocketWithoutKey !== 'refused' || door.rightKey !== 200) {
    throw new Error('the door is not right, stopping: ' + JSON.stringify(door));
  }
  // The worker alone, no object: what the network and the worker cost by themselves.
  const alone = [];
  for (let i = 0; i < 5; i++) alone.push((await call('/nothing')).ms);

  const [naive, merged, changed, slowRoad, ...waking] = await Promise.all([
    count('naive'), count('merged'), count('changed'), slow(),
    ...Array.from({ length: 3 }, (_, i) => wake(i + 1)),
  ]);

  // Everything goes quiet now. Wait until the list shows every object of this run as offline.
  const quietSince = Date.now();
  const noticed = new Map();
  const every = local ? 1000 : 5000;
  while (noticed.size < devices.size && Date.now() - quietSince < 3 * SILENCE + 30_000) {
    await sleep(every);
    const list = (await call('/devices')).body;
    sent.registryLists++;
    for (const row of list) {
      if (devices.has(row.id) && row.online === 0 && !noticed.has(row.id)) noticed.set(row.id, Date.now());
    }
  }
  for (const c of open) c.ws.close();

  // What the account's own counters should show, object by object.
  const expected = [...devices.values()].map((d) => {
    const a = alarms(d);
    const wentOffline = noticed.has(d.name);
    // The dashboard was seen to count: every message, alarm and closed connection as one request; rows written by SQL
    // only (setting an alarm and rewriting a connection's note are not in it); and two rows for creating the table.
    return {
      name: d.name,
      onDashboard: {
        requests: d.connects + d.messages + d.posts + d.puts + a.fired + d.connects,
        rowsWritten: d.rows - d.alarmsSet + (wentOffline ? 1 : 0) + 2,
      },
      rowsWritten: d.rows + a.setAgain + (wentOffline ? 1 : 0),
      requests: { connects: d.connects, messages: d.messages, posts: d.posts, puts: d.puts, alarms: a.fired, closes: d.connects },
      requestsIfMessagesCount20For1: d.connects + Math.ceil(d.messages / 20) + d.posts + d.puts + a.fired,
      requestsIfEveryMessageCounts: d.connects + d.messages + d.posts + d.puts + a.fired,
      noticedOfflineMs: wentOffline ? noticed.get(d.name) - d.times.at(-1) : null,
    };
  });
  const sum = (f) => expected.reduce((s, e) => s + f(e), 0);
  const registryRows = [...devices.values()].reduce((s, d) => s + d.registryRows, 0) + noticed.size;
  return {
    where: local ? 'this machine' : 'account',
    run: tag,
    silenceMs: SILENCE,
    addressAnsweredAfterMs,
    door,
    workerAloneMs: alone,
    counting: [naive, merged, changed],
    slowRoad,
    waking,
    everyObjectWentOffline: noticed.size === devices.size,
    expected: {
      note: 'Device objects one by one (filter the charts by name), then the totals for the whole run. "onDashboard" is what the dashboard should show; the other numbers follow the price list (an alarm set is a row, 20 messages are a request).',
      devices: expected,
      totals: {
        workerRequests: sent.worker,
        onDashboard: {
          deviceRequests: sum((e) => e.onDashboard.requests),
          deviceRowsWritten: sum((e) => e.onDashboard.rowsWritten),
          registryRequests: registryRows + sent.registryLists,
          registryRowsWritten: `${registryRows}, and 2 more the first time`,
        },
        deviceRowsWritten: sum((e) => e.rowsWritten),
        deviceRequestsIfMessagesCount20For1: sum((e) => e.requestsIfMessagesCount20For1),
        deviceRequestsIfEveryMessageCounts: sum((e) => e.requestsIfEveryMessageCounts),
        registryRowsWritten: registryRows,
        registryRequests: registryRows + sent.registryLists,
      },
    },
  };
}

let server = null;
let persist = null;
if (local) {
  persist = mkdtempSync(join(tmpdir(), 'check-02-'));
  server = spawn(
    join(here, '..', 'node_modules', '.bin', 'wrangler'),
    ['dev', '--port', String(PORT), '--inspector-port', '9292', '--persist-to', persist, '--var', `CHECK_KEY:${state.key}`, '--var', `SILENCE_MS:${SILENCE}`],
    { cwd: here, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore', detached: true },
  );
  for (let i = 0; ; i++) {
    try { if ((await fetch(base)).status === 404) break; } catch { /* not up yet */ }
    if (i > 240) throw new Error('the worker did not start');
    await sleep(500);
  }
}
try {
  const result = await run();
  console.log(JSON.stringify(result, null, 2));
  if (state.dir) {
    const file = join(state.dir, `run-${result.run}.json`);
    writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
    console.error(`\nSaved to ${file}`);
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone already */ } }
  if (persist) rmSync(persist, { recursive: true, force: true });
}
