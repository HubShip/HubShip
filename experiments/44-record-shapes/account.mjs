// Check 44, third part: how big may a row be? On the account, and on this machine.
//   node account.mjs local     on this machine, a short run
//   node account.mjs account   puts one worker on the account under a random name, asks it, and takes it away again (about 3 minutes)
//   node account.mjs delete    takes away one that a broken run left
// The name, the key and the address stay in .check/ (never in git) and are not printed.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), file = join(dir, 'state.json'), wrangler = join(here, '..', '..', 'node_modules', '.bin', 'wrangler'), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, mode = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), hide = (t) => String(t).replace(/https?:\/\/\S+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>').replace(/check-[0-9a-f]{12}/g, '<name>');
const run = (args) => execFileSync(wrangler, args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), save = (s) => writeFileSync(file, JSON.stringify(s) + '\n', { mode: 0o600 });
const config = (name) => ({ name, main: '../src/account.js', compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, durable_objects: { bindings: [{ name: 'BOX', class_name: 'Box' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Box'] }] });
const remove = () => { const s = JSON.parse(readFileSync(file, 'utf8')); run(['delete', '--name', s.name, '--force']); rmSync(file); rmSync(join(dir, 'worker.json'), { force: true }); console.log('worker: removed'); };
if (!['local', 'account', 'delete'].includes(mode)) { console.error('usage: account.mjs local | account | delete'); process.exit(2); }
mkdirSync(dir, { recursive: true, mode: 0o700 }); if (mode === 'delete') { remove(); process.exit(); }
let at, key = randomBytes(32).toString('hex'), stop, tail, seen = '';
if (mode === 'local') {
  const port = Number(process.env.CHECK_PORT ?? 8946), store = mkdtempSync(join(tmpdir(), 'check-44a-')); writeFileSync(join(dir, 'local.json'), JSON.stringify(config('check-44-local')));
  const child = spawn(wrangler, ['dev', '--config', join(dir, 'local.json'), '--port', String(port), '--inspector-port', String(port + 1000), '--persist-to', store, '--var', `CHECK_KEY:${key}`], { cwd: dir, env, stdio: 'ignore', detached: true });
  stop = () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } rmSync(store, { recursive: true, force: true }); rmSync(join(dir, 'local.json'), { force: true }); }; at = `http://127.0.0.1:${port}`;
} else {
  if (existsSync(file)) throw new Error('.check/ already holds a deployment: delete it first');
  const name = `check-${randomBytes(6).toString('hex')}`, secrets = join(dir, 'secrets.json'); save({ name }); writeFileSync(secrets, JSON.stringify({ CHECK_KEY: key }), { mode: 0o600 }); writeFileSync(join(dir, 'worker.json'), JSON.stringify(config(name)));
  stop = () => { try { tail && process.kill(-tail.pid, 'SIGTERM'); } catch { /* gone */ } remove(); };
  try { at = run(['deploy', '--config', join(dir, 'worker.json'), '--secrets-file', secrets]).match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0]; } catch (e) { console.error(hide(e.stderr || e.message).slice(-600)); } finally { rmSync(secrets, { force: true }); }
  if (!at) { stop(); process.exit(1); }
  tail = spawn(wrangler, ['tail', name, '--format', 'json'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'ignore'], detached: true }); tail.stdout.on('data', (d) => { seen += d; });
}
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { stop(); process.exit(1); });
const ask = async (box, what, more = '') => { const t = performance.now(), r = await fetch(`${at}/?box=${box}&do=${what}${more}`, { headers: { Authorization: `Bearer ${key}` } }), x = await r.text(); let v; try { v = JSON.parse(x); } catch { v = { error: `${r.status} ${hide(x).slice(0, 120)}` }; } return { ...v, out: performance.now() - t }; };
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; }, high = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length * .9)];
const short = mode === 'local', SIZES = short ? [4, 64, 1024] : [4, 16, 64, 128, 256, 512, 1024, 2048, 4096, 7680], ROUNDS = short ? 1 : 3, N = short ? 10 : 40, got = {}, note = (k, v) => (got[k] ??= []).push(...v);
try {
  for (let i = 0, same = 0; same < 6; i++) { same = (await ask('warm', 'row').catch(() => ({ error: 1 }))).error ? 0 : same + 1; if (i > 300) throw new Error('it never answered'); await sleep(200); }
  let written = 0; const keep = (x, what) => { if (x.error) throw new Error(`${what}: ${x.error}`); written += x.written; return x; };
  for (const what of ['row', 'id', 'idplain', 'idonly']) { const x = keep(await ask('one', what, '&times=10'), what); console.log(`${what.padEnd(8)} 10 records: ${x.written} rows written`); }
  const most = {}; for (const kb of SIZES) { if (kb <= 4096) for (let d = 1; d <= 5; d++) most[kb] = Math.max(most[kb] ?? 0, keep(await ask(kb, 'fill', `&cap=${kb * 1024}&d=${d}`), `fill ${kb}`).most); keep(await ask(kb, 'half', `&cap=${kb * 1024}&d=9`), `half ${kb}`); keep(await ask(kb, 'half', `&cap=${kb * 1024}&d=8&big=1000`), `half big ${kb}`); keep(await ask(kb, 'half', `&cap=${kb * 1024}&d=7&part=.97`), `full ${kb}`); }
  console.log('filled, rows written so far', written);
  for (let r = 0; r < ROUNDS; r++) for (const kb of [...SIZES, 'row', 'id'].sort(() => Math.random() - .5)) {
    if (typeof kb === 'string') { note(`${kb} add`, keep(await ask('one', kb, `&times=${N}`), kb).ms); continue; }
    const x = keep(await ask(kb, 'add', `&d=9&times=${N}`), `add ${kb}`); note(`${kb} add`, x.ms); note(`${kb} w`, [x.written / N]); note(`${kb} big`, keep(await ask(kb, 'add', `&d=8&big=1000&times=${N / 2}`), `big ${kb}`).ms); note(`${kb} late`, keep(await ask(kb, 'late', '&d=7&times=5'), `late ${kb}`).ms); note(`${kb} now`, keep(await ask(kb, 'now', '&d=7'), `now ${kb}`).ms);
    if (kb <= 4096) { const m = keep(await ask(kb, 'span', '&from=0'), `month ${kb}`), t = keep(await ask(kb, 'span', `&from=${29 * 1440}`), `day ${kb}`); if (m.n !== 216000 || t.n !== 7200) throw new Error(`${kb}: ${m.n} ${t.n}`); note(`${kb} month`, m.ms); note(`${kb} monthr`, [m.read]); note(`${kb} day`, t.ms); note(`${kb} dayr`, [t.read]); }
    await ask(kb, 'abort'); const a = keep(await ask(kb, 'add', '&d=7&times=1'), `cold ${kb}`), b = await ask(kb, 'add', '&d=7&times=1'); note(`${kb} cold`, [a.out - b.out]);
  }
  const big = await ask('big', 'half', `&cap=${8.6 * 1024 * 1024}&d=9&part=1`); console.log('a row of 8.6 MB:', hide(big.error ?? `kept, ${big.size}`));
  if (tail) { await sleep(5000); // what it says of the time of the processor
    for (const t of seen.split(/\n(?=\{)/)) { try { const e = JSON.parse(t), q = new URL(e.event.request.url).searchParams, w = q.get('do'); if (!e.cpuTime || (e.executionModel && e.executionModel !== 'durableObject')) continue; const n = Number(q.get('times') ?? 1); if (['add', 'late', 'span', 'now'].includes(w) && !(w === 'add' && n === 1)) note(`${q.get('box')} cpu ${w}${q.get('d') === '8' ? 'big' : ''}${w === 'span' && q.get('from') !== '0' ? 'day' : ''}`, [e.cpuTime / n]); } catch { /* a part */ } } }
  const f = (k, d = 0) => (got[k] ? `${mid(got[k]).toFixed(d)}${got[k].length > 20 ? ` (${high(got[k]).toFixed(d)})` : ''}` : '-');
  for (const k of ['row', 'id']) console.log(`${k}: one more, kept: ${f(`${k} add`)} ms`);
  for (const kb of SIZES) console.log([`${kb} KB`, `${most[kb] ?? '-'} records`, `add ${f(`${kb} add`)} ms w${f(`${kb} w`)} cpu ${f(`${kb} cpu add`, 2)}`, `1 KB ones ${f(`${kb} big`)} ms cpu ${f(`${kb} cpu addbig`, 2)}`, `late ${f(`${kb} late`)} ms cpu ${f(`${kb} cpu late`, 1)}`, `now ${f(`${kb} now`)} ms cpu ${f(`${kb} cpu now`, 1)}`, `month r${f(`${kb} monthr`)} ${f(`${kb} month`)} ms cpu ${f(`${kb} cpu span`)}`, `day r${f(`${kb} dayr`)} ${f(`${kb} day`)} ms cpu ${f(`${kb} cpu spanday`)}`, `after a rest +${f(`${kb} cold`)} ms`].join(' | '));
} catch (e) { console.error(hide(e.stack)); process.exitCode = 1; } finally { stop(); }
setTimeout(() => process.exit(), 500);
