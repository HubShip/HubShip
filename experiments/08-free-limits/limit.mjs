// Check 08: goes up to the free plan's daily limits for Durable Objects, one kind of use at a time, and
// watches what stops. Each step is its own command, so that the next one can be chosen after reading the last.
//
//   node 08-free-limits/limit.mjs arm 60000         one setAlarm() per WebSocket message
//   node 08-free-limits/limit.mjs rows 45000        SQL rows, 5,000 per request
//   node 08-free-limits/limit.mjs messages 2600000  WebSocket messages that touch no storage
//   node 08-free-limits/limit.mjs watch 30          ask once a minute for 30 minutes (stops 3 minutes after a change)
//   node 08-free-limits/limit.mjs until 09:20       ask every 5 minutes until that time (the limits reset at 00:00 UTC)
//
// The address is read from .check/address. Every step adds lines to .check/log.jsonl.
// This uses up the account's Durable Objects for the day. Run it only on an account kept for checks.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './setup.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// CHECK_KEY and CHECK_ADDRESS in the environment are for trying this against a local server.
const state = process.env.CHECK_KEY ? { dir: null, key: process.env.CHECK_KEY, name: 'local' } : load();
const base = (process.env.CHECK_ADDRESS ?? readFileSync(join(state.dir, 'address'), 'utf8')).trim().replace(/\/+$/, '');
const auth = { Authorization: `Bearer ${state.key}` };
const [command, amount] = process.argv.slice(2);
const OBJECT = 'meter';
const WINDOW = 200; // messages in flight at once
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = () => new Date().toTimeString().slice(0, 8);
const log = (entry) => { if (state.dir) appendFileSync(join(state.dir, 'log.jsonl'), JSON.stringify({ at: new Date().toISOString(), command, ...entry }) + '\n'); };
const say = (text) => console.error(`${clock()} ${text}`);

// The worker of check 02, if it is still on the same account: shows whether a limit stops other workers too.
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
    try { return { status: r.status, json: JSON.parse(text) }; } catch { return { status: r.status, text: text.replace(/\s+/g, ' ').slice(0, 160) }; }
  } catch (e) { return { failed: e.cause?.code ?? e.message }; }
}

let probes = 0;
/** One line of "what still works": ok, or the text of the failure. */
async function probe(device) {
  const tag = `${Date.now().toString(36)}-${probes++}`;
  const [worker, inside, theirs] = await Promise.all([
    ask('/nothing'),
    ask(`/probe?o=${OBJECT}&fresh=fresh-${tag}`),
    other ? fetch(other.url, { headers: other.headers }).then(async (r) => ({ status: r.status, text: r.ok ? '' : (await r.text()).replace(/\s+/g, ' ').slice(0, 160) }), (e) => ({ failed: e.message })) : null,
  ]);
  const short = (v, good) => (v && good(v) ? 'ok' : JSON.stringify(v?.error ?? v));
  const p = inside.json;
  const line = {
    worker: worker.status === 200 ? 'ok' : JSON.stringify(worker),
    ...(p ? {
      plain: short(p.plain, (v) => v.born > 0),
      read: short(p.read, (v) => v.n >= 0),
      ...(p.select ? { select: short(p.select, (v) => v.n >= 0), kvGet: short(p.kvGet, (v) => 'value' in v), getAlarm: short(p.getAlarm, (v) => 'at' in v) } : {}),
      write: short(p.write, (v) => v.rowsWritten >= 1),
      alarm: short(p.alarm, (v) => v.done === 1 && !v.error),
      fresh: short(p.fresh, (v) => v.born > 0),
    } : { probe: JSON.stringify(inside) }),
    ...(theirs ? { other: theirs.status === 200 ? 'ok' : JSON.stringify(theirs) } : {}),
    ...(device ? { device: await device.beat() } : {}),
  };
  log({ probe: line });
  return line;
}
const flat = (line) => Object.entries(line).map(([k, v]) => `${k}=${v}`).join(' ');

