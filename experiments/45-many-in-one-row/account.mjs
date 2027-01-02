// Check 45, on the account: HubShip itself with very many devices in one channel. Does the memory hold (128 MB), and how long does it take?
//   node account.mjs account <the core/ to put there> [devices]     puts one worker there under a random name, asks it, and takes it away again
//   node account.mjs move <core/ of the form before> <core/ of this one>   20000 records in the form before, then this one is put in its place: is everything there?
//   node account.mjs delete                                          takes away one that a broken run left
// The name, the URLs and the address stay in .check/ (never in git) and are not printed.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), file = join(dir, 'state.json'), [, , mode, core, many = '1000'] = process.argv, N = Number(many), MIN = 60_000, now = Date.now();
const hide = (t) => String(t).replace(/https?:\/\/\S+/g, '<address>').replace(/[\w-]{40,}/g, '<id>').replace(/check-[0-9a-f]{12}/g, '<name>'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (args) => execFileSync(join(here, '../../node_modules/.bin/wrangler'), args, { cwd: dir, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const remove = () => { const s = JSON.parse(readFileSync(file, 'utf8')); run(['delete', '--name', s.name, '--force']); rmSync(dir, { recursive: true }); console.log('worker: removed'); };
if (mode === 'delete') { remove(); process.exit(); } if (!['account', 'move'].includes(mode) || !core) { console.error('usage: account.mjs account <core> [devices] | delete'); process.exit(2); }
if (existsSync(file)) throw new Error('.check/ already holds a deployment: delete it first');
mkdirSync(dir, { recursive: true, mode: 0o700 }); const name = `check-${randomBytes(6).toString('hex')}`; writeFileSync(file, JSON.stringify({ name }), { mode: 0o600 });
const config = (core) => writeFileSync(join(dir, 'worker.json'), JSON.stringify({ name, main: join(resolve(core), 'src/index.js'), compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, observability: { enabled: false }, durable_objects: { bindings: [{ name: 'HUBSHIP', class_name: 'HubShip' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['HubShip'] }] })); config(core);
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { remove(); process.exit(1); });
try {
  const origin = run(['deploy', '--config', join(dir, 'worker.json')]).match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)[0]; let first; // the first visit to its address, once, shows the console URL
  for (let i = 0; i < 90 && !first; i++) { const r = await fetch(origin + '/', { redirect: 'manual' }).catch(() => null); first = r?.status === 302 ? r.headers.get('Location') : null; if (!first) await sleep(1000); }
  if (!first) throw new Error('no console URL'); const at = origin + first.replace(/\/?$/, '/'); let well = 0;
  const get = async (p) => (await fetch(at + 'api/' + p)).json(), call = (p, b) => fetch(at + 'api/' + p, { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(b) }); while (well < 6) { well = (await fetch(at + 'api/state').catch(() => ({}))).ok ? well + 1 : 0; await sleep(300); }
  const connect = `${origin}/${(await get('connections')).connect[0].url}`, send = async (u, b) => { for (let k = 0; ; k++) { const r = await fetch(u, { method: 'POST', body: JSON.stringify(b) }).catch((e) => ({ status: e.message })); if (r.status === 200) return r.json(); if (k > 5) throw new Error(`refused: ${r.status}`); await sleep(1000); } };
  if (mode === 'move') {
    const urls = []; for (const d of ['a', 'b']) urls.push((await send(connect, { id: d })).url + '/climate'); for (const u of urls) for (let k = 10_000; k > 0; k -= 2000) await send(u, Array.from({ length: 2000 }, (_, i) => ({ time: new Date(now - (k - i) * MIN).toISOString(), data: { temp: 20 + (i % 50) / 10, humidity: 40 + (i % 20), battery: 88 } })));
    const look = async () => { const schema = JSON.parse((await (await fetch(at + 'api/export')).text()).split('\n')[0]).schema, t = await (await fetch(at + 'api/channels/climate/csv?from=2000-01-01T00:00:00Z')).text(); return { schema, t, lines: t.trim().split('\n').length - 1 }; }, a = await look(); console.log('before: schema', a.schema, 'records', a.lines);
    config(many); run(['deploy', '--config', join(dir, 'worker.json')]); let b; for (let i = 0; i < 60; i++) { b = await look().catch((e) => ({ schema: 0, error: e.message })); if (b.schema > a.schema) break; await sleep(500); } console.log('after: schema', b.schema, 'records', b.lines, 'the same', b.t === a.t); await send(urls[0], { temp: 1 }); console.log('and one more', (await look()).lines);
    remove(); process.exit();
  }
  const t0 = performance.now(), todo = Array.from({ length: N }, (_, i) => i); await Promise.all(Array.from({ length: 8 }, async () => { for (let d; (d = todo.pop()) !== undefined;) { const { url } = await send(connect, { id: 'd' + d }); await send(url + '/climate', Array.from({ length: 1152 }, (_, k) => ({ time: new Date(now - (1152 - k) * 10 * MIN).toISOString(), data: { temp: 20 + (d % 9) + (k % 50) / 10, humidity: 40 + (k % 20), battery: 88 } }))); } }));
  console.log(`${N} devices, ${N * 1152} records: sent in ${Math.round((performance.now() - t0) / 1000)} s; size ${((await get('settings')).size / 1e6).toFixed(1)} MB`);
  for (const [words, p] of [['csv, 1 hour', 'channels/climate/csv?hours=1'], ['csv, 24 hours', 'channels/climate/csv?hours=24'], ['csv, 8 days', 'channels/climate/csv?hours=192'], ['home', 'home?first=1'], ['channels', 'channels'], ['csv, 1 hour', 'channels/climate/csv?hours=1']]) {
    const t = performance.now(); let n = 0, lines = 0, end = 'whole'; const r = await fetch(at + 'api/' + p).catch((e) => ({ status: e.message })); try { for await (const x of r.body ?? []) { n += x.length; for (const b of x) if (b === 10) lines++; } } catch (e) { end = 'CUT: ' + e.message; } console.log(words.padEnd(16), r.status, end, `${lines} lines, ${Math.round(n / 1024)} KB, ${Math.round(performance.now() - t)} ms`);
  }
} catch (e) { console.error(hide(e.stderr || e.stack).slice(-700)); process.exitCode = 1; } finally { if (existsSync(file)) remove(); }
process.exit();
