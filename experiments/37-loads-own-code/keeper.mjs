// Check 37, third part, on this machine only: does the owner's updater run unchanged inside a Worker (the "keeper")?
//   node keeper.mjs
// A stand-in host serves signed releases and plays Cloudflare's API; nothing leaves this machine, no key is real.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newKeys, signReleases } from '../../release/sign.mjs';

const here = dirname(fileURLToPath(import.meta.url)), work = mkdtempSync(join(tmpdir(), 'keeper-')), releases = join(work, 'releases');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const distributor = newKeys(), stranger = newKeys();
const list = [{ version: '1.0.0', kind: 'feature' }, { version: '1.0.1', kind: 'security' }];
const code = (v) => `export default { fetch() { return Response.json({ version: '${v}' }); } };\n// ${'x'.repeat(340_000)}\n`;
const put = (r) => { mkdirSync(join(releases, r.version)); writeFileSync(join(releases, r.version, 'worker.mjs'), code(r.version)); };
const sign = (keys = distributor) => { writeFileSync(join(releases, 'releases.json'), JSON.stringify(list)); signReleases(releases, keys.privatePem); };
mkdirSync(releases); list.forEach(put); sign();

// One stand-in for both the release host (/rel/...) and Cloudflare's API (/api/...). "state" is what the account would hold.
const state = { tag: '1.0.0', answers: true, calls: [], swapped: new Map() };
const host = createServer((req, res) => {
  res.setHeader('Connection', 'close');
  const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
    const body = Buffer.concat(chunks);
    if (req.url.startsWith('/rel/')) { try { res.end(state.swapped.get(req.url) ?? readFileSync(join(releases, req.url.slice(5)))); } catch { res.writeHead(404).end(); } return; }
    if (req.url === '/health') return res.end(JSON.stringify({ version: state.answers ? state.tag : 'broken' }));
    const keyed = req.headers.authorization === 'Bearer stand-in';
    if (req.url.endsWith('/deployments') && req.method === 'GET') return res.end(JSON.stringify({ result: { deployments: [{ annotations: { 'workers/tag': state.tag } }] } }));
    if (req.url.endsWith('/deployments') && req.method === 'POST') { const { back_to } = JSON.parse(body); state.calls.push({ rollBack: back_to, keyed }); state.tag = back_to; state.answers = true; return res.end('{"success":true}'); }
    if (req.method === 'PUT') { // keep what arrived: the tag, and whether the module is byte for byte a signed one
      const text = body.toString('latin1'), tag = /"workers\/tag":"([^"]+)"/.exec(text)?.[1];
      state.calls.push({ deploy: tag, keyed, sameBytes: body.includes(readFileSync(join(releases, tag, 'worker.mjs'))), bytes: body.length }); state.tag = tag; return res.end('{"success":true}');
    }
    res.writeHead(404).end();
  });
});
await new Promise((r) => host.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${host.address().port}`, port = 8700 + Math.floor(Math.random() * 90);
mkdirSync(join(here, '.check'), { recursive: true, mode: 0o700 });
const config = join(here, '.check', 'keeper.json');
writeFileSync(config, JSON.stringify({ name: 'keeper-local', main: '../src/keeper.js', compatibility_date: '2026-12-01', compatibility_flags: ['nodejs_compat'], send_metrics: false,
  vars: { LOCAL_CHECK: 'yes', API: `${base}/api`, ACCOUNT: 'none', TARGET: 'product', TOKEN: 'stand-in', RELEASES: `${base}/rel`, KEYS: JSON.stringify([distributor.publicKey]), HEALTH: `${base}/health` } }));
const dev = spawn(join(here, '..', '..', 'node_modules', '.bin', 'wrangler'), ['dev', '--config', config, '--port', String(port), '--local'], { cwd: join(here, '.check'), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore' });
const run = async () => { state.calls = []; const r = await fetch(`http://127.0.0.1:${port}/run`); return { answer: await r.json(), calls: state.calls }; };
const rows = [], note = (what, got) => { rows.push({ what, got }); console.log(`${what}: ${JSON.stringify(got)}`); };
try {
  for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/`)).status === 404) break; } catch {} if (i > 60) throw new Error('the keeper did not start'); await sleep(500); }
  let got = await run(); note('1.0.0 runs, a fix 1.0.1 is out', got);
  assert.equal(got.answer.installed, '1.0.1'); assert.deepEqual(got.calls.map((c) => [c.deploy, c.keyed, c.sameBytes]), [['1.0.1', true, true]]);
  got = await run(); note('again, nothing new', got); assert.equal(got.answer.installed, null); assert.equal(got.calls.length, 0);
  list.push({ version: '1.0.2', kind: 'security' }); put(list.at(-1)); sign();
  state.swapped.set('/rel/1.0.2/worker.mjs', Buffer.from(code('1.0.2').replace('version:', 'evil:')));
  got = await run(); note('1.0.2 is out, but its file was changed on the host', got); assert.match(got.answer.stopped, /not the file that was signed/); assert.equal(got.calls.length, 0);
  state.swapped.clear(); sign(stranger);
  got = await run(); note('the list is signed by an unknown key', got); assert.match(got.answer.stopped, /not signed by a trusted key/); assert.equal(got.calls.length, 0);
  sign(); state.answers = false;
  const tag = state.tag; got = await run(); note('1.0.2 is right, but does not answer after the deploy', got);
  assert.equal(got.answer.rolledBackTo, tag); assert.deepEqual(got.calls.map((c) => c.deploy ?? `back to ${c.rollBack}`), ['1.0.2', 'back to 1.0.1']);
  console.log('all as expected');
} finally { dev.kill('SIGTERM'); host.close(); rmSync(work, { recursive: true, force: true }); rmSync(config, { force: true }); rmSync(join(here, '.check', '.wrangler'), { recursive: true, force: true }); writeFileSync(join(here, '.check', 'result-keeper.json'), JSON.stringify({ at: new Date().toISOString(), rows }, null, 2) + '\n'); }
