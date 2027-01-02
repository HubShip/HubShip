// The paths that the URLs of a HubShip begin with (tools/prepare.mjs, core/src/keys.js): how they are made, kept and changed when
// it is deployed, and that nothing outside them reaches the Worker. Whether Cloudflare starts the Worker cannot be seen from here,
// so the Worker's answers are told from the files by what they look like.
//   node --test test/paths.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { out, PATHS, prepare, root } from '../tools/prepare.mjs';
import { get, post, start, stopAll } from './local.mjs';

after(() => { stopAll(); rmSync(out, { recursive: true, force: true }); });
const written = () => JSON.parse(readFileSync(join(out, 'wrangler.json'), 'utf8')), all = Object.values(PATHS);

test('deploying: made once, used again, and one alone can be changed', () => {
  const first = prepare({ now: {} }), w = written(); assert.deepEqual(first.made, Object.keys(PATHS));
  assert.equal(new Set(Object.values(first.paths)).size, 4); for (const p of Object.values(first.paths)) assert.match(p, /^\/[\w-]{20}\/$/);
  assert.deepEqual(all.map((v) => w.vars[v]), Object.values(first.paths)); assert.deepEqual(w.assets.run_worker_first, Object.values(first.paths).map((p) => p + '*'));
  assert.deepEqual([w.assets.not_found_handling, w.build, w.name, w.observability.enabled], ['404-page', undefined, 'hubship', false]); assert.ok(w.vars.LATEST);
  assert.notDeepEqual(prepare({ now: {} }).paths, first.paths); // another HubShip

  assert.deepEqual(prepare({ now: first.paths }), { paths: first.paths, made: [] });
  const { DEVICE_PATH, ...rest } = first.paths; // taken away at Cloudflare
  for (const again of [prepare({ now: rest }), prepare({ now: first.paths, renew: ['device'] })]) { assert.deepEqual(again.made, ['device']); assert.notEqual(again.paths.DEVICE_PATH, DEVICE_PATH); assert.deepEqual({ ...again.paths, DEVICE_PATH }, first.paths); }
  assert.deepEqual(prepare({ now: { ...first.paths, API_PATH: '/' } }).made, ['api']); // not one of ours
  assert.equal(prepare({ name: 'my-home', now: {} }) && written().name, 'my-home');
});
test('without that step, nothing is deployed', () => {
  rmSync(out, { recursive: true, force: true });
  const r = spawnSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--dry-run'], { cwd: root, encoding: 'utf8', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /npm run deploy/);
});
test('what was written is what Wrangler deploys', () => {
  prepare({ now: {} }); const text = execFileSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--dry-run'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  for (const v of all) assert.match(text, new RegExp(v)); assert.match(text, /core\/still/); rmSync(out, { recursive: true, force: true });
});

let hub; before(async () => { hub = await start(); });
test('outside the paths there are only files; the console opens by its path, once', async () => {
  const front = await fetch(hub.origin + '/'); assert.equal(front.status, 200); assert.match(await front.text(), /CONSOLE_PATH/); assert.equal(front.headers.get('referrer-policy'), 'no-referrer');
  await hub.open(); const begins = (u, p) => assert.ok(u.startsWith(hub.origin + p), p);
  begins(hub.console, '/console/p'); begins(hub.shared, '/device/s'); begins(hub.connect, '/device/c'); begins(await hub.key(), '/api/a');
  const bare = (u) => u.replace(/\/(console|device|api|webhook)\//, '/');
  for (const u of ['/login', '/console', '/wp-login.php', '/favicon.ico'].map((p) => hub.origin + p).concat([hub.console, hub.shared + '/climate', hub.connect].map(bare))) {
    const r = await fetch(u, { redirect: 'manual' }); assert.equal(r.status, 404, u); assert.match(r.headers.get('content-type'), /html/); assert.equal((await fetch(u, { method: 'POST', body: '{"temp":1}' })).status, 405, u);
  }
  await new Promise((done, no) => { const ws = new WebSocket(bare(hub.connect).replace('http', 'ws')); ws.on('open', () => no(new Error('it opened'))); ws.on('error', done); });
  const again = await fetch(hub.origin + '/console/', { redirect: 'manual' }); assert.deepEqual([again.status, again.headers.get('location')], [302, '/?opened']);
});
test('each kind of URL works under its own path only', async () => {
  const d = (await post(hub.connect, { id: 'a' })).data.url, a = await hub.key(), id = (await hub.call('automations', { name: 'Bell', when: { on: 'webhook' }, then: [{ do: 'notify', text: 'rang' }] })).data.id; assert.ok(d.startsWith(hub.origin + '/device/d'));
  const w = `${hub.origin}/${(await hub.get('automations')).automations.find((x) => x.id === id || x.name === 'Bell').url}`, f = `${hub.origin}/${(await hub.call('files?name=x.bin', new Uint8Array(10))).data.url}`, under = (u, p) => u.replace(/^(http:\/\/[^/]+)\/\w+\//, `$1/${p}/`);
  for (const path of ['console', 'device', 'api', 'webhook']) {
    const got = { device: [(await post(under(d, path) + '/climate', { temp: 1 })).status, (await fetch(under(f, path))).status], api: [(await get(under(a, path) + '/devices')).status], webhook: [(await post(under(w, path), {})).status] };
    for (const use in got) assert.ok(got[use].every((s) => s === (use === path ? 200 : 404)), `${use} under ${path}: ${got[use]}`);
  }
  const door = (await hub.call('door', {})).data.url; assert.match(door, /^console\/p/); assert.equal((await fetch(`${hub.origin}/${door}`)).url, `${hub.origin}/${door}/`);
});
