// Check 33: the provisional core puts a place back to a moment before, on an account.
//   node check.mjs      installs the product on the Cloudflare account this machine is logged in to (one worker, a
//                       random name), does it, and removes the worker (test/stage.mjs account does both).
// Nothing of the address or the keys is printed.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stage = spawn('node', [join(root, 'test', 'stage.mjs'), 'account'], { cwd: root, stdio: ['pipe', 'pipe', 'ignore'] }), lines = createInterface({ input: stage.stdout })[Symbol.asyncIterator]();
const next = async () => JSON.parse((await lines.next()).value ?? '{"ready":false}');
const first = await next(); if (!first.ready) { console.log('the product did not start'); process.exit(1); }
const call = async (path, body) => { stage.stdin.write(JSON.stringify({ path, ...(body === undefined ? {} : { body }) }) + '\n'); return next(); };
const at = 'namespaces/main', out = { at: new Date().toISOString(), steps: [] };
const step = (what, got) => { out.steps.push({ what, got }); console.log(`${what}: ${JSON.stringify(got)}`); };
try {
  const meter = (await call(`${at}/devices`, { name: 'meter' })).data, say = async (m) => (await fetch(`${first.http}/${meter.key}`, { method: 'POST', body: JSON.stringify(m) })).status;
  const seen = async () => {
    const list = await call(`${at}/devices`), d = (await call(`${at}/devices/${meter.id}`)).data;
    const points = d?.dataset ? (await call(`${at}/datasets/${d.dataset}/points?name=temp`)).data.points?.map((p) => p[1]) : null;
    return { devices: list.data.devices?.map((x) => x.name).sort() ?? list.status, mode: d?.state?.mode ?? null, temp: points };
  };
  if (process.argv[2] === 'time') {
    // By time only. First with nothing gone back before; then again, soon after; then again, after a longer wait.
    const twice = async (n, x, y, wait = 0) => {
      if (wait) await sleep(wait * 1000);
      await say({ state: { mode: x }, now: { temp: n } }); await sleep(20000); await say({ state: { mode: y }, now: { temp: n + 1 } }); await sleep(2000);
      const before = await seen(), r = await call(`${at}/back`, { ago: 12 }), after = await seen();
      step(`back by time to between "${x}" and "${y}"${wait ? `, ${wait} s after the last going back` : ''}`, { status: r.status, error: r.data?.error, before: [before.mode, before.temp], after: [after.mode, after.temp], asExpected: after.mode === x });
    };
    await twice(1, 'a', 'b'); await twice(3, 'c', 'd'); await twice(5, 'e', 'f', 120); await twice(7, 'g', 'h', 300);
    throw Object.assign(new Error('done'), { done: true });
  }
  await say({ state: { mode: 'a' }, now: { temp: 1 } });
  step('1. one device has said mode a, temp 1', await seen());
  const m1 = (await call(`${at}/moment`)).data; step('2. the name of this moment', { got: typeof m1.moment === 'string' && !/^[0-]+$/.test(m1.moment) });
  await sleep(6000); await say({ state: { mode: 'b' }, now: { temp: 2 } }); await call(`${at}/devices`, { name: 'extra' });
  step('3. later: mode b, temp 2, and a second device', await seen());
  const r1 = await call(`${at}/back`, { moment: m1.moment }); step('4. back to the named moment', { status: r1.status, undo: typeof r1.data?.undo === 'string', error: r1.data?.error });
  step('   what is there now', await seen());
  step('5. the device speaks with the key it has', { status: await say({ now: { temp: 3 } }) }); step('   what is there now', await seen());
  const r2 = await call(`${at}/back`, { moment: r1.data.undo }); step('6. going back is undone (the moment just before it, by name)', { status: r2.status, error: r2.data?.error });
  step('   what is there now', await seen());
  // By time, soon after going back by name. In check 30 a moment named by time pointed into what had been left behind.
  await say({ state: { mode: 'c' }, now: { temp: 4 } }); await sleep(20000); await say({ state: { mode: 'd' }, now: { temp: 5 } }); await sleep(2000);
  step('7. mode c and temp 4; twenty seconds later mode d and temp 5', await seen());
  const r3 = await call(`${at}/back`, { ago: 10 }); step('8. back by time, to ten seconds ago (between the two)', { status: r3.status, error: r3.data?.error });
  step('   what is there now (asked for: mode c, temp up to 4)', await seen());
  step('9. not a name; too long ago', [(await call(`${at}/back`, { moment: 'x' })).status, (await call(`${at}/back`, { ago: 31 * 86400 })).status]);
} catch (e) { if (!e.done) { step('FAILED', String(e.message).replace(/https?:\/\/\S+/g, '<address>')); process.exitCode = 1; } }
finally { stage.stdin.end(); await new Promise((r) => stage.on('exit', r)); console.log(stage.exitCode ? 'the worker may still be on the account: see .check/stage' : 'worker: removed'); }
mkdirSync(join(here, '.check'), { recursive: true }); writeFileSync(join(here, '.check', `result${process.argv[2] ? '-' + process.argv[2] : ''}.json`), JSON.stringify(out, null, 2) + '\n');
