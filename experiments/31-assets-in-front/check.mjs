// Check 31: which requests start the Worker, when still files (static assets) stand in front of it.
//   node check.mjs local      on this machine (wrangler dev), one setting after another
//   node check.mjs account    puts one worker on the account under a random name, once for each setting, asks it, and takes it away
//   node check.mjs delete     takes it away, if a run was cut short
// The name, the key and the address stay in .check/ (never in git) and are not printed.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

// The settings to compare. "first" is run_worker_first; "missing" is not_found_handling.
const SETTINGS = [
  { id: 'files only, no code', code: false },
  { id: 'code, nothing else said' },
  { id: 'code, missing: 404-page', missing: '404-page' },
  { id: 'code, missing: single-page-application', missing: 'single-page-application' },
  { id: 'code first on /k/*, nothing else said', first: ['/k/*'] },
  { id: 'code first on /k/*, missing: 404-page', first: ['/k/*'], missing: '404-page' },
  { id: 'code first on /k/*, missing: single-page-application', first: ['/k/*'], missing: 'single-page-application' },
  { id: 'code first on /k/*, missing: 404-page, and the code gives the same "not found" as the files', first: ['/k/*'], missing: '404-page', same: true },
];
const config = (name, s) => ({ name, ...(s.code === false ? {} : { main: '../src/index.js' }), compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false,
  assets: { directory: '../site', ...(s.first ? { run_worker_first: s.first } : {}), ...(s.missing ? { not_found_handling: s.missing } : {}), ...(s.same ? { binding: 'ASSETS' } : {}) }, ...(s.same ? { vars: { SAME: '1' } } : {}) });

