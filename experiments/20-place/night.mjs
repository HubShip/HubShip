// node night.mjs            thirty devices at their real pace for NIGHT_MINUTES (600), on the account. Then: is every value there, once?
// NIGHT_MINUTES=1 NIGHT_EVERY=1 NIGHT_UPDATES=1 node night.mjs   the same in a hurry, with an update in the middle
// NIGHT_TRUST=ack            the devices let go of a value when it was heard, and do not wait until it is kept
// NIGHT_HOW='--durable-objects-code-update-mode immediate'   updates that tear the hub down as it stands
// On the way lines are cut without a word, and the hub is updated. The worker is deleted at the end.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { put, sleep } from './account.mjs';
const WebSocket = createRequire(import.meta.url)('ws');
const MINUTES = Number(process.env.NIGHT_MINUTES ?? 600), EVERY = Number(process.env.NIGHT_EVERY ?? 60), UPDATES = Number(process.env.NIGHT_UPDATES ?? 3), TRUST = process.env.NIGHT_TRUST ?? 'kept', WIRED = 25, VISITING = 5;
const there = await put(`night-${EVERY}-${TRUST}`), base = `${there.base}/p/night`;
process.on('uncaughtException', (e) => { console.error(there.hide(e.stack)); there.stop(); process.exit(1); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { there.stop(); process.exit(1); });
const T = () => Date.now() / 1000, t0 = T(), say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
const req = async (path, body) => { const r = await fetch(`${base}/${path}`, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`answered ${r.status}`); return r.json(); };
const owner = async (call, a = {}) => { for (let i = 0; ; i++) try { return await req(`o/${there.OWNER}/do`, { call, ...a }); } catch (e) { if (i > 20) throw e; await sleep(1000); } };
const count = { messages: 0, posts: 0, failed: 0, dropped: {}, cut: 0, updates: 0, goneBack: 0 }, slow = [];
let over = false, most = 0;

class Dev {
  constructor(name, key, wired) { Object.assign(this, { name, key, wired, k: 0, queue: [], acked: 0, boot: Math.floor(Math.random() * 1e9), away: 1 }); }
  /** Everything not yet known to be kept, with how long ago it was. The value is its own number. */
  message() { const q = this.queue.filter((x) => x.k > this.acked).slice(0, 200); return q.length ? { boot: this.boot, n: q[0].k, have: this.queue[0].k, rows: { ago: q.map((x) => Math.round((T() - x.t) * 10) / 10), v: q.map((x) => x.k) } } : {}; }
  heard(m) {
    this.away = 1;
    if (this.sentAt && 'ack' in m) { slow.push(performance.now() - this.sentAt); this.sentAt = 0; }
    if (typeof m.ack !== 'number') return;
    if (m.ack < this.acked) count.goneBack++;
    this.acked = m.ack; // the hub's word, also when it goes back
    this.queue = this.queue.filter((x) => x.k > m[TRUST]); most = Math.max(most, this.queue.length);
  }
  async tick() {
    if (!over) this.queue.push({ k: ++this.k, t: T() });
    if (!this.queue.some((x) => x.k > this.acked)) return;
    if (this.wired) { if (this.ws?.readyState === 1) { this.sentAt = performance.now(); this.ws.send(JSON.stringify(this.message())); count.messages++; } return; }
    if (this.k % 5 && !over) return; // a sleeping one: five values at a time
    count.posts++;
    try { this.heard(await req(this.key, this.message())); } catch { count.failed++; }
  }
  open() {
    const ws = this.ws = new WebSocket(`${base.replace('http', 'ws')}/${this.key}`, { handshakeTimeout: 15000 });
    ws.on('message', (m) => this.heard(JSON.parse(m))); ws.on('error', () => {});
    ws.on('close', (c) => { count.dropped[c] = (count.dropped[c] ?? 0) + 1; if (!this.end) setTimeout(() => this.open(), (this.away = Math.min(60, this.away * 2)) * 500 * (1 + Math.random())); });
  }
}
let ok = false;
try {
  const devs = [];
  for (let i = 0; i < WIRED + VISITING; i++) devs.push(new Dev(`d${i}`, (await owner('add', { name: `d${i}`, silence: 5 * EVERY * (i < WIRED ? 1 : 5) })).key, i < WIRED));
  devs.filter((d) => d.wired).forEach((d) => d.open());
  await sleep(3000);
  const timers = [];
  devs.forEach((d, i) => setTimeout(() => { d.tick(); timers.push(setInterval(() => d.tick(), EVERY * 1000)); }, (i / devs.length) * EVERY * 1000));
  say(`${devs.length} devices, a value each every ${EVERY} s, for ${MINUTES} minutes`);
  const end = t0 + MINUTES * 60, updates = Array.from({ length: UPDATES }, (_, i) => t0 + ((i + 1) / (UPDATES + 1)) * MINUTES * 60), cuts = Array.from({ length: 12 }, () => t0 + Math.random() * MINUTES * 60).sort((a, b) => a - b);
  let hour = t0 + 3600;
  while (T() < end) {
    await sleep(500);
    if (T() > updates[0]) { updates.shift(); const done = await there.again(); count.updates++; say(done ? `updated, ${Math.round(T() - t0)} s in` : 'the update failed'); }
    if (T() > cuts[0]) { cuts.shift(); devs[Math.floor(Math.random() * WIRED)].ws?.terminate(); count.cut++; }
    if (T() > hour) { hour += 3600; const w = await owner('woke'); say(`came into memory ${w.times} times, ${w.bytes} bytes, messages ${count.messages}, dropped ${JSON.stringify(count.dropped)}`); }
  }
  over = true;
  for (let i = 0; i < 60 && devs.some((d) => d.queue.some((x) => x.k > d.acked)); i++) { await sleep(1000); if (i % 5 === 4) for (const d of devs) await d.tick(); }
  timers.forEach(clearInterval); await sleep(1000);
  const all = await owner('all', { stores: devs.map((d) => `${d.name}.v`), from: t0 - 60, to: T() + 60 });
  let sent = 0, lost = 0, twice = 0; const where = [];
  devs.forEach((d, i) => { const got = new Map(); all[i].forEach((v) => got.set(v, (got.get(v) ?? 0) + 1)); for (let k = 1; k <= d.k; k++) { sent++; if (!got.has(k)) { lost++; where.push(`${d.name}:${k}`); } else if (got.get(k) > 1) twice++; } });
  const w = await owner('woke');
  slow.sort((a, b) => a - b);
  const out = { minutes: Math.round((T() - t0) / 60), values: sent, lost, twice, trust: TRUST, mostHeld: most, ...count, wokeUp: w.times, rounds: w.rounds.map((r) => ({ ...r, at: Math.round(r.at - t0) })), bytes: w.bytes, answerMs: { middle: Math.round(slow[slow.length >> 1]), worst1: Math.round(slow[Math.floor(slow.length * 0.99)]), worst: Math.round(slow.at(-1)) }, told: w.told };
  say(JSON.stringify(out, null, 1)); if (where.length) say('missing:', where.slice(0, 60).join(' '), where.length > 60 ? '…' : '');
  writeFileSync(new URL(`result-night-${EVERY}-${TRUST}.json`, import.meta.url), JSON.stringify(out, null, 1));
  devs.forEach((d) => { d.end = true; d.ws?.close(); });
  ok = !lost && !twice;
} catch (e) { console.error('stopped:', there.hide(e.stack)); } finally { there.stop(); }
process.exit(ok ? 0 : 1);
