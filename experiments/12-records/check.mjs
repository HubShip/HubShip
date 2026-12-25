// Starts the worker on this machine and keeps 30 days of one value a minute, in each of three ways.
// The first day arrives as WebSocket messages, one a minute as a device would send them; the other days are
// filled in inside the object through the same code. Prints what each way cost: rows written, rows read,
// bytes kept, and what a graph and a clean-up cost.
// Run from experiments/: npm run check:12   (a few minutes; no Cloudflare account needed)
// Row counts are the SQL cursor's own (check 02 found them equal to the dashboard's). Times mean nothing here.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const WS = createRequire(import.meta.url)('ws'); // can cut a connection without saying goodbye
const PORT = 8792;
const base = `http://127.0.0.1:${PORT}`;
const DAYS = Number(process.env.DAYS ?? '30');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = async (path) => (await fetch(base + path)).json();

const state = mkdtempSync(join(tmpdir(), 'check-12-'));
const server = spawn(process.execPath, [join(here, '..', 'node_modules', '.bin', 'wrangler'), 'dev', '--port', String(PORT), '--inspector-port', '9292', '--persist-to', state],
  { cwd: here, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = '';
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const stop = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone already */ } rmSync(state, { recursive: true, force: true }); };
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stop(); process.exit(130); });

