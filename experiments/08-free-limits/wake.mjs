// Does the time an object takes to wake change with the hour? One connection is left alone for five minutes
// (the object sleeps long before that), then one message is sent and the answer is timed: that is a wake.
// One second later a second message is timed: the object is still awake, so that is the road alone.
//
//   node 08-free-limits/wake.mjs until 09:30     (the address is read from .check/address)
import { appendFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { load } from './setup.mjs';

const WebSocket = createRequire(import.meta.url)('ws');
const state = load();
const base = readFileSync(join(state.dir, 'address'), 'utf8').trim().replace(/\/+$/, '');
const [h, m] = (process.argv[3] ?? '09:30').split(':').map(Number);
const end = new Date(); end.setHours(h, m, 0, 0); if (end <= new Date()) end.setDate(end.getDate() + 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const note = (entry) => appendFileSync(join(state.dir, 'wake.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');

function open() {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/wake?mode=echo`, { headers: { Authorization: `Bearer ${state.key}` } });
    ws.on('open', () => resolve(ws));
    ws.on('error', () => resolve(null));
    ws.on('unexpected-response', () => resolve(null));
  });
}
/** Sends one message and returns the milliseconds until its answer, or null after 10 seconds. */
function timed(ws, n) {
  return new Promise((resolve) => {
    const started = performance.now();
    const onMessage = (data) => { if (JSON.parse(data).ack === n) { ws.off('message', onMessage); resolve(Math.round((performance.now() - started) * 10) / 10); } };
    ws.on('message', onMessage);
    try { ws.send(JSON.stringify({ n })); } catch { resolve(null); }
    setTimeout(() => { ws.off('message', onMessage); resolve(null); }, 10_000);
  });
}

let ws = null, n = 0;
const all = [];
while (Date.now() < end) {
  if (!ws || ws.readyState !== WebSocket.OPEN) { ws = await open(); if (!ws) { note({ what: 'cannot connect' }); await sleep(300_000); continue; } note({ what: 'connected' }); }
  await sleep(300_000);
  if (ws.readyState !== WebSocket.OPEN) { note({ what: 'closed while waiting' }); continue; }
  const asleep = await timed(ws, ++n);
  await sleep(1000);
  const awake = await timed(ws, ++n);
  note({ asleepMs: asleep, awakeMs: awake });
  all.push({ asleep, awake });
}
try { ws?.close(); } catch { /* closed already */ }
const usable = all.filter((x) => x.asleep !== null && x.awake !== null);
const median = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? null;
console.log(JSON.stringify({ measured: all.length, answered: usable.length, medianAsleepMs: median(usable.map((x) => x.asleep)), medianAwakeMs: median(usable.map((x) => x.awake)), slowestAsleepMs: Math.max(...usable.map((x) => x.asleep)) }, null, 2));
