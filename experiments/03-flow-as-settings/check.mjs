// Runs the same flow, written as settings, in two ways, and prints what each did and what it cost.
// On this machine: npm run check:03                                              (about one minute; no account needed)
// On the account:  npm run check:03 -- https://<name>.<subdomain>.workers.dev   (after npm run deploy:03)
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv.slice(2).find((a) => /^https?:\/\//.test(a));
// On this machine a throwaway key is used, so the key of the deployed worker never appears in a command line.
const state = target ? (await import('./setup.mjs')).load() : { dir: null, key: randomBytes(16).toString('hex') };
const PORT = 8794;
const base = target ? target.replace(/\/+$/, '') : `http://127.0.0.1:${PORT}`;
const auth = { Authorization: `Bearer ${state.key}` };
const tag = Date.now().toString(36).slice(-4); // fresh things for every run: on the account they stay
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// "When it is opened: wait 3 seconds, and stop if it is closed in that time. If it is still open, tell the owner.
//  Wait 3 seconds for an answer, and stop without one. Then close it, or ask the owner to, by the thing's mode."
const flow = {
  id: 'left-open',
  when: 'opened',
  steps: [
    { wait: { for: 'closed', limit: '3s', onEvent: 'stop', onLimit: 'continue' } },
    { check: { state: 'open', is: true } },
    { send: { to: 'owner', body: 'left open' } },
    { wait: { for: 'answer', limit: '3s', onEvent: 'continue', onLimit: 'stop' } },
    { branch: { state: 'mode', is: 'auto', then: [{ send: { to: 'device', body: { close: true } } }], else: [{ send: { to: 'owner', body: 'please close it' } }] } },
  ],
};

// On the account, now and then Cloudflare itself answers in the worker's place (most often just after a deploy).
// Such an answer is not JSON and the worker never saw the request, so it is asked again.
const strays = [];
async function call(path, init) {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`${base}${path}`, { ...init, headers: auth });
    const text = await r.text();
    try { return JSON.parse(text); } catch (e) {
      strays.push(`${r.status} ${text.slice(0, 30).trim()}`);
      if (attempt >= 3) throw new Error(`no answer from the worker for ${path}: ${r.status} ${text.slice(0, 80)}`);
      await sleep(1000);
    }
  }
}
const post = (thing, path, body) => call(`/t/${thing}/${path}`, { method: 'POST', body: JSON.stringify(body) });
const report = (thing) => call(`/t/${thing}/report`);
const over = (run) => (run.by === 'object'
  ? ['complete', 'stopped', 'failed'].includes(run.status)
  : ['complete', 'errored', 'terminated'].includes(run.engine));

// Each scenario: what happens to the thing, and what must come out. "expect: null" means: just look.
const scenarios = {
  // Nobody closes it; the owner answers.
  full: {
    play: async (t) => { await t.event('opened'); await sleep(4500); await t.event('answer'); },
    expect: { sentTo: ['owner', 'device'], end: 'complete' },
  },
  // It is closed while the flow waits: the flow must stop and send nothing.
  closedInTime: {
    play: async (t) => { await t.event('opened'); await sleep(1000); t.stopAsked = Date.now(); await t.event('closed'); },
    expect: { sentTo: [], end: 'stopped' },
  },
  // The same event arrives twice: one run.
  sameEventTwice: {
    play: async (t) => { await t.event('opened'); t.second = await t.event('opened'); await sleep(1000); await t.event('closed'); },
    expect: { sentTo: [], end: 'stopped', runs: 1 },
  },
  // Sending fails twice, then works. Nobody answers, so the flow stops after telling the owner once.
  sendFailsTwice: {
    play: async (t) => { await post(t.thing, 'fail', { n: 2 }); await t.event('opened'); },
    expect: { sentTo: ['owner'], end: 'stopped', tries: 3 },
  },
  // The answer arrives before the flow has started to wait for it. Kept for later, or lost?
  answerTooEarly: {
    play: async (t) => { await t.event('opened'); await sleep(1000); await t.event('answer'); },
    expect: null,
  },
  // The owner stops the run by hand while it waits.
  stoppedByOwner: {
    play: async (t) => { const { started } = await t.event('opened'); await sleep(1000); t.stopAsked = Date.now(); await post(t.thing, `cancel?by=${t.by}`, { run: started }); },
    expect: { sentTo: [], end: 'stopped' },
  },
};

