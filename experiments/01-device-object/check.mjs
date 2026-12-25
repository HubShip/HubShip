// Starts the worker on this machine, plays a few devices, and prints what it saw.
// Run from experiments/: npm run check:01   (about one minute; no Cloudflare account needed)
// Times depend on how busy this machine is. Row counts do not.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 8791;
const SILENCE = 20_000; // short, so the check does not take minutes
const base = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = async (path, init) => (await fetch(base + path, init)).json();

const state = mkdtempSync(join(tmpdir(), 'check-01-'));
const server = spawn(
  join(here, '..', 'node_modules', '.bin', 'wrangler'),
  ['dev', '--port', String(PORT), '--inspector-port', '9291', '--persist-to', state, '--var', `SILENCE_MS:${SILENCE}`],
  { cwd: here, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
);
let log = '';
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const stop = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone already */ } rmSync(state, { recursive: true, force: true }); };

async function ready() {
  for (let i = 0; i < 240; i++) {
    try { if ((await fetch(base + '/debug/constructed')).ok) return; } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error('the worker did not start:\n' + log);
}

/** A device on the fast road. send() resolves with the object's answer; pushes collects what arrives unasked. */
function connect(id, mode) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/d/${id}?mode=${mode}`);
    const waiting = [];
    const pushes = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if ('ack' in m) waiting.shift()?.(m); else pushes.push({ at: Date.now(), ...m });
    };
    ws.onopen = () => resolve({
      ws, pushes,
      send: (message) => new Promise((r) => { waiting.push(r); ws.send(JSON.stringify(message)); }),
    });
    ws.onerror = () => reject(new Error('could not connect ' + id));
  });
}

/** How many rows each way of storing costs, over 20 messages. */
async function rows(mode) {
  const d = await connect(`rows-${mode}`, mode);
  const answers = [];
  for (let n = 1; n <= 20; n++) {
    // "changed" sends a new value only 3 times in 20; the others send a new value every time.
    const value = mode === 'changed' ? Math.floor((n - 1) / 7) : n;
    answers.push(await d.send({ n, reported: { value } }));
  }
  d.ws.close();
  const later = answers.slice(1);
  return {
    mode,
    first: answers[0].rows,
    firstRegistry: answers[0].registryRows,
    laterTotal: later.reduce((s, a) => s + a.rows, 0),
    laterPerMessage: later.reduce((s, a) => s + a.rows, 0) / later.length,
    alarmsSet: answers.reduce((s, a) => s + a.alarmsSet, 0),
  };
}

/** Does the object sleep with the connection open, and does a command still arrive at once? */
async function sleeper(id, idleMs) {
  const d = await connect(id, 'merged');
  const a1 = await d.send({ n: 1, reported: { led: false } });
  const a2 = await d.send({ n: 2, reported: { led: false } });
  await sleep(idleMs); // the runtime puts an idle object to sleep after about 10 seconds
  const openAfterIdle = d.ws.readyState === WebSocket.OPEN;
  const asked = Date.now();
  // A request that touches no device object, sent at the same moment: tells a slow wake from a slow machine.
  const other = json('/debug/constructed').then(() => Date.now() - asked);
  const put = await json(`/d/${id}/desired`, { method: 'PUT', body: JSON.stringify({ led: true }) });
  const putReturnedMs = Date.now() - asked;
  for (let i = 0; i < 500 && d.pushes.length === 0; i++) await sleep(20);
  const push = d.pushes[0];
  const a3 = await d.send({ n: 3, reported: { led: true } });
  d.ws.close();
  return {
    idleMs,
    openAfterIdle,
    handledBeforeIdle: a2.handled,
    wokeAsNewInstance: push ? push.born !== a1.born : null,
    memoryStartedAgain: a3.handled === 1,
    attachmentKept: a3.connectedAt === a1.connectedAt,
    pushedTo: put.pushedTo,
    pushArrivedMs: push ? push.at - asked : null,
    putReturnedMs,
    otherRequestMs: await other,
    desiredSeenByDevice: a3.desired,
  };
}

/** The slow road: one round trip each time. */
async function slow() {
  const post = (n) => json('/d/slow', { method: 'POST', body: JSON.stringify({ n, reported: { value: n } }) });
  const a1 = await post(1);
  const a2 = await post(2);
  await json('/d/slow/desired', { method: 'PUT', body: JSON.stringify({ interval: 60 }) });
  const a3 = await post(3);
  return { first: a1.rows, later: a2.rows, desiredBefore: a2.desired, desiredAfter: a3.desired };
}

/** A device that stops talking: how long until the list says so? And does it come back? */
async function silent() {
  const d = await connect('silent', 'merged');
  await d.send({ n: 1, reported: { value: 1 } });
  const last = Date.now();
  let noticedMs = null;
  for (let i = 0; i < 100 && noticedMs === null; i++) {
    await sleep(500);
    const row = (await json('/devices')).find((x) => x.id === 'silent');
    if (row && row.online === 0) noticedMs = Date.now() - last;
  }
  const wentOffline = (await alarmsOf('silent')).find((a) => a.offline);
  const back = await d.send({ n: 2, reported: { value: 2 } });
  const onlineAgain = await online('silent');
  d.ws.close();
  return {
    silenceMs: SILENCE, noticedMs,
    rowsToGoOffline: wentOffline?.rows ?? null, registryRowsToGoOffline: wentOffline?.registryRows ?? null,
    rowsToComeBack: back.rows, registryRowsToComeBack: back.registryRows, onlineAgain,
  };
}

const online = async (id) => (await json('/devices')).find((x) => x.id === id)?.online === 1;
const alarmsOf = async (id) => (await json('/debug/alarms')).filter((a) => a.id === id);

/** Keeps talking with the same value: after the first message, what does watching for silence cost by itself? */
async function talker() {
  const d = await connect('talker', 'changed');
  const started = Date.now();
  let messages = 0;
  let rowsFromMessages = 0;
  while (Date.now() - started < 45_000) {
    const a = await d.send({ n: ++messages, reported: { value: 1 } });
    if (messages > 1) rowsFromMessages += a.rows;
    await sleep(5_000);
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  const fired = await alarmsOf('talker');
  const stillOnline = await online('talker');
  d.ws.close();
  return {
    seconds, messages, rowsFromMessages,
    alarmsFired: fired.length,
    rowsFromAlarms: fired.reduce((s, a) => s + a.rows, 0),
    everMarkedOffline: fired.some((a) => a.offline),
    stillOnline,
  };
}

/** Sleeps between messages and stores nothing for them: can the alarm, waking a sleeping object, still tell when the device last spoke? */
async function napper() {
  const d = await connect('napper', 'changed');
  const a1 = await d.send({ n: 1, reported: { value: 1 } });
  const first = Date.now();
  await sleep(6_000);
  const a2 = await d.send({ n: 2, reported: { value: 1 } }); // same value: nothing stored, "last seen" only in the connection
  const last = Date.now();
  // The alarm is due 20 s after the first message. The object has been idle since 6 s, so it is asleep by then.
  await sleep(first + 23_000 - Date.now());
  const onlineAfterFirstAlarm = await online('napper');
  let noticedMs = null;
  for (let i = 0; i < 60 && noticedMs === null; i++) {
    await sleep(250);
    if (!(await online('napper'))) noticedMs = Date.now() - last;
  }
  const fired = await alarmsOf('napper');
  d.ws.close();
  return {
    rowsForSecondMessage: a2.rows,
    onlineAfterFirstAlarm,
    firstAlarmRanInNewInstance: fired[0] ? fired[0].born !== a1.born : null,
    firstAlarmKnewLastMessage: fired[0] ? Math.abs(fired[0].last - last) < 1000 : null,
    alarmKnewItsOwnName: fired.length > 0,
    alarmsFired: fired.length,
    noticedMsAfterLastMessage: noticedMs,
  };
}

try {
  await ready();
  const [naive, merged, changed, sleeping, slowRoad, quiet, talking, napping] = await Promise.all([
    rows('naive'), rows('merged'), rows('changed'),
    Promise.all([13_000, 17_000].map((idle, i) => sleeper(`sleeper-${i + 1}`, idle))),
    slow(), silent(), talker(), napper(),
  ]);
  // Listing must not wake any device object.
  const before = (await json('/debug/constructed')).constructed;
  const list = await json('/devices');
  await json('/devices');
  const after = (await json('/debug/constructed')).constructed;
  console.log(JSON.stringify({
    rows: [naive, merged, changed], sleeping, slowRoad, quiet, talking, napping,
    list: { devices: list.length, deviceObjectsBuiltBefore: before, deviceObjectsBuiltAfter: after },
  }, null, 2));
} catch (e) {
  console.error(e);
  console.error(log.slice(-3000));
  process.exitCode = 1;
} finally {
  stop();
}