// What is sent. A browser opening a page says "navigate"; a program, or a script in a page, does not.
const page = { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document', accept: 'text/html,application/xhtml+xml', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
const asks = (key) => [
  ['a file that is there (/)', 'GET', '/', {}],
  ['a file that is there (/app.js)', 'GET', '/app.js', {}],
  ['no such path, as a program asks', 'GET', '/wp-login-zz81', {}],
  ['no such path, as a browser opens a page', 'GET', '/wp-login-zz81', page],
  ['no such path, deeper, as a browser', 'GET', '/a/b/c.php', page],
  ['no such path, as a script in a page asks', 'GET', '/wp-login-zz81', { 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' }],
  ['no such path, POST', 'POST', '/wp-login-zz81', {}],
  ['under /k/, with a wrong key', 'GET', '/k/wrong/x', {}],
  ['under /k/, with a wrong key, as a browser', 'GET', '/k/wrong/x', page],
  ['under /k/, with the key', 'GET', `/k/${key}/x`, {}],
];
const round = async (address, key) => {
  const rows = [];
  for (const [what, method, path, headers] of asks(key)) {
    const r = await fetch(address + path, { method, headers, redirect: 'manual' }).catch((e) => ({ status: `failed: ${e.message}`, headers: new Headers(), text: async () => '' }));
    const text = await r.text();
    rows.push({ what, status: r.status, ran: r.headers.get('x-ran') === 'worker', gave: text.includes('a still page') ? 'index.html' : text.includes('not here') ? '404.html' : text.includes('a still file') ? 'app.js' : text.slice(0, 40) });
  }
  return rows;
};
// A line that stays open (WebSocket): does it open behind the head, and what happens outside of it?
const line = (address, path) => new Promise((done) => {
  let ws; const end = (v) => { try { ws?.close(); } catch { /* gone */ } done(v); };
  try { ws = new WebSocket(address.replace(/^http/, 'ws') + path); } catch (e) { return done(`failed: ${e.message}`); }
  const t = setTimeout(() => end('no answer'), 8000);
  ws.onmessage = (e) => { if (e.data === 'hello') ws.send('x'); else { clearTimeout(t); end(e.data === 'heard x' ? 'open, both ways' : `said ${e.data}`); } };
  ws.onerror = () => { clearTimeout(t); end('refused'); };
});
// What the two kinds of "not found" look like from outside: the names of the headers, and the first of the body.
const look = async (address, path) => { const r = await fetch(address + path, { redirect: 'manual' }); const text = await r.text(); return { status: r.status, type: r.headers.get('content-type'), headers: [...r.headers.keys()].filter((k) => !/^(date|cf-ray|report-to|nel|alt-svc|server-timing|x-ran)$/.test(k)).sort(), body: text.slice(0, 30) }; };
const more = async (address, key, s) => s.code === false ? {} : { lineInside: await line(address, `/k/${key}/ws`), lineOutside: await line(address, '/zz81/ws'), missingOutside: await look(address, '/zz81'), missingInside: await look(address, '/k/wrong/x') };
const ready = async (address, want) => { for (let i = 0; ; i++) { const r = await fetch(address + '/', { redirect: 'manual' }).catch(() => null); if (r && (!want || (await r.text()).includes('a still page'))) return; if (i > 120) throw new Error('it did not answer'); await sleep(1000); } };
const show = (id, rows, extra = {}) => { console.log(`\n== ${id}`); for (const r of rows) console.log(`  ${r.ran ? 'RAN ' : '    '} ${String(r.status).padEnd(4)} ${r.what.padEnd(44)} ${r.gave}`); if (extra.lineInside) { console.log(`  a line under /k/ with the key: ${extra.lineInside};  a line on a path that is not there: ${extra.lineOutside}`); console.log(`  "not found" outside /k/: ${JSON.stringify(extra.missingOutside)}`); console.log(`  "not found" inside /k/:  ${JSON.stringify(extra.missingInside)}`); } };
const only = process.env.CHECK_ONLY ? process.env.CHECK_ONLY.split(',').map(Number) : null, chosen = SETTINGS.filter((_, i) => !only || only.includes(i));

const mode = process.argv[2];
if (mode === 'delete') {
  const state = load();
  if (!state) throw new Error('nothing is deployed from here');
  try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); console.log('worker: removed'); } catch (e) { console.log(`worker: FAILED ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; }
  process.exit();
}
if (mode !== 'account' && mode !== 'local') { console.error('usage: check.mjs local | account | delete'); process.exit(2); }
mkdirSync(dir, { recursive: true, mode: 0o700 });
const out = { where: mode, at: new Date().toISOString(), settings: [] };

if (mode === 'local') {
  const port = Number(process.env.CHECK_PORT ?? 8931), key = randomBytes(16).toString('hex');
  for (const s of chosen) {
    writeFileSync(join(dir, 'local.json'), JSON.stringify(config('check-31-local', s), null, 2));
    const child = spawn(wrangler, ['dev', '--config', join(dir, 'local.json'), '--port', String(port), '--inspector-port', String(port + 1000), ...(s.code === false ? [] : ['--var', `CHECK_KEY:${key}`])], { cwd: dir, env, stdio: 'ignore', detached: true });
    const stop = () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } };
    for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { stop(); process.exit(1); });
    try { await ready(`http://127.0.0.1:${port}`, true); const rows = await round(`http://127.0.0.1:${port}`, key), extra = await more(`http://127.0.0.1:${port}`, key, s); out.settings.push({ id: s.id, rows, ...extra }); show(s.id, rows, extra); }
    catch (e) { out.settings.push({ id: s.id, failed: e.message }); console.log(`\n== ${s.id}\n  FAILED ${e.message}`); }
    finally { stop(); await sleep(3000); }
  }
  rmSync(join(dir, 'local.json'), { force: true });
} else {
  if (load()) throw new Error('.check/ already holds a deployment: delete it first');
  const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') };
  save(state);
  try {
    for (const s of chosen) {
      writeFileSync(join(dir, 'worker.json'), JSON.stringify(config(state.name, s), null, 2));
      writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
      let text;
      try { text = run(['deploy', '--config', join(dir, 'worker.json'), ...(s.code === false ? [] : ['--secrets-file', join(dir, 'secrets.json')])]); }
      catch (e) { const why = hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-4).join(' ').slice(0, 300); out.settings.push({ id: s.id, failed: why }); console.log(`\n== ${s.id}\n  FAILED to deploy: ${why}`); continue; }
      finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
      state.address = text.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0] ?? state.address;
      if (!state.address) throw new Error('deployed, but there is no address');
      save(state);
      await ready(state.address, true); await sleep(20000); // let the new setting reach every place it is served from
      const rows = await round(state.address, state.key), again = await round(state.address, state.key);
      const same = JSON.stringify(rows) === JSON.stringify(again);
      const extra = await more(state.address, state.key, s);
      out.settings.push({ id: s.id, rows, sameTwice: same, ...extra }); show(s.id + (same ? '' : '  (the second round differed)'), again, extra);
    }
  } finally {
    try { run(['delete', '--name', state.name, '--force']); rmSync(stateFile); rmSync(join(dir, 'worker.json'), { force: true }); console.log('\nworker: removed'); } catch (e) { console.log(`\nworker: NOT removed: ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 200)}`); process.exitCode = 1; }
  }
}
writeFileSync(join(dir, `result-${mode}${only ? '-part' : ''}.json`), JSON.stringify(out, null, 2) + '\n');