async function ready() {
  for (let i = 0; i < 240; i++) {
    try { if ((await fetch(`${base}/ready?o=x`)).ok) return; } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error('the worker did not start:\n' + log);
}

/** A device. play(points) sends them, 60 at a time, and resolves with the summed cost once every one is answered. */
function connect(id, mode, cap = 60) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/d/${id}?mode=${mode}&cap=${cap}`);
    let waiting = null, n = 0;
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (!waiting) return;
      waiting.sum.w += m.w; waiting.sum.r += m.r; waiting.sum.last = m;
      if (m.error) waiting.sum.errors.push(m.error);
      if (--waiting.left === 0) { const done = waiting; waiting = null; done.resolve(); }
    };
    const chunk = (points, sum) => new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error(`${id}: ${waiting?.left} of ${points.length} messages were not answered`)), 120_000);
      waiting = { left: points.length, sum, resolve: () => { clearTimeout(timer); done(); } };
      for (const [t, v] of points) ws.send(JSON.stringify({ n: ++n, t, v }));
    });
    ws.onopen = () => resolve({
      play: async (points) => {
        const sum = { w: 0, r: 0, last: null, errors: [] };
        for (let i = 0; i < points.length; i += 60) await chunk(points.slice(i, i + 60), sum);
        return sum;
      },
      close: () => new Promise((r) => { ws.onclose = r; ws.close(1000); }),
    });
    ws.onerror = () => reject(new Error('could not connect ' + id));
  });
}

// A room temperature: a slow wave and a little noise, two decimals. The same line is in src/index.js.
const value = (t) => Math.round((21 + 4 * Math.sin(t / 229) + ((t * 7919) % 100) / 250) * 100) / 100;
const minutes = (from, count) => Array.from({ length: count }, (_, i) => [from + i, value(from + i)]);

const step = (text) => console.error(`${new Date().toTimeString().slice(0, 8)} ${text}`);

async function layout(label, mode, cap) {
  step(`layout ${label}`);
  const id = `dev-${label}`;
  const device = await connect(id, mode, cap);
  // As messages, the way a device sends them. On this machine a message that writes waits for the disk, so the
  // ways that write on every message get two hours of messages; "buffer" gets the whole first day.
  const sent = mode === 'buffer' ? 1440 : 120;
  const messages = await device.play(minutes(0, sent));
  await device.close(); // "buffer" writes what still waits
  await sleep(300);
  const all = 1440 * DAYS;
  const rest = await json(`/fill?o=${id}&mode=${mode}&cap=${cap ?? 60}&from=${sent}&count=${all - sent}`);
  const bytes = (await json(`/size?o=${id}`)).bytes;
  const kinds = mode === 'each' ? null : await json(`/kinds?o=${id}`);
  // Do the stored values of the first and the last hour read back as what was sent?
  let intact = null;
  if (mode !== 'each') {
    intact = true;
    for (const h of [0, 24 * DAYS - 1]) {
      const stored = (await json(`/hour?o=${id}&h=${h}`))?.values;
      const wanted = minutes(h * 60, 60).map(([, v]) => v);
      if (!stored || stored.length !== 60 || stored.some((v, i) => Math.abs(v - wanted[i]) > 0.005)) intact = false;
    }
  }
  const table = mode === 'each' ? 'each' : 'hour';
  const graphDay = await json(`/day?o=${id}&mode=${table}&h0=${24 * (DAYS - 1)}`);
  const graphMonth = await json(`/summary?o=${id}&mode=${table}&h0=0&h1=${24 * DAYS}`);
  const expire = await json(`/expire?o=${id}&mode=${table}&h1=24`); // drop the detail of the first day
  return {
    label,
    asMessages: { values: sent, rowsWritten: messages.w, rowsRead: messages.r },
    rowsWrittenPerDay: Math.round(((messages.w + rest.w) / DAYS) * 10) / 10,
    rowsReadPerDay: Math.round(((messages.r + rest.r) / DAYS) * 10) / 10,
    bytesAfterAll: bytes,
    bytesPerValue: Math.round((bytes / all) * 10) / 10,
    storedAs: kinds,
    valuesReadBackIntact: intact,
    graphOfOneDay: { rowsRead: graphDay.r, values: graphDay.values },
    summaryOfAll: { rowsRead: graphMonth.r, lines: graphMonth.rows },
    dropOneDayOfDetail: { rowsWritten: expire.w, rowsRead: expire.r, bytesAfter: expire.bytesAfter },
    errors: messages.errors.slice(0, 2),
  };
}

/** How many values fit in one attachment, as plain numbers and as 4-byte floats. */
async function attachmentLimit(mode) {
  step(`attachment ${mode}`);
  const device = await connect(`grow-${mode}`, mode);
  let held = 0, error = null;
  for (let i = 0; i < 400 && !error; i++) {
    const c = await device.play(minutes(i * 50, 50));
    if (c.errors.length) error = c.errors[0]; else held = c.last.held;
  }
  await device.close();
  return { mode, heldBeforeRefused: held, error };
}

/** Do values that wait in the attachment survive the object leaving memory? */
async function sleepThrough() {
  step('sleep through');
  const device = await connect('dev-sleep', 'buffer', 60);
  const before = await device.play(minutes(0, 30));
  await sleep(25_000); // with nothing arriving, the object leaves memory after about 10 seconds
  const after = await device.play(minutes(30, 31)); // the 61st value belongs to the next hour and writes the first
  await sleep(200);
  const stored = await json('/hour?o=dev-sleep&h=0');
  await device.close();
  return { builtAgain: before.last.born !== after.last.born, rowsWrittenBeforeSleep: before.w, rowsWrittenAfter: after.w, storedInHour0: stored ? { n: stored.n, kind: stored.kind, values: stored.values?.length ?? null } : null };
}

/** Values still waiting when the connection ends: are they written? Once with a proper close, once cut off. */
async function endOfConnection() {
  step('end of connection');
  const polite = await connect('dev-close', 'buffer', 60);
  await polite.play(minutes(0, 10));
  await polite.close();
  await sleep(1000);
  const afterClose = await json('/hour?o=dev-close&h=0');

  const cut = new WS(`ws://127.0.0.1:${PORT}/d/dev-cut?mode=buffer&cap=60`);
  await new Promise((r) => cut.on('open', r));
  let answered = 0;
  cut.on('message', () => { answered++; });
  for (const [t, v] of minutes(0, 10)) cut.send(JSON.stringify({ n: t + 1, t, v }));
  for (let i = 0; i < 100 && answered < 10; i++) await sleep(50);
  cut.terminate(); // the socket is destroyed: no close frame is sent
  let afterCut = null;
  for (let i = 0; i < 20 && !afterCut; i++) { await sleep(1000); afterCut = await json('/hour?o=dev-cut&h=0'); }
  return {
    closed: afterClose ? { stored: afterClose.values?.length ?? 0 } : { stored: 0 },
    cutOff: afterCut ? { stored: afterCut.values?.length ?? 0 } : { stored: 0, waitedSeconds: 20 },
  };
}

try {
  await ready();
  step('ready');
  const out = { days: DAYS, layouts: [], attachment: [], sleepThrough: null, endOfConnection: null, plainJoin: null };
  out.layouts.push(await layout('each', 'each'));
  out.layouts.push(await layout('hour', 'hour'));
  out.layouts.push(await layout('buffer60', 'buffer', 60));
  out.layouts.push(await layout('buffer15', 'buffer', 15));
  out.attachment.push(await attachmentLimit('grow'));
  out.attachment.push(await attachmentLimit('grow32'));
  out.sleepThrough = await sleepThrough();
  out.endOfConnection = await endOfConnection();
  // What goes wrong with a plain || : two hours, added to one value at a time.
  step('plain join');
  await json('/plain-fill?o=dev-plain&from=0&count=120');
  out.plainJoin = { storedAs: await json('/kinds?o=dev-plain'), hour0: await json('/hour?o=dev-plain&h=0') };
  console.log(JSON.stringify(out, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  stop();
}
