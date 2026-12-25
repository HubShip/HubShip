// Plays a phone against the entrance: OwnTracks in HTTP mode, and an automation that POSTs JSON.
// On this machine: npm run check:07                                              (a few seconds; no account, no phone)
// On the account:  npm run check:07 -- https://<name>.<subdomain>.workers.dev   (after npm run deploy:07)
// With a real phone the worker must be on the account: see the README.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = process.argv.slice(2).find((a) => /^https?:\/\//.test(a));
// On this machine a throwaway key is used, so the key of the deployed worker never appears in a command line.
const key = target ? (await import('./setup.mjs')).load().key : randomBytes(16).toString('hex');
const PORT = 8797;
const base = target ? target.replace(/\/+$/, '') : `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const basic = (user, password) => ({ Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}` });
const bearer = { Authorization: `Bearer ${key}` };
const now = Math.floor(Date.now() / 1000);

async function send(path, headers, body) {
  const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, body: text.length > 200 ? `${text.length} bytes` : text };
}
const owntracks = (body) => send('/in/owntracks', { ...basic('phone', key), 'X-Limit-U': 'owner', 'X-Limit-D': 'phone' }, body);

// The messages are written as the OwnTracks booklet shows them.
const enter = { _type: 'transition', event: 'enter', desc: 'home', rid: 'a1b2c3', tid: 'ph', tst: now, wtst: now - 86400, lat: 35.0, lon: 139.0, acc: 12, t: 'c' };

const persist = target ? null : mkdtempSync(join(tmpdir(), 'check-07-'));
const server = target ? null : spawn(join(here, '..', 'node_modules', '.bin', 'wrangler'), ['dev', '--port', String(PORT), '--inspector-port', '9297', '--persist-to', persist, '--var', `CHECK_KEY:${key}`],
  { cwd: here, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore', detached: true });
try {
  // A newly deployed worker is not everywhere at once: for a minute or two Cloudflare itself may answer in its
  // place. Wait until the door answers as the worker does, many times in a row. On this machine once is enough.
  const settling = {};
  for (let good = 0, started = Date.now(); good < (target ? 15 : 1);) {
    let seen;
    try { const r = await fetch(`${base}/events`); seen = `${r.status} ${(await r.text()).slice(0, 30).trim()}`; } catch (e) { seen = `failed: ${e.cause?.code ?? e.message}`; }
    if (seen === '404 not found') good++; else { good = 0; if (target) settling[seen] = (settling[seen] ?? 0) + 1; }
    if (Date.now() - started > (target ? 10 * 60_000 : 120_000)) throw new Error('the worker does not settle: ' + JSON.stringify(settling));
    await sleep(target ? 1000 : 500);
  }
  const result = target ? { whileSettling: settling } : {};
  result.door = {
    withoutKey: (await send('/in/owntracks', {}, enter)).status,
    wrongPassword: (await send('/in/owntracks', basic('phone', 'wrong'), enter)).status,
    keyAsUserName: (await send('/in/owntracks', basic(key, ''), enter)).status,
  };
  result.owntracks = {
    position: await owntracks({ _type: 'location', lat: 35.0, lon: 139.0, tst: now, acc: 10, batt: 80, tid: 'ph', t: 'u', inregions: ['home'] }),
    arrives: await owntracks(enter),
    sameMessageAgain: await owntracks(enter),
    leftTwoHoursAgo: await owntracks({ ...enter, event: 'leave', tst: now - 7200 }),
    encrypted: await owntracks({ _type: 'encrypted', data: 'bm90IHJlYWRhYmxlIGhlcmU=' }),
    listOfPlaces: await owntracks({ _type: 'waypoints', waypoints: [{ _type: 'waypoint', desc: 'home', lat: 35.0, lon: 139.0, rad: 100, tst: now }] }),
    emptyBody: await owntracks(''),
    notJson: await owntracks('{"_type":'),
    tooBig: (await owntracks({ _type: 'location', pad: 'x'.repeat(20_000) })).status,
  };
  result.automation = {
    arrives: await send('/in/automation', bearer, { event: 'arrived', place: 'office' }),
    doubleTap: await send('/in/automation', bearer, { event: 'arrived', place: 'office' }),
    unknownEvent: await send('/in/automation', bearer, { event: 'exploded', place: 'office' }),
  };
  const kept = await (await fetch(base + '/events', { headers: bearer })).json();
  result.kept = {
    events: kept.events.map((e) => `${e.type} ${e.place} (${e.source}${e.late ? ', late: not acted on' : ''})`),
    notes: kept.notes,
    coordinatesKept: /35(\.0)?\b.*139|"lat"|"lon"/.test(JSON.stringify(kept)),
  };
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (server) { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone already */ } }
  if (persist) rmSync(persist, { recursive: true, force: true });
}