async function one(by, key) {
  const { play, expect } = scenarios[key];
  const thing = `${key.toLowerCase()}-${by}-${tag}`;
  await post(thing, 'flow', flow);
  await post(thing, 'state', { open: true, mode: 'auto' });
  const t = { thing, by, event: (type) => post(thing, `event?by=${by}`, { id: `${type}-1`, type }) };
  const started = Date.now();
  await play(t);
  let r;
  for (;;) {
    r = await report(thing);
    if (r.runs.length && r.runs.every(over)) break;
    if (Date.now() - started > (target ? 90_000 : 40_000)) break;
    await sleep(200);
  }
  const ended = Date.now();
  const run = r.runs[0];
  // Both ways are read the same way: 'terminated' is how the Workflows engine says "stopped by hand".
  const end = by === 'object' ? run.status : (run.engine === 'terminated' ? 'stopped' : run.status);
  const sentTo = r.outbox.map((o) => o.target);
  const ok = expect === null ? null
    : JSON.stringify(sentTo) === JSON.stringify(expect.sentTo) && end === expect.end
      && (expect.runs === undefined || r.runs.length === expect.runs)
      && (expect.tries === undefined || r.outbox[0]?.tries === expect.tries);
  return {
    scenario: key, by, asExpected: ok, end, engine: run.engine, sentTo,
    tries: r.outbox.map((o) => o.tries),
    runs: r.runs.length,
    secondEvent: t.second,
    seconds: Math.round((ended - started) / 100) / 10,
    stoppedAfterMs: t.stopAsked ? ended - t.stopAsked : undefined,
    // Counted in the worker's own memory, which only works on this machine. On the account, read the dashboard.
    rows: target ? undefined : r.rows,
    workflowSteps: target ? undefined : run.steps,
    trace: r.trace.map((x) => `${x.step} — ${x.what}`),
  };
}

let persist, server, log = '';
if (!target) {
  persist = mkdtempSync(join(tmpdir(), 'check-03-'));
  server = spawn(
    join(here, '..', 'node_modules', '.bin', 'wrangler'),
    ['dev', '--port', String(PORT), '--inspector-port', '9294', '--persist-to', persist, '--var', `CHECK_KEY:${state.key}`],
    { cwd: here, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  server.stdout.on('data', (d) => { log += d; });
  server.stderr.on('data', (d) => { log += d; });
}
try {
  // A newly deployed worker is not everywhere at once: for a minute or two Cloudflare itself may answer in its
  // place (no connection, 404 "error code: 1042", or a 500). Wait until the door answers as the worker does,
  // many times in a row. On this machine once is enough.
  const settling = {};
  for (let good = 0, started = Date.now(); good < (target ? 15 : 1);) {
    let seen;
    try { const r = await fetch(`${base}/t/door-${tag}/report`); seen = `${r.status} ${(await r.text()).slice(0, 30).trim()}`; } catch (e) { seen = `failed: ${e.cause?.code ?? e.message}`; }
    if (seen === '404 not found') good++; else { good = 0; if (target) settling[seen] = (settling[seen] ?? 0) + 1; }
    if (Date.now() - started > (target ? 10 * 60_000 : 120_000)) throw new Error('the worker does not settle: ' + JSON.stringify(settling));
    await sleep(target ? 1000 : 500);
  }
  const wrongKey = (await fetch(`${base}/t/door-${tag}/report`, { headers: { Authorization: 'Bearer wrong' } })).status;
  if (wrongKey !== 404) throw new Error(`the door is not right, stopping: a wrong key got ${wrongKey}`);
  const results = await Promise.all(['object', 'workflows'].flatMap((by) => Object.keys(scenarios).map((key) => one(by, key))));
  const out = target ? { run: tag, whileSettling: settling, strays, results } : results;
  console.log(JSON.stringify(out, null, 2));
  if (state.dir) writeFileSync(join(state.dir, `run-${tag}.json`), JSON.stringify(out, null, 2) + '\n');
} catch (e) {
  console.error(e);
  console.error(log.slice(-3000));
  process.exitCode = 1;
} finally {
  if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone already */ } }
  if (persist) rmSync(persist, { recursive: true, force: true });
}
