// Check 40, on this machine only: node check.mjs   (rows are counted the same here and on the account: check 30)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), port = Number(process.env.CHECK_PORT ?? 8940), store = mkdtempSync(join(tmpdir(), 'check-40-'));
const conf = join(store, 'worker.json');
writeFileSync(conf, JSON.stringify({ name: 'check-40', main: join(here, 'src/index.js'), compatibility_date: '2026-12-01', durable_objects: { bindings: [{ name: 'BOX', class_name: 'Box' }] }, migrations: [{ tag: 'v1', new_sqlite_classes: ['Box'] }] }));
const dev = spawn(join(here, '..', '..', 'node_modules', '.bin', 'wrangler'), ['dev', '-c', conf, '--port', port, '--persist-to', store], { env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; dev.stdout.on('data', (d) => log += d); dev.stderr.on('data', (d) => log += d);
const ask = async (shape, what, more = '') => { const t = performance.now(), r = await fetch(`http://127.0.0.1:${port}/?shape=${shape}&do=${what}${more}`), x = await r.text(); if (!r.ok) throw new Error(`${shape} ${what}: ${x.slice(0, 300)}`); return { ...JSON.parse(x), ms: Math.round(performance.now() - t) }; };
try {
  for (let i = 0; i < 60 && !/Ready on/.test(log); i++) await new Promise((r) => setTimeout(r, 1000));
  if (!/Ready on/.test(log)) throw new Error(log.slice(-800));
  if (process.argv[2] === 'sample') console.log(await ask('sampleshape', 'sample')); else {
  await ask('calc', 'make'); await ask('calc', 'fill', '&a=0&b=0');
  console.log('\n## calc');
  for (const q of ['graph', 'hourly', 'side', 'over'].flatMap((k) => [k + '_stored', k + '_calc']).concat(['meterday', 'twodevices', 'offset', 'ofmean', 'meanof'])) { const all = []; for (let i = 0; i < 7; i++) all.push(await ask('calc', q)); const v = all[0]; console.log(`${q.padEnd(14)} rows ${String(v.rows).padStart(5)}  sum ${String(v.sum).padStart(10)}  read ${String(v.read).padStart(7)}  ${all.map((x) => x.ms).sort((a, b) => a - b)[3]} ms`); }
  console.log('\n## functions', await ask('calc', 'functions'));
  for (const late of [0, 1]) console.log('\n## arrive late=' + late, await ask('arrive', 'arrive', '&late=' + late));
  console.log('\n## sample', await ask('sampleshape', 'sample'));
  if (process.argv[2] === 'calc') { process.exitCode = 0; } else {
  for (const s of ['mixed', 'mixedindex', 'mixedkey']) {
    await ask(s, 'make'); await ask(s, 'fill', '&a=0&b=0');
    console.log(`\n## ${s}  ${Math.round((await ask(s, 'size')).size / 1e5) / 10} MB`);
    for (const q of ['one', 'work', 'worklast', 'room', 'both']) { const v = await ask(s, q); console.log(`${q.padEnd(9)} rows ${v.rows ?? '-'}  read ${v.read}  written ${v.written}`); }
  }
  for (const s of ['devkind', 'kinddev', 'kindtime']) {
    await ask(s, 'make'); await ask(s, 'fill', '&a=0&b=0');
    console.log(`\n## ${s}  ${Math.round((await ask(s, 'size')).size / 1e5) / 10} MB`);
    for (const q of ['one', 'alldev', 'onedev', 'onemonth', 'now', 'newest', 'newestday']) { const v = await ask(s, q); console.log(`${q.padEnd(9)} rows ${v.rows ?? '-'}  read ${v.read}  written ${v.written}`); }
  }
  await ask('tagged', 'make'); await ask('tagged', 'fill', '&a=0&b=0');
  console.log('\n## tagged');
  for (const q of ['tagday', 'joinday', 'tagmonth', 'allday']) { const v = await ask('tagged', q); console.log(`${q.padEnd(9)} rows ${v.rows}  read ${v.read}`); }
  if (process.argv[2] === 'kinds') process.exitCode = 0; else {
  const out = {};
  for (const s of ['record', 'value', 'hour', 'sums']) {
    const o = out[s] = {}, { n } = await ask(s, 'make');
    for (let a = 0; a < n; a += 2880) await ask(s, 'fill', `&a=${a}&b=${Math.min(n, a + 2880)}`);
    o.sizeMB = Math.round((await ask(s, 'size')).size / 1e5) / 10;
    o.send = await ask(s, 'one'); // the first send of a new hour
    for (const q of ['line', 'days', 'side', 'now', 'over', 'withdoor', 'lot', 'all']) { await ask(s, q); o[q] = await ask(s, q); }
    o.del = await ask(s, 'del');
    console.log(`\n## ${s}  ${o.sizeMB} MB`);
    for (const [k, v] of Object.entries(o)) if (v?.read !== undefined) console.log(`${k.padEnd(9)} rows ${String(v.rows).padStart(6)}  sum ${String(v.sum).padStart(9)}  read ${String(v.read).padStart(8)}  written ${String(v.written).padStart(4)}  ${v.ms} ms`);
  }
  }
  }
  }
} finally { try { process.kill(-dev.pid); } catch {} await new Promise((r) => setTimeout(r, 1000)); rmSync(store, { recursive: true, force: true }); }
