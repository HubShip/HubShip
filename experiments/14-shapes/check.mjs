// node check.mjs [play ...]   Plays the five days in the four shapes on this machine, and prints what each cost.
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

// Every message that writes waits for the disk. The files go to memory instead: the counts are the same, and it is quick.
const shm = `/dev/shm/check-14-${process.pid}`;
mkdirSync(shm); process.env.TMPDIR = shm;
process.on('exit', () => rmSync(shm, { recursive: true, force: true }));

const src = fileURLToPath(new URL('src/', import.meta.url));
const plays = process.argv.slice(2).length ? process.argv.slice(2) : ['home', 'field', 'mountain', 'shops', 'factory:10'];
const shapes = (process.env.SHAPES ?? 'own,place,mix,near').split(',');
/** Two at a time: the machine has other work, too. The counts do not depend on the speed. */
const queue = []; let busy = 0;
const turn = async (work) => { if (busy >= 2) await new Promise((r) => queue.push(r)); busy++; try { return await work(); } finally { busy--; queue.shift()?.(); } };
/** Each day in a runtime of its own, so that they can run side by side. */
async function play(name, shape, size = '') {
  const mf = new Miniflare(convertV4MiniflareOptions({ modulesRoot: src, modules: ['worker.js', 'hub.js', 'plays.js'].map((f) => ({ type: 'ESModule', path: src + f })), compatibilityDate: '2026-12-01',
    durableObjects: { CELL: { className: 'Cell', useSQLite: true } } }));
  try {
    const r = await mf.dispatchFetch(`http://x/?play=${name}&shape=${shape}&size=${size}`), text = await r.text();
    try { return JSON.parse(text); } catch { throw new Error(`${name} ${shape}: ${text.slice(0, 600)}`); }
  } finally { await mf.dispose(); }
}
const all = [];
let bad = 0;
const days = await Promise.all(plays.map(async (p) => { const [name, size] = p.split(':'); return [p, await Promise.all(shapes.map((s) => turn(() => play(name, s, size))))]; }));
for (const [p, got] of days) {
  for (const g of got) {
    const wrong = Object.entries(g.checks).filter(([, ok]) => ok !== true);
    bad += wrong.length;
    console.log(`${p.padEnd(12)}${g.shape.padEnd(7)}objects ${String(g.objects).padStart(4)}  ${Object.entries(g.day).map(([k, v]) => `${k} ${String(v).padStart(6)}`).join('  ')}  ${g.ms} ms  ${wrong.length ? 'WRONG ' + JSON.stringify(wrong) : `ok (${Object.keys(g.checks).length})`}`);
    all.push({ name: p, ...g });
  }
}
const only = process.env.SHAPES ? `-${shapes.join('-')}` : '';
writeFileSync(new URL(`result-${plays.join('-').replaceAll(':', '')}${only}.json`, import.meta.url), JSON.stringify(all, null, 1));
process.exit(bad ? 1 : 0);