function open(id, mode) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/${id}?mode=${mode}`, { headers: auth });
    const c = { ws, acks: 0, errors: 0, firstError: null, closed: null, wake: null };
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if ('ack' in m) { c.acks++; if (m.error) { c.errors++; c.firstError ??= { atMessage: m.ack, ...m }; } c.wake?.(); } };
    ws.onclose = (e) => { c.closed = { code: e.code, reason: e.reason }; c.wake?.(); };
    ws.onopen = () => resolve(c);
    ws.onerror = () => resolve({ ...c, failed: true });
  });
}

/** A connection that stays open, like a device: one message per probe. Opens again when it was closed. */
function deviceConnection() {
  let c = null;
  let n = 0;
  return {
    async beat() {
      let note = '';
      if (!c || c.closed || c.failed) {
        if (c?.closed) note = `closed(${c.closed.code}${c.closed.reason ? ' ' + c.closed.reason : ''}) `;
        c = await open('device', 'echo');
        if (c.failed) return `${note}cannot connect`;
        note += 'connected ';
      }
      const before = c.acks;
      try { c.ws.send(JSON.stringify({ n: ++n })); } catch (e) { return `${note}cannot send: ${e.message}`; }
      for (let i = 0; i < 50 && c.acks === before && !c.closed; i++) await sleep(100);
      return note + (c.acks > before ? 'ok' : c.closed ? `closed(${c.closed.code}${c.closed.reason ? ' ' + c.closed.reason : ''})` : 'no answer in 5 s');
    },
    close() { try { c?.ws.close(); } catch { /* closed already */ } },
  };
}

/** Sends messages over one connection until the count is reached, an error comes back, or the connection gives up. */
async function stream(mode, total) {
  const started = Date.now();
  const c = await open(OBJECT, mode);
  let sent = 0;
  let stopped = c.failed ? 'could not connect' : null;
  let probing = false;
  const side = [];
  const timer = setInterval(async () => {
    if (probing) return;
    probing = true;
    const line = await probe();
    side.push({ sent, ...line });
    if (Object.values(line).some((v) => v !== 'ok')) say(`while sending (${sent} sent): ${flat(line)}`);
    probing = false;
  }, 60_000);
  while (!stopped && sent < total) {
    const upTo = Math.min(total, sent + WINDOW);
    for (; sent < upTo; sent++) c.ws.send(JSON.stringify({ n: sent + 1 }));
    let lastProgress = Date.now();
    let seen = c.acks;
    while (c.acks < sent && !c.closed) {
      await Promise.race([new Promise((r) => { c.wake = r; }), sleep(1000)]);
      if (c.acks !== seen) { seen = c.acks; lastProgress = Date.now(); }
      if (Date.now() - lastProgress > 20_000) { stopped = 'no answer for 20 seconds'; break; }
    }
    if (c.closed) stopped = 'the connection closed';
    else if (c.errors) stopped = 'the object answered with an error';
    if (sent % 100_000 === 0) say(`${sent} sent, ${c.acks} answered, ${Math.round((Date.now() - started) / 1000)} s`);
  }
  clearInterval(timer);
  if (!c.closed && !c.failed) c.ws.close();
  return { mode, asked: total, sent, answered: c.acks, seconds: Math.round((Date.now() - started) / 100) / 10, stopped: stopped ?? 'no: every message was answered', closed: c.closed, errors: c.errors, firstError: c.firstError, probesWhileSending: side.filter((s) => Object.entries(s).some(([k, v]) => k !== 'sent' && v !== 'ok')).slice(0, 5) };
}

const total = Number(amount);
let result;
if (command === 'arm' || command === 'messages') {
  const before = await probe();
  const sentResult = await stream(command === 'arm' ? 'arm' : 'echo', total);
  result = { before: flat(before), ...sentResult, after: flat(await probe()) };
} else if (command === 'rows') {
  const before = await probe();
  let rowsWritten = 0, rowsRead = 0, requests = 0, stopped = null;
  while (rowsWritten < total && !stopped) {
    const r = await ask(`/rows?o=${OBJECT}&n=${Math.min(5000, total - rowsWritten)}`, { method: 'POST' });
    requests++;
    if (r.json?.rowsWritten > 0) { rowsWritten += r.json.rowsWritten; rowsRead += r.json.rowsRead; } else stopped = r;
  }
  result = { before: flat(before), asked: total, rowsWritten, rowsRead, requests, stopped: stopped ?? 'no: every request was answered', after: flat(await probe()) };
} else if (command === 'watch' || command === 'until') {
  const every = command === 'watch' ? 60_000 : 300_000;
  let end;
  if (command === 'watch') end = Date.now() + total * 60_000;
  else { const [h, m] = amount.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); end = d.getTime(); }
  const device = deviceConnection();
  const changes = [];
  let last = null, asked = 0, stopAt = Infinity;
  while (Date.now() < Math.min(end, stopAt)) {
    const line = flat(await probe(device));
    asked++;
    const steady = line.replace(/connected /, '');
    if (steady !== last) {
      say(line);
      changes.push({ at: clock(), line });
      if (command === 'watch' && last !== null) stopAt = Math.min(stopAt, Date.now() + 3 * 60_000); // a change: look three more minutes, then stop
      last = steady;
    }
    await sleep(every);
  }
  device.close();
  result = { asked, everySeconds: every / 1000, changes };
} else {
  console.error('usage: node 08-free-limits/limit.mjs arm|rows|messages|watch|until <amount>');
  process.exit(2);
}
log({ result });
console.log(JSON.stringify(result, null, 2));
