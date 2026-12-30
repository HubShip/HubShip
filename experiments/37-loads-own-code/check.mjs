// Check 37: can a Worker on the free plan load, at run time, code that it keeps in its own Object (Dynamic Workers)?
//   node check.mjs account    puts one worker on the account under a random name, asks, removes
//   node check.mjs reach      second part: from a Worker with no address of its own use but a timer, is Cloudflare's API reachable?
//   node check.mjs delete     takes it away, if a run was cut short
// The name, the key and the address stay in .check/ (never in git) and are not printed.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), stateFile = join(dir, 'state.json');
const wrangler = join(here, '..', '..', 'node_modules', '.bin', 'wrangler');
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hide = (t) => String(t).replace(/https?:\/\/[^\s"]+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>').replace(/check-[0-9a-f]{12}/g, '<name>').replace(/\u001b\[[0-9;]*m/g, '');
const run = (args) => execFileSync(wrangler, args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };
const remove = () => { const state = load(); if (!state) return; try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); console.log('worker: removed'); } catch (e) { if (/does not exist|not found|10007|10090/i.test(String(e.stderr || e.message))) { rmSync(stateFile); console.log('worker: was never made'); return; } console.log(`worker: NOT removed: ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; } };

const mode = process.argv[2];
if (mode === 'delete') { remove(); process.exit(); }
if (mode !== 'account' && mode !== 'reach') { console.error('usage: check.mjs account | reach | delete'); process.exit(2); }
if (load()) throw new Error('.check/ already holds a deployment: delete it first');
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { remove(); process.exit(1); });
const out = { at: new Date().toISOString(), rows: [] }, note = (what, got) => { out.rows.push({ what, got }); console.log(`${what}: ${JSON.stringify(got)}`); };
const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') }; save(state);
writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
if (mode === 'reach') writeFileSync(join(dir, 'worker.json'), JSON.stringify({ name: state.name, main: '../src/reach.js', compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, triggers: { crons: ['17 3 * * *'] } }, null, 2));
else writeFileSync(join(dir, 'worker.json'), JSON.stringify({ name: state.name, main: '../src/index.js', compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false,
  worker_loaders: [{ binding: 'LOADER' }], durable_objects: { bindings: [{ name: 'KEEPER', class_name: 'Keeper' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Keeper'] }] }, null, 2));
try {
  let text;
  const what = mode === 'reach' ? 'deploy a worker with a timer' : 'deploy with a loader binding';
  try { text = run(['deploy', '--config', join(dir, 'worker.json'), '--secrets-file', join(dir, 'secrets.json')]); note(what, 'accepted'); }
  catch (e) { note(what, `refused: ${hide(e.stderr || e.stdout || e.message).split('\n').filter((l) => /error|code|plan|paid/i.test(l)).slice(0, 4).join(' | ').slice(0, 400)}`); throw new Error('stopped at deploy'); }
  finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
  const address = text.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
  const ask = async (path) => { const t0 = Date.now(), r = await fetch(`${address}${path}`, { headers: { Authorization: `Bearer ${state.key}` } }).catch(() => null); let body = null; try { body = await r.json(); } catch {} return { status: r?.status, ms: Date.now() - t0, ...body }; };
  for (let i = 0; !(await ask('/echo')).echo; i++) { if (i > 120) throw new Error('it did not answer'); await sleep(1000); }
  if (mode === 'reach') { note('calls to the API from inside the worker', await ask('/api')); throw Object.assign(new Error('done'), { done: true }); }
  note('the worker itself', await ask('/echo'));
  note('load code (plain worker), version 1', await ask('/plain'));
  note('load code as an Object with its own rows, 1st', await ask('/app'));
  note('same, 2nd', await ask('/app'));
  note('switch the stored version to 2', await ask('/set?v=2'));
  note('plain worker after the switch', await ask('/plain'));
  note('Object after the switch (rows kept?)', await ask('/app'));
  note('same, again', await ask('/app'));
} catch (e) { if (!e.done) console.log(`STOPPED: ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-4).join(' ').slice(0, 300)}`); if (!e.done) process.exitCode = 1; } finally { remove(); rmSync(join(dir, 'worker.json'), { force: true }); }
writeFileSync(join(dir, mode === 'reach' ? 'result-reach.json' : 'result.json'), JSON.stringify(out, null, 2) + '\n');
