// Check 08, second day. Waits for the daily limits to come back, then goes up to them again in an order that
// tells the causes apart, and this time keeps connections open from before, so that an object that is already
// connected can still be asked what works inside it. Runs by itself; everything goes to .check/day2.jsonl.
//
//   node 08-free-limits/day2.mjs          (the address is read from .check/address)
//
//   1. wait until writing works again (the limits reset at 00:00 UTC)
//   2. open three connections and keep them: ctl (asked what works), hib (left alone), stream (for step 5)
//   3. alarms only: 120,000 setAlarm(), no rows. Watch 30 minutes.
//   4. rows only: 105,000 SQL rows. Watch until writing stops, then ask ctl and hib what still works.
//   5. messages: 2,600,000 over the stream connection. Watch 40 minutes.
//
// This uses up the account's Durable Objects for the day. Run it only on an account kept for checks.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './setup.mjs';

const WebSocket = createRequire(import.meta.url)('ws');
const here = dirname(fileURLToPath(import.meta.url));
const FAST = process.env.DAY2_FAST === '1'; // a try on this machine: seconds for minutes, small numbers
const state = process.env.CHECK_KEY ? { dir: null, key: process.env.CHECK_KEY, name: 'local' } : load();
const base = (process.env.CHECK_ADDRESS ?? readFileSync(join(state.dir, 'address'), 'utf8')).trim().replace(/\/+$/, '');
const auth = { Authorization: `Bearer ${state.key}` };
const MINUTE = FAST ? 1000 : 60_000;
const N = FAST ? { arm: 300, rows: 10_000, messages: 3000 } : { arm: 120_000, rows: 105_000, messages: 2_600_000 };
const OPS = ['nothing', 'select', 'kvGet', 'getAlarm', 'arm', 'write'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = () => new Date().toTimeString().slice(0, 8);
const hide = (text) => String(text).replaceAll(base, '<address>').replaceAll(base.replace(/^https?:\/\//, ''), '<address>');
const note = (step, entry) => {
  if (state.dir) appendFileSync(join(state.dir, 'day2.jsonl'), JSON.stringify({ at: new Date().toISOString(), step, ...entry }) + '\n');
  console.error(`${clock()} [${step}] ${hide(JSON.stringify(entry)).slice(0, 700)}`);
};

const other = (() => {
  const file = join(here, '..', '02-on-account', '.check', 'state.json');
  if (!state.dir || !existsSync(file)) return null;
  const theirs = JSON.parse(readFileSync(file, 'utf8'));
  return { url: base.replace(state.name, theirs.name) + '/devices', headers: { Authorization: `Bearer ${theirs.key}` } };
})();

async function ask(path, init = {}) {
  try {
    const r = await fetch(base + path, { ...init, headers: auth });
    const text = await r.text();
    try { return { status: r.status, json: JSON.parse(text) }; } catch { return { status: r.status, text: text.replace(/\s+/g, ' ').slice(0, 120) }; }
  } catch (e) { return { failed: e.cause?.code ?? e.message }; }
}
const verdict = (v) => {
  if (v && !v.error && ('born' in v || 'n' in v || 'value' in v || 'at' in v || v.rowsWritten >= 1 || v.done === 1)) return 'ok';
  return v?.error ?? JSON.stringify(v ?? null);
};
let probes = 0;
/** Through the door, to the object "meter", which is not connected to anything: each billed thing on its own. */
async function probe() {
  const [worker, inside, theirs] = await Promise.all([
    ask('/nothing'),
    ask(`/probe?o=meter&fresh=fresh-${Date.now().toString(36)}-${probes++}`),
    other ? fetch(other.url, { headers: other.headers }).then((r) => r.status, (e) => e.message) : null,
  ]);
  const p = inside.json;
  return {
    worker: worker.status === 200 ? 'ok' : JSON.stringify(worker),
    ...(p ? Object.fromEntries(Object.entries(p).map(([k, v]) => [k, verdict(v)])) : { probe: JSON.stringify(inside) }),
    ...(theirs !== null ? { other: theirs === 200 ? 'ok' : String(theirs) } : {}),
  };
}

/** A connection that is kept. request(op) sends one message and waits for its answer. */
function connect(id, mode = 'echo') {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/${id}?mode=${mode}`, { headers: auth });
    const c = { id, ws, acks: 0, errors: 0, firstError: null, closed: null, refused: null, wake: null, n: 0, waiting: new Map() };
    ws.on('message', (data) => {
      const m = JSON.parse(data);
      c.acks++;
      if (m.error) { c.errors++; c.firstError ??= m; }
      c.waiting.get(m.ack)?.(m);
      c.wake?.();
    });
    ws.on('close', (code, reason) => { c.closed = { code, reason: String(reason) }; for (const f of c.waiting.values()) f({ closed: c.closed }); c.wake?.(); });
    ws.on('open', () => resolve(c));
    ws.on('unexpected-response', (req, res) => { let body = ''; res.on('data', (d) => { body += d; }); res.on('end', () => { c.refused = { status: res.statusCode, body: body.replace(/\s+/g, ' ').slice(0, 160) }; resolve(c); }); });
    ws.on('error', (e) => { if (!c.refused) { c.refused ??= { error: hide(e.message) }; resolve(c); } });
    c.request = (op) => new Promise((done) => {
      if (c.closed || c.refused) return done({ closed: c.closed ?? c.refused });
      const n = --c.n; // negative numbers, so they never collide with the numbers of a flood
      const timer = setTimeout(() => { c.waiting.delete(n); done({ timeout: true }); }, 10_000);
      c.waiting.set(n, (m) => { clearTimeout(timer); c.waiting.delete(n); done(m); });
      try { ws.send(JSON.stringify({ n, op })); } catch (e) { clearTimeout(timer); c.waiting.delete(n); done({ cannotSend: e.message }); }
    });
    c.ops = async () => {
      const line = {};
      for (const op of OPS) {
        const m = await c.request(op);
        line[op] = m.result ? verdict(m.result) : JSON.stringify(m);
        if (m.born) line.born = m.born;
      }
      return line;
    };
  });
}

/** Many messages over one connection, 200 in flight at once. Stops when the connection gives up. */
async function flood(c, total, everyMinute) {
  const started = Date.now();
  let sent = 0, stopped = null, lastTick = Date.now();
  const before = c.acks;
  while (!stopped && sent < total) {
    const upTo = Math.min(total, sent + 200);
    try { for (; sent < upTo; sent++) c.ws.send(JSON.stringify({ n: sent + 1 })); } catch (e) { stopped = `cannot send: ${e.message}`; break; }
    let lastProgress = Date.now(), seen = c.acks;
    while (c.acks - before < sent && !c.closed) {
      await Promise.race([new Promise((r) => { c.wake = r; }), sleep(1000)]);
      if (c.acks !== seen) { seen = c.acks; lastProgress = Date.now(); }
      if (Date.now() - lastProgress > 20_000) { stopped = 'no answer for 20 seconds'; break; }
    }
    if (c.closed) stopped = 'the connection closed';
    else if (c.errors) stopped = 'the object answered with an error';
    if (everyMinute && Date.now() - lastTick > MINUTE) { lastTick = Date.now(); await everyMinute(sent); }
  }
  return { asked: total, sent, answered: c.acks - before, seconds: Math.round((Date.now() - started) / 100) / 10, stopped: stopped ?? 'no: every message was answered', closed: c.closed, firstError: c.firstError };
}
process.on('uncaughtException', (e) => { note('crashed', { error: hide(e.stack ?? e.message).slice(0, 400) }); process.exit(1); });
// Only a refusal that names the free tier counts as "stopped". A single slow answer does not.
const bad = (line) => Object.entries(line).filter(([k, v]) => k !== 'born' && /Exceeded|free tier/i.test(String(v))).map(([k]) => k);
const odd = (line) => Object.entries(line).filter(([k, v]) => k !== 'born' && v !== 'ok').map(([k]) => k);

// 1. Wait until writing works again.
let waited = 0;
for (;;) {
  const line = await probe();
  if (line.write === 'ok' && line.fresh === 'ok') { note('1 wait', { works: line }); break; }
  if (waited % 12 === 0) note('1 wait', { notYet: line });
  if (++waited > 15 * 12) { note('1 wait', { gaveUp: 'writing did not come back in 15 hours' }); process.exit(1); }
  await sleep(FAST ? 2000 : 300_000);
}
await sleep(2 * MINUTE);

// 2. Connections from before any limit.
const ctl = await connect('ctl');
const hib = await connect('hib');
const stream = await connect('stream');
if (ctl.refused || hib.refused || stream.refused) { note('2 connect', { refused: [ctl.refused, hib.refused, stream.refused] }); process.exit(1); }
await ctl.request('write'); await hib.request('write'); // so that each has a table to read
const hibBorn = (await hib.request('nothing')).born;
note('2 connect', { ctl: await ctl.ops(), through: await probe() });

// 3. Alarms only.
const armer = await connect('meter', 'arm');
const armed = armer.refused ? { refused: armer.refused } : await flood(armer, N.arm);
try { armer.ws.close(); } catch { /* closed already */ }
note('3 alarms', { sent: armed });
let alarmsStopped = null;
for (let minute = 1; minute <= 30; minute++) {
  await sleep(MINUTE);
  const line = { ctl: await ctl.ops(), through: await probe() };
  await stream.request('nothing'); // keeps the third connection from being dropped for silence
  const wrong = [...bad(line.ctl), ...bad(line.through)];
  if (wrong.length || odd(line.ctl).length || odd(line.through).length || minute % 10 === 0) note('3 alarms', { minute, ...line });
  if (wrong.length) { alarmsStopped ??= minute; if (minute >= alarmsStopped + 2) break; }
}
note('3 alarms', { verdict: alarmsStopped ? `something stopped ${alarmsStopped} minutes after ${N.arm} alarms and no rows` : `nothing stopped in 30 minutes after ${N.arm} alarms and no rows` });

// 4. Rows only.
let rows = 0, rowsStop = null;
if (!alarmsStopped) {
  while (rows < N.rows && !rowsStop) {
    const r = await ask(`/rows?o=meter&n=${Math.min(5000, N.rows - rows)}`, { method: 'POST' });
    if (r.json?.rowsWritten > 0) rows += r.json.rowsWritten; else rowsStop = r;
  }
}
const rowsDoneAt = Date.now();
note('4 rows', { written: rows, stopped: rowsStop });
let writeStoppedAfter = null;
for (let tick = 1; tick <= 80; tick++) { // every 30 seconds, up to 40 minutes
  await sleep(MINUTE / 2);
  const line = { ctl: await ctl.ops(), ...(tick % 2 === 0 ? { through: await probe() } : {}) };
  if (tick % 2 === 0) await stream.request('nothing');
  const wrong = [...bad(line.ctl), ...(line.through ? bad(line.through) : [])];
  if (wrong.length && writeStoppedAfter === null) writeStoppedAfter = Math.round((Date.now() - rowsDoneAt) / 1000);
  if (wrong.length || odd(line.ctl).length || tick % 20 === 0) note('4 rows', { seconds: Math.round((Date.now() - rowsDoneAt) / 1000), ...line });
  if (writeStoppedAfter !== null && Date.now() - rowsDoneAt > (writeStoppedAfter + 10 * 60) * (FAST ? 0 : 1000)) break;
}
note('4 rows', { verdict: writeStoppedAfter === null ? 'nothing stopped in 40 minutes' : `something stopped ${writeStoppedAfter} seconds after the last row` });
// What works now: in an object that was left alone (it has slept), on a second connection to a connected object,
// and on a connection to an object that never existed.
const hibNow = await hib.ops();
const second = await connect('ctl');
const never = await connect(`never-${Date.now().toString(36)}`);
note('4 rows', {
  objectThatSlept: { ...hibNow, startedAgain: hibNow.born !== undefined && hibNow.born !== hibBorn },
  secondConnectionToAConnectedObject: second.refused ? { refused: second.refused } : await second.ops(),
  connectionToANewObject: never.refused ? { refused: never.refused } : await never.ops(),
});
try { second.ws.close(); never.ws.close(); } catch { /* closed already */ }

// 5. Messages that touch nothing, over the connection opened in step 2.
if (stream.closed) note('5 messages', { theConnectionFromStep2WasClosed: stream.closed });
const flooded = stream.closed ? { skipped: 'no connection' } : await flood(stream, N.messages, async (sent) => {
  const line = { ctl: { nothing: verdict((await ctl.request('nothing')).result) }, through: await probe() };
  if (line.ctl.nothing !== 'ok' || line.through.plain !== 'ok' || sent % 500_000 < 5000) note('5 messages', { sent, ...line });
});
note('5 messages', { sent: flooded });
let last = '';
for (let minute = 1; minute <= 40; minute++) {
  await sleep(MINUTE);
  const line = { stream: verdict((await stream.request('nothing')).result ?? null), ctl: await ctl.ops(), through: await probe() };
  const now = JSON.stringify(line).replace(/"born":\d+,?/g, '');
  if (now !== last || minute === 40) { note('5 messages', { minute, ...line }); last = now; }
}
note('done', {});
for (const c of [ctl, hib, stream]) try { c.ws.close(); } catch { /* closed already */ }
await sleep(1000);
process.exit(0);
