// The sample of a program that a Workflow calls (samples/called), with the product calling it.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { install, stopAll, until } from './local.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), PORT = 8915, url = `http://127.0.0.1:${PORT}/`;
let a, sample, store, log = '';
before(async () => {
  a = await install(8913);
  await a.owner();
  const app = (await a.call('namespaces/main/apps', { name: 'sample' })).data;
  store = mkdtempSync(join(tmpdir(), 'sample-'));
  sample = spawn(process.execPath, [join(root, 'node_modules/.bin/wrangler'), 'dev', '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--persist-to', store, '--var', 'TOKEN:tok-1', '--var', `PLACE:${a.base}/${app.key}`],
    { cwd: join(root, 'samples/called'), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  sample.stdout.on('data', (d) => { log += d; });
  sample.stderr.on('data', (d) => { log += d; });
  assert.ok(await until(async () => { try { return (await fetch(url)).status === 404; } catch { return false; } }, 60), log);
});
after(() => { try { process.kill(-sample.pid, 'SIGTERM'); } catch { /* gone */ } rmSync(store, { recursive: true, force: true }); stopAll(); });

test('it lets in only who knows the Secret, and does the same Step once', async () => {
  const post = async (headers) => { const r = await fetch(url, { method: 'POST', headers, body: '{"text":"x"}' }); return [r.status, await r.json().catch(() => null)]; };
  assert.equal((await post({}))[0], 404);
  assert.equal((await post({ Authorization: 'Bearer wrong', 'Idempotency-Key': 'k' }))[0], 404);
  const mine = { Authorization: 'Bearer tok-1' };
  assert.equal((await post(mine))[0], 400);
  assert.deepEqual(await post({ ...mine, 'Idempotency-Key': 'k1' }), [200, { ok: true }]);
  assert.deepEqual(await post({ ...mine, 'Idempotency-Key': 'k1' }), [200, { ok: true, again: true }]);
});

test('a Workflow calls it with what happened', async () => {
  const d = (await a.call('namespaces/main/devices', { name: 'thermometer' })).data;
  await a.call('hosts', { host: `127.0.0.1:${PORT}` });
  await a.call('secrets', { name: 'called_token', value: 'tok-1' });
  const f = await a.call('namespaces/main/flows', { name: 'hot', when: { of: d.id, point: 'temp', above: 30 }, steps: [{ call: { url, headers: { Authorization: 'Bearer {{secret.called_token}}' }, body: { text: 'it is {{value}}' } } }] });
  assert.equal(f.status, 200, JSON.stringify(f.data));
  for (const temp of [20, 31]) await fetch(`${a.base}/${d.key}`, { method: 'POST', body: JSON.stringify({ now: { temp } }) });
  assert.ok(await until(async () => (await a.call(`namespaces/main/flows/${f.data.id}`)).data.runs[0]?.status === 'complete'));
  assert.ok(await until(() => log.includes('it is 31') && log.includes('thermometer'), 10), log.slice(-500));
});
