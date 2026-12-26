// Check 32: where an Object comes to live, with a hint, and within a jurisdiction.
//   node check.mjs local      on this machine (wrangler dev): what is accepted, not where
//   node check.mjs account    puts one worker on the account under a random name, asks it, and takes it away
//   node check.mjs delete     takes it away, if a run was cut short
// The name, the key and the address stay in .check/ (never in git) and are not printed.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), stateFile = join(dir, 'state.json');
const wrangler = join(here, '..', '..', 'node_modules', '.bin', 'wrangler');
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hide = (t) => String(t).replace(/https?:\/\/\S+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>');
const run = (args) => execFileSync(wrangler, args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };
const config = (name) => ({ name, main: '../src/index.js', compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false,
  durable_objects: { bindings: [{ name: 'SPOT', class_name: 'Spot' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Spot'] }] });

const mode = process.argv[2];
if (mode === 'delete') {
  const state = load(); if (!state) throw new Error('nothing is deployed from here');
  try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); console.log('worker: removed'); } catch (e) { console.log(`worker: FAILED ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; }
  process.exit();
}
if (mode !== 'account' && mode !== 'local') { console.error('usage: check.mjs local | account | delete'); process.exit(2); }
mkdirSync(dir, { recursive: true, mode: 0o700 });
let state, stop = () => {};
if (mode === 'local') {
  const port = Number(process.env.CHECK_PORT ?? 8932), key = randomBytes(16).toString('hex'), store = mkdtempSync(join(tmpdir(), 'check-32-'));
  writeFileSync(join(dir, 'local.json'), JSON.stringify(config('check-32-local'), null, 2));
  const child = spawn(wrangler, ['dev', '--config', join(dir, 'local.json'), '--port', String(port), '--inspector-port', String(port + 1000), '--persist-to', store, '--var', `CHECK_KEY:${key}`], { cwd: dir, env, stdio: 'ignore', detached: true });
  stop = () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } rmSync(store, { recursive: true, force: true }); rmSync(join(dir, 'local.json'), { force: true }); };
  state = { address: `http://127.0.0.1:${port}`, key };
} else {
  if (load()) throw new Error('.check/ already holds a deployment: delete it first');
  state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') }; save(state);
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 }); writeFileSync(join(dir, 'worker.json'), JSON.stringify(config(state.name), null, 2));
  let text;
  try { text = run(['deploy', '--config', join(dir, 'worker.json'), '--secrets-file', join(dir, 'secrets.json')]); } catch (e) { console.error(hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-8).join('\n')); rmSync(stateFile); process.exit(1); } finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
  state.address = text.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0]; save(state);
  stop = () => { try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); rmSync(join(dir, 'worker.json'), { force: true }); console.log('worker: removed'); } catch (e) { console.log(`worker: NOT removed: ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; } };
}
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { stop(); process.exit(1); });
const ask = async (q) => { const r = await fetch(`${state.address}/where?${new URLSearchParams(q)}`, { headers: { Authorization: `Bearer ${state.key}` } }).catch((e) => ({ status: 0, text: async () => e.message })); const t = await r.text(); try { return JSON.parse(t); } catch { return { status: r.status, text: t.slice(0, 80) }; } };
const out = { where: mode, at: new Date().toISOString(), rows: [] }, tag = randomBytes(3).toString('hex');
try {
  for (let i = 0; ; i++) { const r = await ask({ name: `warm-${tag}` }); if (r.asked) break; if (i > 120) throw new Error('it did not answer'); await sleep(1000); }
  const row = async (what, q) => { const first = await ask(q), again = await ask({ name: q.name, ...(q.in ? { in: q.in } : {}) }); const r = { what, first, again }; out.rows.push(r); console.log(`${what.padEnd(46)} entered ${first.entered ?? '-'}  lives ${first.colo ?? '-'} (${first.loc ?? '-'})  asked again, without the hint: ${again.colo ?? again.threw ?? '-'} (${again.asked ?? '-'})${first.threw ? `  THREW ${first.threw}` : ''}`); };
  await row('no hint', { name: `plain-${tag}` });
  for (const hint of ['wnam', 'enam', 'sam', 'weur', 'eeur', 'apac', 'oc', 'afr', 'me']) await row(`hint ${hint}`, { name: `${hint}-${tag}`, hint });
  await row('a hint that is no region', { name: `odd-${tag}`, hint: 'moon' });
  for (const j of ['eu', 'fedramp']) await row(`jurisdiction ${j}`, { name: `j-${j}-${tag}`, in: j });
  await row('jurisdiction eu, with a hint to somewhere else', { name: `j-eu-apac-${tag}`, in: 'eu', hint: 'apac' });
  await row('a jurisdiction that is none', { name: `j-odd-${tag}`, in: 'moon' });
  const same = await ask({ name: `j-eu-${tag}` }); out.sameNameOutside = same; console.log(`the name of the EU one, asked for without the jurisdiction: another Object (asked ${same.asked}, lives ${same.colo})`);
} finally { stop(); }
writeFileSync(join(dir, `result-${mode}.json`), JSON.stringify(out, null, 2) + '\n');
