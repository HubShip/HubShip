// May a Workflow call another Worker of the same Cloudflare account, by its workers.dev address? That is where an
// owner would most likely put a program of their own. Two places are put on the account: one calls the other.
// Both are removed at the end.   node tools/account-neighbour.mjs --account
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

if (!process.argv.includes('--account')) { console.error('This deploys to the Cloudflare account this machine is logged in to. Run it with --account.'); process.exit(2); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const MAIN = 'namespaces/main/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function place(name) {
  const p = spawn(process.execPath, [join(root, 'test', 'stage.mjs'), 'account'], { cwd: root, stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, STAGE_NAME: name } });
  const lines = createInterface({ input: p.stdout })[Symbol.asyncIterator]();
  const next = async () => JSON.parse((await lines.next()).value ?? '{}');
  return { next, call: async (path, body) => { p.stdin.write(JSON.stringify({ path, ...(body === undefined ? {} : { body }) }) + '\n'); return next(); },
    end: async () => { p.stdin.end(); if (p.exitCode === null) await new Promise((r) => p.on('exit', r)); return p.exitCode; } };
}
const a = place('first'), b = place('second');
try {
  const [ra, rb] = [await a.next(), await b.next()];
  if (!ra.ready || !rb.ready) throw new Error('a place did not start');
  const app = (await b.call(`${MAIN}apps`, { name: 'asked by the other' })).data;
  const url = `${rb.http}/${app.key}/devices`;
  console.log('from this machine:', (await fetch(url)).status);
  const d = (await a.call(`${MAIN}devices`, { name: 'd' })).data;
  console.log('host allowed:', (await a.call('hosts', { host: new URL(rb.http).hostname })).status);
  const f = (await a.call(`${MAIN}flows`, { name: 'ask', when: { of: d.id, event: 'go' }, steps: [{ call: { url, method: 'GET' } }] })).data;
  await fetch(`${ra.http}/${d.key}`, { method: 'POST', body: JSON.stringify({ events: [{ type: 'go' }] }) });
  let run = null;
  for (let i = 0; i < 20 && !run; i++) { await sleep(1000); run = (await a.call(`${MAIN}flows/${f.id}`)).data.runs.find((r) => r.status !== 'out') ?? null; }
  console.log('from a Worker of the same account:', run?.status, '-', run?.trace.at(-1)?.what);
  const used = (await b.call(`${MAIN}apps`)).data.apps[0].usedToday;
  console.log('requests the other place counted:', used, '(1 is this machine)');
} catch (e) { console.log('stopped:', e.message); process.exitCode = 1; } finally {
  console.log('removed, exit codes:', await a.end(), await b.end());
}
