// Check 34: a Worker calls its own address (workers.dev), from the Worker and from an Object, with and without the
// compatibility flag "global_fetch_strictly_public".
//   node check.mjs account    puts one worker on the account under a random name (twice, one after the other), asks, removes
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
const hide = (t) => String(t).replace(/https?:\/\/[^\s"]+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>');
const run = (args) => execFileSync(wrangler, args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };
const remove = () => { const state = load(); if (!state) return; try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); console.log('worker: removed'); } catch (e) { console.log(`worker: NOT removed: ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; } };

const mode = process.argv[2];
if (mode === 'delete') { remove(); process.exit(); }
if (mode !== 'account') { console.error('usage: check.mjs account | delete'); process.exit(2); }
if (load()) throw new Error('.check/ already holds a deployment: delete it first');
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { remove(); process.exit(1); });
const out = { at: new Date().toISOString(), rows: [] };
for (const flags of [[], ['global_fetch_strictly_public']]) {
  const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') }; save(state);
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
  writeFileSync(join(dir, 'worker.json'), JSON.stringify({ name: state.name, main: '../src/index.js', compatibility_date: '2026-12-01', compatibility_flags: flags, send_metrics: false, workers_dev: true, preview_urls: false,
    durable_objects: { bindings: [{ name: 'CALLER', class_name: 'Caller' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Caller'] }] }, null, 2));
  try {
    let text; try { text = run(['deploy', '--config', join(dir, 'worker.json'), '--secrets-file', join(dir, 'secrets.json')]); } finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
    const address = text.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0], ask = async (path) => { const r = await fetch(`${address}${path}`, { headers: { Authorization: `Bearer ${state.key}` } }).catch(() => null); try { return await r.json(); } catch { return null; } };
    for (let i = 0; !(await ask('/echo'))?.echo; i++) { if (i > 120) throw new Error('it did not answer'); await sleep(1000); }
    const got = JSON.parse(hide(JSON.stringify(await ask('/self')))); out.rows.push({ flags, got }); console.log(`flags ${JSON.stringify(flags)}: ${JSON.stringify(got)}`);
  } catch (e) { console.log(`FAILED: ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-4).join(' ').slice(0, 300)}`); process.exitCode = 1; } finally { remove(); rmSync(join(dir, 'worker.json'), { force: true }); }
}
writeFileSync(join(dir, 'result.json'), JSON.stringify(out, null, 2) + '\n');
