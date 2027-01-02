// Check 44, second part: rows that are full at a size. On this machine only: node size.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), port = Number(process.env.CHECK_PORT ?? 8945), store = mkdtempSync(join(tmpdir(), 'check-44s-')), conf = join(store, 'worker.json');
writeFileSync(conf, JSON.stringify({ name: 'check-44', main: join(here, 'src/size.js'), compatibility_date: '2026-12-01', durable_objects: { bindings: [{ name: 'BOX', class_name: 'Box' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Box'] }] }));
const dev = spawn(join(here, '..', '..', 'node_modules', '.bin', 'wrangler'), ['dev', '-c', conf, '--port', port, '--persist-to', store], { env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; dev.stdout.on('data', (d) => log += d); dev.stderr.on('data', (d) => log += d);
const ask = async (cap, what, more = '') => { const t = performance.now(), r = await fetch(`http://127.0.0.1:${port}/?cap=${cap}&do=${what}${more}`), x = await r.text(); if (!r.ok) throw new Error(`${cap} ${what}: ${x.slice(0, 300)}`); return { ...JSON.parse(x), ms: performance.now() - t }; };
const best = async (...a) => { const all = []; for (let i = 0; i < 3; i++) all.push(await ask(...a)); return all.sort((a, b) => a.ms - b.ms)[1]; }; // the middle of three
try {
  for (let i = 0; i < 300 && !/Ready on/.test(log); i++) await new Promise((r) => setTimeout(r, 200));
  for (const big of [0, 1000]) for (const kb of [4, 8, 16, 32, 64, 128, 256, 1024]) {
    const cap = kb * 1024, b = `&big=${big}`, days = big ? 3 : 30, n = 100, { most } = await ask(cap, 'make', b), month = await best(cap, 'span', '&from=0'), day = await best(cap, 'span', `&from=${(days - 1) * 1440}`);
    const add = await best(cap, 'add', `&times=${n}`), each = await best(cap, 'add', `&times=${n}&each=1`), late = await best(cap, 'late', '&times=20');
    console.log(`${big ? 'big  ' : 'small'} ${String(kb).padStart(4)} KB, ${most} records | ${days} days r${month.read} ${Math.round(month.ms)}ms | last day r${day.read} ${Math.round(day.bytes / 1024)}KB ${Math.round(day.ms)}ms | one more: w${add.written / n} ${(add.ms / n).toFixed(3)}ms, kept each ${(each.ms / n).toFixed(3)}ms | late: w${late.written / 20} ${(late.ms / 20).toFixed(2)}ms`);
  }
} catch (e) { console.error(e, log.slice(-1500)); process.exitCode = 1; } finally { process.kill(-dev.pid, 'SIGTERM'); setTimeout(() => { rmSync(store, { recursive: true, force: true }); process.exit(); }, 800); }
