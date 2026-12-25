// node 19-reach/reach.mjs            puts the worker on the account under a random name, measures (about a minute), deletes it
// REACH_LOCAL=1 node 19-reach/reach.mjs   the same against "wrangler dev": a rehearsal
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from './setup.mjs';
const WebSocket = createRequire(import.meta.url)('ws');
const here = dirname(fileURLToPath(import.meta.url)), wrangler = join(here, '..', 'node_modules', '.bin', 'wrangler');
const LOCAL = process.env.REACH_LOCAL === '1', state = load(), key = LOCAL ? 'local' : state.key;
const hide = (t) => String(t).replaceAll(state.name, '<name>').replaceAll(state.key, '<key>').replace(/[a-z0-9-]+\.workers\.dev/g, '<address>').replace(/\b[0-9a-f]{32}\b/g, '<id>');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const headers = { Authorization: `Bearer ${key}` };
let base, stop;
if (LOCAL) {
  const child = spawn(wrangler, ['dev', '--port', '8798', '--inspector-port', '9798', '--var', `CHECK_KEY:${key}`], { cwd: here, stdio: 'ignore', detached: true, env: { ...process.env, CI: '1' } });
  base = 'http://127.0.0.1:8798'; stop = () => { try { process.kill(-child.pid); } catch { /* gone */ } };
} else {
  const r = spawnSync(wrangler, ['deploy', '--name', state.name, '--secrets-file', join(state.dir, 'secrets.json')], { cwd: here, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  base = /https:\/\/[^\s]+\.workers\.dev/.exec(r.stdout)?.[0];
  if (r.status !== 0 || !base) { console.error(hide(r.stdout + r.stderr)); process.exit(1); }
  console.log('deployed');
  stop = () => { const d = spawnSync(wrangler, ['delete', '--name', state.name, '--force'], { cwd: here, encoding: 'utf8', env: { ...process.env, CI: '1' } }); console.log(d.status === 0 ? 'deleted' : `NOT deleted: ${hide(d.stdout + d.stderr)}`); };
}
const middle = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)], worst = (l) => Math.max(...l);
const once = (way, run, dev) => new Promise((ok, no) => {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/?way=${way}&run=${run}&dev=${dev}`, { headers });
  ws.on('open', () => ok(ws)); ws.on('error', (e) => no(new Error(hide(e.message)))); ws.on('unexpected-response', (_, r) => no(new Error(`answered ${r.statusCode}`)));
});
/** Just after a deployment an answer may still be 404 here and there: knock again. */
async function open(way, run, dev) { for (let i = 0; ; i++) { try { return await once(way, run, dev); } catch (e) { if (i >= 20) throw e; await sleep(500); } } }
const out = [];
try {
  let colo;
  for (let good = 0, i = 0; good < 5; i++) { // just after a deployment some requests still miss (check 02)
    try { const r = await fetch(`${base}/ready`, { headers }); if (r.ok) { colo = (await r.json()).colo; good++; } else good = 0; } catch { good = 0; }
    if (i > (LOCAL ? 900 : 120)) throw new Error('it did not come up');
    await sleep(LOCAL ? 100 : 500);
  }
  const ping = [];
  for (let i = 0; i < 15; i++) { const t = performance.now(); await (await fetch(`${base}/ready`, { headers })).text(); ping.push(performance.now() - t); }
  console.log(`entrance: ${Math.round(middle(ping))} ms there and back`);
  for (const lamps of [1, 20, 40, 60, 100]) {
    for (const way of lamps === 1 || lamps === 100 ? ['place', 'mix', 'own'] : ['place', 'mix']) {
      const run = `${Date.now().toString(36)}`, names = Array.from({ length: lamps }, (_, i) => `l${i}`), heard = new Map();
      const socks = [];
      for (let i = 0; i < names.length; i += 10) socks.push(...await Promise.all(names.slice(i, i + 10).map((n) => open(way, run, n))));
      const button = await open(way, run, 'button');
      let done = null;
      socks.forEach((s) => s.on('message', (m) => { const { light } = JSON.parse(m); (heard.get(light) ?? heard.set(light, []).get(light)).push(performance.now()); done?.(); }));
      const first = [], last = [];
      let lost = 0;
      const press = async (n) => {
        const t = performance.now();
        button.send(JSON.stringify({ press: n, to: names }));
        await Promise.race([new Promise((ok) => { done = () => { if (heard.get(n)?.length === lamps) ok(); }; }), sleep(4000)]);
        const got = heard.get(n) ?? [];
        if (got.length !== lamps) return null;
        return [got[0] - t, got.at(-1) - t];
      };
      const cold = await press(0);
      if (!cold) {
        await press(1);
        const reached = (heard.get(1) ?? []).length;
        out.push({ lamps, way, reached });
        console.log(`${String(lamps).padStart(4)} lamp(s)  ${way.padEnd(6)} NOT ALL HEARD: ${reached} of ${lamps}, twice`);
        for (const s of [...socks, button]) s.close();
        continue;
      }
      for (let n = 1; n <= 12; n++) { const p = await press(n); if (!p) { lost++; continue; } first.push(p[0]); last.push(p[1]); await sleep(100); }
      const row = { lamps, way, firstEver: Math.round(cold[1]), firstLamp: Math.round(middle(first)), lastLamp: Math.round(middle(last)), worst: Math.round(worst(last)), lost };
      out.push(row);
      console.log(`${String(lamps).padStart(4)} lamp(s)  ${way.padEnd(6)} first press ever ${String(row.firstEver).padStart(5)} ms   then: first lamp ${String(row.firstLamp).padStart(4)}, last lamp ${String(row.lastLamp).padStart(4)}, worst ${String(row.worst).padStart(5)} ms${lost ? `   not all heard ${lost} times` : ''}`);
      for (const s of [...socks, button]) s.close();
    }
  }
  // One device goes wild: 300 messages a second for six seconds. Do the others notice?
  const wild = [];
  for (const [way, limit] of [['place', 0], ['place', 100], ['mix', 0]]) {
    const run = `w${Date.now().toString(36)}`, lamp = await open(way, run, 'lamp'), button = await open(way, run, 'button'), bad = await open(way, run, 'bad');
    let hear, cut = null, sentNoise = 0, n = 0;
    lamp.on('message', () => hear?.()); bad.on('close', (c) => { cut ??= c; }); bad.on('error', () => {});
    const press = async () => { const t = performance.now(); button.send(JSON.stringify({ press: ++n, to: ['lamp'] })); await Promise.race([new Promise((ok) => { hear = ok; }), sleep(10000)]); return performance.now() - t; };
    await press();
    const calm = []; for (let i = 0; i < 8; i++) { calm.push(await press()); await sleep(80); }
    const noise = setInterval(() => { for (let i = 0; i < 15 && bad.readyState === 1; i++) { bad.send(JSON.stringify({ noise: true, limit })); sentNoise++; } }, 50);
    const during = [], end = Date.now() + 6000; while (Date.now() < end) { during.push(await press()); await sleep(80); }
    clearInterval(noise);
    const row = { way, limit, sent: sentNoise, cut, calm: Math.round(middle(calm)), during: Math.round(middle(during)), worst: Math.round(worst(during)) };
    wild.push(row);
    console.log(`one gone wild  ${way.padEnd(6)} ${limit ? `cut off after ${limit} in 10 s` : 'no limit'}   it sent ${sentNoise}${cut ? `, closed with ${cut}` : ''}   button to lamp: before ${row.calm} ms, during ${row.during} ms, worst ${row.worst} ms`);
    for (const s of [lamp, button, bad]) s.close();
  }
  if (!LOCAL) writeFileSync(join(here, 'result.json'), JSON.stringify({ colo, entrance: Math.round(middle(ping)), rows: out, wild }, null, 1));
} catch (e) { console.error('stopped:', hide(e.message)); process.exitCode = 1; } finally { stop(); }
