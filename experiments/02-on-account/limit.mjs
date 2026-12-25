// Sends many WebSocket messages to one object that stores nothing for them, to find where the free plan's
// daily limit of 100,000 requests really is: at 100,000 messages, or at 20 times that.
// The dashboard counts every message as one request; the price list says 20 messages are billed as one.
//
//   npm run limit:02 -- https://<name>.<subdomain>.workers.dev [how many messages, default 150000]
//
// After sending, it asks the object once a minute for 40 minutes (WATCH_MINUTES), in case the limit bites late.
//
// If the limit is counted per message, this uses up the account's Durable Objects requests for the day:
// they come back at 00:00 UTC. Run it only on an account kept for checks.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from './setup.mjs';

const target = process.argv.slice(2).find((a) => /^https?:\/\//.test(a));
const total = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 150_000);
if (!target) {
  console.error('Give the address:  npm run limit:02 -- https://<name>.<subdomain>.workers.dev [how many]');
  process.exit(2);
}
// CHECK_KEY in the environment is for trying this script against a local server with a throwaway key.
const state = process.env.CHECK_KEY ? { dir: null, key: process.env.CHECK_KEY } : load();
const base = target.replace(/\/+$/, '');
const auth = { Authorization: `Bearer ${state.key}` };
const tag = Date.now().toString(36).slice(-4);
const name = `limit-${tag}`;
const WINDOW = 200; // messages in flight at once
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function probe(path, init = {}) {
  try {
    const r = await fetch(base + path, { ...init, headers: auth });
    return { status: r.status, body: (await r.text()).slice(0, 200) };
  } catch (e) {
    return { failed: e.cause?.code ?? e.message };
  }
}

function open(id) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/d/${id}?mode=changed`, { headers: auth });
    const c = { ws, acks: 0, closed: null, wake: null };
    ws.onmessage = (e) => { if ('ack' in JSON.parse(e.data)) { c.acks++; c.wake?.(); } };
    ws.onclose = (e) => { c.closed = { code: e.code, reason: e.reason }; c.wake?.(); };
    ws.onopen = () => resolve(c);
    ws.onerror = () => resolve({ ...c, failed: true });
  });
}

const started = Date.now();
const before = { workerAlone: await probe('/nothing'), list: await probe('/devices') };
const c = await open(name);
let sent = 0;
let stopped = null;
if (c.failed) stopped = 'could not connect';
while (!stopped && sent < total) {
  const upTo = Math.min(total, sent + WINDOW);
  for (; sent < upTo; sent++) c.ws.send(JSON.stringify({ n: sent + 1, reported: { value: 1 } }));
  // Wait until every message of this window is answered, the connection closes, or nothing happens for 20 seconds.
  let lastProgress = Date.now();
  let seen = c.acks;
  while (c.acks < sent && !c.closed) {
    await Promise.race([new Promise((r) => { c.wake = r; }), sleep(1000)]);
    if (c.acks !== seen) { seen = c.acks; lastProgress = Date.now(); }
    if (Date.now() - lastProgress > 20_000) { stopped = 'no answer for 20 seconds'; break; }
  }
  if (c.closed) stopped = 'the connection closed';
  if (sent % 10_000 === 0) console.error(`${sent} sent, ${c.acks} answered, ${Math.round((Date.now() - started) / 1000)} s`);
}
const seconds = Math.round((Date.now() - started) / 100) / 10;

// What still works afterwards?
const after = {
  workerAlone: await probe('/nothing'),
  list: await probe('/devices'),
  slowRoadToANewObject: await probe(`/d/${name}-probe`, { method: 'POST', body: JSON.stringify({ n: 1, reported: { value: 1 } }) }),
  newConnection: await open(`${name}-again`).then((again) => { const ok = !again.failed; again.ws.close(); return ok ? 'opened' : 'refused'; }),
};
if (!c.closed) c.ws.close();

// The numbers reach Cloudflare's own counters late, so the limit may bite late too. Keep asking once a minute.
const watchMinutes = Number(process.env.WATCH_MINUTES ?? 40);
const watched = [];
for (let minute = 1; minute <= watchMinutes; minute++) {
  await sleep(60_000);
  const p = await probe(`/d/${name}-probe`, { method: 'POST', body: JSON.stringify({ n: minute + 1, reported: { value: 1 } }) });
  watched.push({ minute, status: p.status ?? p.failed, body: p.status === 200 ? undefined : p.body });
  console.error(`minute ${minute}: ${p.status ?? p.failed}`);
  if (p.status !== 200) break;
}

const result = {
  run: tag, object: name, asked: total, sent, answered: c.acks, seconds,
  stopped: stopped ?? 'no: every message was answered',
  closed: c.closed,
  before, after,
  watchedMinutes: watched.length,
  firstFailureWhileWatching: watched.find((w) => w.status !== 200) ?? null,
};
console.log(JSON.stringify(result, null, 2));
if (state.dir) writeFileSync(join(state.dir, `limit-${tag}.json`), JSON.stringify(result, null, 2) + '\n');
