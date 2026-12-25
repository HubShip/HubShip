// Check 08, third part: the Workers limit of 100,000 requests a day. What counts, and what a device sees after it.
//
//   node 08-free-limits/requests.mjs          (the address is read from .check/address)
//
//   1. 70,000 requests WITHOUT the key. The worker runs and answers 404 itself, so they should count:
//      this is what anyone who knows the address can do to the account.
//   2. wait 10 minutes, asking every minute
//   3. requests with the key, 5,000 at a time with a pause after each, until Cloudflare answers instead of the worker
//   4. then every minute for 30 minutes, then every 5 minutes for 90: what a device would see, on this worker
//      and on the other workers of the account
//
// This uses up the account's Workers requests for the day: every worker of the account stops until 00:00 UTC.
// Run it only on an account kept for checks. Everything goes to .check/requests.jsonl.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './setup.mjs';

const WebSocket = createRequire(import.meta.url)('ws');
const here = dirname(fileURLToPath(import.meta.url));
const FAST = process.env.REQ_FAST === '1'; // a try on this machine: small numbers, seconds for minutes
const state = process.env.CHECK_KEY ? { dir: null, key: process.env.CHECK_KEY, name: 'local' } : load();
const base = (process.env.CHECK_ADDRESS ?? readFileSync(join(state.dir, 'address'), 'utf8')).trim().replace(/\/+$/, '');
const host = base.replace(/^https?:\/\//, '');
const MINUTE = FAST ? 1000 : 60_000;
const N = FAST ? { junk: 300, batch: 100, most: 500, wait: 2, watch1: 3, watch5: 1 } : { junk: 70_000, batch: 5000, most: 110_000, wait: 10, watch1: 30, watch5: 18 };
const CONCURRENCY = 8; // a few hundred requests a second: enough to get there, not a flood
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = () => new Date().toTimeString().slice(0, 8);
const hide = (text) => String(text).replaceAll(host, '<address>').replace(/[a-z0-9-]+\.workers\.dev/g, '<address>').replace(/\b[0-9a-f]{32}\b/g, '<id>');
const note = (step, entry) => {
  if (state.dir) appendFileSync(join(state.dir, 'requests.jsonl'), JSON.stringify({ at: new Date().toISOString(), step, ...entry }) + '\n');
  console.error(`${clock()} [${step}] ${hide(JSON.stringify(entry)).slice(0, 600)}`);
};

/** The other check workers of the same account: same subdomain, another name. path is something each answers with 200. */
const others = state.dir ? [['02-on-account', '/devices'], ['09-device-conditions', '/seen'], ['10-live-update', '/version']].flatMap(([dir, path]) => {
  const file = join(here, '..', dir, '.check', 'state.json');
  if (!existsSync(file)) return [];
  const theirs = JSON.parse(readFileSync(file, 'utf8'));
  return [{ label: dir.slice(0, 2), url: base.replace(state.name, theirs.name) + path, key: theirs.key }];
}) : [];

/** One request, described the way a small device would meet it: status, how many bytes, what kind of body. */
async function look(url, key, init = {}) {
  try {
    const r = await fetch(url, { ...init, redirect: 'manual', headers: key ? { Authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(15_000) });
    const body = await r.text();
    const headerBytes = [...r.headers].reduce((n, [k, v]) => n + k.length + v.length + 4, 0);
    return {
      status: r.status,
      type: r.headers.get('content-type'),
      bodyBytes: Buffer.byteLength(body),
      headerBytes,
      retryAfter: r.headers.get('retry-after'),
      code: (/error code: (\d+)/i.exec(body) ?? /Error[^0-9]{0,40}(1\d{3})/.exec(body))?.[1] ?? null,
      body: hide(body.replace(/\s+/g, ' ').slice(0, 160)),
    };
  } catch (e) { return { failed: e.cause?.code ?? e.name ?? e.message }; }
}
const short = (r) => (r.failed ? `failed ${r.failed}` : r.status === 200 ? 'ok' : `${r.status}${r.code ? ` (${r.code})` : ''}`);
/** Did the worker itself answer? With the key it says 200; without, its own "not found". */
const fromWorker = (r, keyed) => (keyed ? r.status === 200 : r.status === 404 && r.body === 'not found');

function upgrade() {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/req-${Date.now().toString(36)}?mode=echo`, { headers: { Authorization: `Bearer ${state.key}` } });
    const timer = setTimeout(() => { ws.terminate(); resolve('timeout'); }, 15_000);
    const done = (v) => { clearTimeout(timer); resolve(v); };
    ws.on('open', () => { ws.close(1000); done('connected'); });
    ws.on('unexpected-response', (req, res) => { let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => done(`${res.statusCode} ${hide(b.replace(/\s+/g, ' ').slice(0, 80))}`)); });
    ws.on('error', (e) => done(`error ${e.code ?? hide(e.message)}`));
  });
}

let last = '';
/** What works right now. full: every detail of the answers, for the first time something changes. */
async function probe(step, extra = {}) {
  const [keyed, bare, plainHttp, ws, ...rest] = await Promise.all([
    look(`${base}/nothing`, state.key),
    look(`${base}/nothing`, null),
    base.startsWith('https:') ? look(`${base.replace(/^https:/, 'http:')}/nothing`, state.key) : null,
    upgrade(),
    ...others.map((o) => look(o.url, o.key)),
  ]);
  const line = { withKey: short(keyed), withoutKey: short(bare), ...(plainHttp ? { plainHttp: short(plainHttp) } : {}), newWebSocket: ws.slice(0, 60), ...Object.fromEntries(others.map((o, i) => [`worker${o.label}`, short(rest[i])])) };
  const changed = JSON.stringify(line) !== last;
  last = JSON.stringify(line);
  note(step, { ...extra, ...line, ...(changed ? { detail: { withKey: keyed, withoutKey: bare } } : {}) });
  return { blocked: !fromWorker(keyed, true), line };
}

/** n requests, a few at a time. Stops early once Cloudflare, not the worker, has answered 20 times. */
async function flood(n, keyed) {
  const started = Date.now();
  const byStatus = {};
  const samples = [];
  let sent = 0, strange = 0, firstStrangeAt = null;
  const one = async () => {
    while (sent < n && strange < 20) {
      const mine = ++sent;
      const r = await look(`${base}/nothing`, keyed ? state.key : null);
      const k = r.failed ? `failed ${r.failed}` : String(r.status);
      byStatus[k] = (byStatus[k] ?? 0) + 1;
      if (!fromWorker(r, keyed)) {
        strange++;
        firstStrangeAt ??= mine;
        if (samples.length < 3) samples.push(r);
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, one));
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  return { sent, byStatus, seconds, perSecond: Math.round(sent / Math.max(seconds, 0.1)), firstStrangeAt, samples };
}

process.on('uncaughtException', (e) => note('uncaught', { error: hide(e?.message ?? e) }));
process.on('unhandledRejection', (e) => note('unhandled', { error: hide(e?.message ?? e) }));

let total = 0;
if ((await probe('0 before')).blocked) { note('0 before', { stop: 'the worker does not answer even before starting' }); process.exit(1); }

const junk = await flood(N.junk, false);
total += junk.sent;
note('1 without key', { ...junk, total });
let blocked = (await probe('1 after', { total })).blocked;

for (let m = 1; m <= N.wait && !blocked; m++) {
  await sleep(MINUTE);
  blocked = (await probe('2 wait', { minute: m, total })).blocked;
}

while (!blocked && total < N.most) {
  const part = await flood(N.batch, true);
  total += part.sent;
  note('3 with key', { ...part, total });
  blocked = (await probe('3 after', { total })).blocked;
  for (let m = 1; m <= 2 && !blocked; m++) {
    await sleep(MINUTE);
    blocked = (await probe('3 pause', { minute: m, total })).blocked;
  }
}
note(blocked ? 'stopped' : 'never stopped', { total });

for (let m = 1; m <= N.watch1; m++) { await sleep(MINUTE); await probe('4 watch', { minute: m }); }
for (let i = 1; i <= N.watch5; i++) { await sleep(5 * MINUTE); await probe('4 watch', { minute: N.watch1 + 5 * i }); }
note('done', { total });
