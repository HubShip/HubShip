// Check 30: how rows are counted by the shape of a table, and going back to a moment before.
//   node check.mjs local      on this machine (wrangler dev)
//   node check.mjs deploy     puts one worker on the account, under a random name
//   node check.mjs account    asks it
//   node check.mjs delete     takes it away again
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
  durable_objects: { bindings: [{ name: 'BOX', class_name: 'Box' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Box'] }] });
const mode = process.argv[2];

if (mode === 'deploy') {
  if (load()) throw new Error('.check/ already holds a deployment: delete it first');
  const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') };
  save(state);
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
  writeFileSync(join(dir, 'worker.json'), JSON.stringify(config(state.name), null, 2));
  let out;
  try { out = run(['deploy', '--config', join(dir, 'worker.json'), '--secrets-file', join(dir, 'secrets.json')]); } catch (e) { console.error(hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-8).join('\n')); process.exit(1); } finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
  state.address = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
  if (!state.address) throw new Error('deployed, but there is no address');
  save(state);
  console.log('deployed: one worker');
  process.exit(0);
}
if (mode === 'delete') {
  const state = load();
  if (!state) throw new Error('nothing is deployed from here');
  try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); console.log('worker: removed'); } catch (e) { console.log(`worker: FAILED ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; }
  process.exit();
}
if (mode !== 'account' && mode !== 'local') { console.error('usage: check.mjs local | deploy | account | delete'); process.exit(2); }

let state = load(), stop = () => {};
if (mode === 'local') {
  const port = Number(process.env.CHECK_PORT ?? 8930), key = randomBytes(16).toString('hex'), store = mkdtempSync(join(tmpdir(), 'check-30-'));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, 'local.json'), JSON.stringify(config('check-30-local'), null, 2));
  const child = spawn(wrangler, ['dev', '--config', join(dir, 'local.json'), '--port', String(port), '--inspector-port', String(port + 1000), '--persist-to', store, '--var', `CHECK_KEY:${key}`], { cwd: dir, env, stdio: 'ignore', detached: true });
  stop = () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } rmSync(store, { recursive: true, force: true }); rmSync(join(dir, 'local.json'), { force: true }); };
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { stop(); process.exit(1); });
  state = { address: `http://127.0.0.1:${port}`, key };
}
if (!state) throw new Error('deploy first');
const ask = async (path) => { const r = await fetch(state.address + path, { headers: { Authorization: `Bearer ${state.key}` } }), text = await r.text(); try { return { status: r.status, ...JSON.parse(text) }; } catch { return { status: r.status, text: text.slice(0, 80) }; } };
const out = { where: mode, at: new Date().toISOString() };
try {
  for (let i = 0; ; i++) { const r = await fetch(`${state.address}/list`, { headers: { Authorization: `Bearer ${state.key}` } }).catch(() => null); if (r?.status === 200) break; if (i > 240) throw new Error('it did not answer'); await sleep(1000); }
  const box = `b${randomBytes(4).toString('hex')}`, at = (p) => `${p}${p.includes('?') ? '&' : '?'}box=${box}`;

  // 1. Rows, by the shape of the table.
  const { shapes, bytes } = await ask(at('/shapes'));
  out.shapes = shapes; out.bytesAfter = bytes;

  // 2. Back to a moment before.
  const list = async () => { const r = await fetch(state.address + at('/list'), { headers: { Authorization: `Bearer ${state.key}` } }); return r.status === 200 ? r.json() : { status: r.status }; };
  const note = async (v) => { const r = await fetch(state.address + at(`/note?v=${v}`), { headers: { Authorization: `Bearer ${state.key}` } }); return r.status === 200 ? r.json() : { status: r.status, text: (await r.text()).slice(0, 120) }; };
  const steps = [];
  const back = async (to) => { const went = await ask(at(`/back?to=${encodeURIComponent(to)}`)); const ended = await ask(at('/end')); return { ...went, ended: ended.threw ?? ended.status }; };
  steps.push(['wrote "one"', await note('one')]);
  const before = await ask(at('/mark'));
  steps.push(['asked for the moment', { status: before.status, got: typeof before.mark === 'string', threw: before.threw }]);
  await sleep(1500);
  steps.push(['wrote "two"', await note('two')]);
  if (typeof before.mark === 'string') {
    const went = await back(before.mark);
    steps.push(['went back to the moment', { status: went.status, undo: typeof went.undo === 'string', threw: went.threw, ended: went.ended }]);
    await sleep(3000);
    let after = null; for (let i = 0; i < 20; i++) { after = await list(); if (Array.isArray(after)) break; await sleep(1500); }
    steps.push(['the notes after going back', after]);
    steps.push(['wrote "three"', await note('three')]);
    // A moment named by its time: a while ago, by the clock.
    await sleep(4000);
    const byTime = await ask(at('/mark?ago=3'));
    steps.push(['asked for the moment three seconds ago', { status: byTime.status, got: typeof byTime.mark === 'string', threw: byTime.threw }]);
    steps.push(['wrote "four"', await note('four')]);
    if (typeof byTime.mark === 'string') {
      const went2 = await back(byTime.mark);
      steps.push(['went back to that moment', { status: went2.status, undo: typeof went2.undo === 'string', threw: went2.threw, ended: went2.ended }]);
      await sleep(3000);
      let after2 = null; for (let i = 0; i < 20; i++) { after2 = await list(); if (Array.isArray(after2)) break; await sleep(1500); }
      steps.push(['the notes after going back', after2]);
      // And back again: undoing the going back.
      if (typeof went2.undo === 'string') {
        const again = await back(went2.undo);
        await sleep(3000);
        let after3 = null; for (let i = 0; i < 20; i++) { after3 = await list(); if (Array.isArray(after3)) break; await sleep(1500); }
        steps.push(['going back was undone', { status: again.status, notes: after3 }]);
      }
    }
  }
  out.back = steps;
} catch (e) { out.failed = hide(e.message); } finally { stop(); }
mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = join(dir, `result-${mode}-${randomBytes(2).toString('hex')}.json`);
writeFileSync(file, JSON.stringify(out, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify(out, null, 1));
