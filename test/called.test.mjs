// The sample of a program that an Automation calls (samples/called), with the product calling it.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { post, start, stopAll, until } from './local.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), store = mkdtempSync(join(tmpdir(), 'sample-'));
const free = () => new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
let hub, sample, host, url, log = '';
before(async () => {
  hub = await (await start()).open();
  const port = await free(); host = `127.0.0.1:${port}`; url = `http://${host}/`;
  sample = spawn(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', String(port), '--inspector-port', String(await free()), '--persist-to', store, '--var', 'TOKEN:tok-1', '--var', `HUBSHIP:${await hub.key('look')}`],
    { cwd: join(root, 'samples/called'), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  for (const s of [sample.stdout, sample.stderr]) s.on('data', (d) => { log += d; });
  await until(() => fetch(url).then((r) => r.status === 404, () => false), 60);
});
after(() => { try { process.kill(-sample.pid, 'SIGTERM'); } catch { /* gone */ } rmSync(store, { recursive: true, force: true }); stopAll(); });

test('it lets in only who knows the secret, and does the same call once', async () => {
  const mine = { Authorization: 'Bearer tok-1' }, say = (headers) => post(url, { text: 'x' }, headers);
  assert.equal((await say({})).status, 404); assert.equal((await say({ Authorization: 'Bearer wrong', 'Idempotency-Key': 'k' })).status, 404); assert.equal((await say(mine)).status, 400);
  assert.deepEqual((await say({ ...mine, 'Idempotency-Key': 'k1' })).data, { ok: true }); assert.deepEqual((await say({ ...mine, 'Idempotency-Key': 'k1' })).data, { ok: true, again: true });
});
test('an Automation calls it with what arrived, and it reads the devices', async () => {
  const { url: d } = (await post(hub.connect, { id: 'thermometer' })).data;
  await hub.call('hosts', { host }); await hub.call('secrets', { name: 'called_token', value: 'tok-1' });
  const made = await hub.call('automations', { name: 'Hot', when: { on: 'record', channel: 'climate' }, if: { all: [{ field: 'temp', op: '>', value: 30 }] }, then: [{ do: 'call', url, headers: { Authorization: 'Bearer {secret.called_token}' }, body: { text: 'it is {temp}' } }] });
  assert.equal(made.status, 200, JSON.stringify(made.data));
  for (const temp of [20, 31]) await post(`${d}/climate`, { temp });
  await until(() => log.includes('it is 31'), 30); assert.ok(!log.includes('it is 20')); assert.match(log, /devices: thermometer 20/);
});
