// Check 44, on this machine only: node check.mjs [one shape]   (rows are counted the same here and on the account: check 30)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), port = Number(process.env.CHECK_PORT ?? 8944), store = mkdtempSync(join(tmpdir(), 'check-44-')), conf = join(store, 'worker.json');
writeFileSync(conf, JSON.stringify({ name: 'check-44', main: join(here, 'src/index.js'), compatibility_date: '2026-12-01', durable_objects: { bindings: [{ name: 'BOX', class_name: 'Box' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Box'] }] }));
const dev = spawn(join(here, '..', '..', 'node_modules', '.bin', 'wrangler'), ['dev', '-c', conf, '--port', port, '--persist-to', store], { env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; dev.stdout.on('data', (d) => log += d); dev.stderr.on('data', (d) => log += d);
const ask = async (shape, what, more = '') => { const t = performance.now(), r = await fetch(`http://127.0.0.1:${port}/?shape=${shape}&do=${what}${more}`), x = await r.text(); if (!r.ok) throw new Error(`${shape} ${what}: ${x.slice(0, 300)}`); return { ...JSON.parse(x), ms: Math.round(performance.now() - t) }; };
try {
  for (let i = 0; i < 300 && !/Ready on/.test(log); i++) await new Promise((r) => setTimeout(r, 200));
  for (const s of ['row', 'id', 'idplain', 'idonly', 'pack', 'packkey', 'packat', 'pack30', 'pack300'].filter((x) => !process.argv[2] || x === process.argv[2])) {
    const { size } = await ask(s, 'make'), o = [`${s.padEnd(8)} ${(size / 1e6).toFixed(1)} MB`];
    for (const w of ['day', 'month', 'now', 'since', 'send', 'sixty', 'late', 'again', ...(s.startsWith('pack') ? ['changed'] : []), 'drop', 'many']) { const x = await ask(s, w, w === 'send' ? '&k=1' : ''); o.push(`${w} r${x.read} w${x.written}${x.n !== undefined ? ` n${x.n}` : ''}${['month', 'many'].includes(w) ? ` ${x.ms}ms` : ''}`); }
    const after = (await ask(s, 'month')); console.log(o.join(' | '), `| month once more n${after.n} sum ${after.sum}`);
  }
} catch (e) { console.error(e, log.slice(-1500)); process.exitCode = 1; } finally { process.kill(-dev.pid, 'SIGTERM'); setTimeout(() => { rmSync(store, { recursive: true, force: true }); process.exit(); }, 800); }
