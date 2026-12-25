// Holds three WebSocket connections open for hours, the three ways a small device might, and writes down
// every time one closes: after how long, and with what code.
//
//   idle   sends nothing at all
//   talk   sends one small message every 50 seconds (the object wakes for it)
//   ping   sends a WebSocket protocol ping every 30 seconds (no message, the object is not woken)
//
//   node 08-free-limits/hold.mjs until 09:30     (the address is read from .check/address)
//   node 08-free-limits/hold.mjs until 16:00 as day   a second set, on its own objects, written to .check/hold-day.jsonl
//
// A closed connection is opened again after 10 seconds, then after longer waits, at most 5 minutes.
import { appendFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { load } from './setup.mjs';

const WebSocket = createRequire(import.meta.url)('ws'); // the built-in WebSocket cannot send protocol pings
const state = process.env.CHECK_KEY ? { dir: null, key: process.env.CHECK_KEY } : load();
const base = (process.env.CHECK_ADDRESS ?? readFileSync(join(state.dir, 'address'), 'utf8')).trim().replace(/\/+$/, '');
const [, until, , label] = process.argv.slice(2);
const logName = label ? `hold-${label}.jsonl` : 'hold.jsonl';
const [h, m] = (until ?? '09:30').split(':').map(Number);
const end = new Date(); end.setHours(h, m, 0, 0); if (end <= new Date()) end.setDate(end.getDate() + 1);
const clock = () => new Date().toTimeString().slice(0, 8);
const note = (entry) => {
  if (state.dir) appendFileSync(join(state.dir, logName), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
  console.error(`${clock()} ${entry.kind} ${entry.what}${entry.detail ? ' ' + JSON.stringify(entry.detail) : ''}`);
};

const totals = {};
function hold(kind) {
  const t = totals[kind] = { opened: 0, closed: 0, refused: 0, longestMinutes: 0, answers: 0, missed: 0 };
  let wait = 10_000;
  const connect = () => {
    if (Date.now() > end) return;
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/hold-${label ? `${label}-` : ''}${kind}?mode=echo`, { headers: { Authorization: `Bearer ${state.key}` } });
    let openedAt = 0, timer = null, n = 0, waiting = 0;
    ws.on('open', () => {
      openedAt = Date.now(); t.opened++; wait = 10_000;
      note({ kind, what: 'opened' });
      if (kind === 'talk') timer = setInterval(() => { if (waiting) t.missed++; waiting = 1; ws.send(JSON.stringify({ n: ++n })); }, 50_000);
      if (kind === 'ping') timer = setInterval(() => { if (waiting) t.missed++; waiting = 1; ws.ping(); }, 30_000);
    });
    ws.on('message', () => { waiting = 0; t.answers++; });
    ws.on('pong', () => { waiting = 0; t.answers++; });
    ws.on('unexpected-response', (req, res) => { let body = ''; res.on('data', (d) => { body += d; }); res.on('end', () => { t.refused++; note({ kind, what: 'refused', detail: { status: res.statusCode, body: body.replace(/\s+/g, ' ').slice(0, 200) } }); again(); }); });
    ws.on('error', (e) => { if (!openedAt && !/Unexpected server response/.test(e.message)) { t.refused++; note({ kind, what: 'could not connect', detail: e.message }); again(); } });
    ws.on('close', (code, reason) => {
      clearInterval(timer);
      if (!openedAt) return;
      const minutes = Math.round((Date.now() - openedAt) / 6000) / 10;
      t.closed++; t.longestMinutes = Math.max(t.longestMinutes, minutes);
      note({ kind, what: 'closed', detail: { code, reason: String(reason), afterMinutes: minutes } });
      again();
    });
    let scheduled = false;
    const again = () => { if (scheduled) return; scheduled = true; setTimeout(connect, wait); wait = Math.min(wait * 2, 300_000); };
    setTimeout(() => { if (ws.readyState === WebSocket.OPEN) { t.longestMinutes = Math.max(t.longestMinutes, Math.round((Date.now() - openedAt) / 6000) / 10); ws.close(1000); } }, Math.max(0, end - Date.now()));
  };
  connect();
}
for (const kind of ['idle', 'talk', 'ping']) hold(kind);
setTimeout(() => { setTimeout(() => { console.log(JSON.stringify(totals, null, 2)); process.exit(0); }, 3000); }, Math.max(0, end - Date.now()));
