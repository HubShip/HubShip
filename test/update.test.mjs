// The way a release reaches an owner, on this machine: the distributor builds and signs, a stand-in host serves,
// and the owner's updater (owner/update.mjs) chooses, checks and hands over to a deploy that is a stand-in here.
// The last test builds the real product and lets wrangler look at exactly the bytes that were signed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { update } from '../owner/update.mjs';
import { build } from '../release/build.mjs';
import { newKeys, signReleases } from '../release/sign.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'update-test-'));
const releases = join(work, 'releases');
const DAY = 86_400_000;
const distributor = newKeys(), nextKey = newKeys(), stranger = newKeys();
const list = [
  { version: '1.0.0', kind: 'feature' },
  { version: '1.0.1', kind: 'security' },
  { version: '1.0.2', kind: 'security', withdrawn: true }, // a fix that turned out to be broken
  { version: '1.1.0', kind: 'feature' },
  { version: '2.0.0', kind: 'feature', from: '1.1.0' },    // its data can only be carried over from 1.1.0
];
const put = (r) => { mkdirSync(join(releases, r.version)); writeFileSync(join(releases, r.version, 'worker.mjs'), `export default { fetch() { return Response.json({ version: '${r.version}' }); } };\n`); };
const swapped = new Map();
let host, trusted;

before(async () => {
  mkdirSync(releases);
  writeFileSync(join(releases, 'releases.json'), JSON.stringify(list));
  list.forEach(put);
  signReleases(releases, distributor.privatePem);
  host = createServer((req, res) => { res.setHeader('Connection', 'close'); /* no kept connection to go stale between tests */ try { res.end(swapped.get(req.url) ?? readFileSync(join(releases, req.url))); } catch { res.writeHead(404).end(); } });
  await new Promise((r) => host.listen(0, '127.0.0.1', r));
  trusted = { releases: `http://127.0.0.1:${host.address().port}`, keys: [distributor.publicKey, nextKey.publicKey] };
});
after(() => { host.close(); rmSync(work, { recursive: true, force: true }); });

async function attempt(options, { answers = true } = {}) {
  const did = { written: 0, deployed: null, files: null };
  try {
    const outcome = await update({
      trusted, ...options,
      write: async (files) => { did.written = files.length; did.files = files; },
      deploy: async (version) => { did.deployed = version; },
      healthy: async () => answers,
      rollBack: async (to) => { did.rolledBackTo = to; },
    });
    return { ...outcome, ...did };
  } catch (e) { return { stopped: e.message, ...did }; }
}

test('with nothing approved, only fixes on the same line', async () => {
  assert.equal((await attempt({ current: '1.0.0' })).installed, '1.0.1');
  const idle = await attempt({ current: '1.0.1' });
  assert.deepEqual([idle.installed, idle.deployed], [null, null]);
});

test('a first install takes the newest', async () => {
  assert.equal((await attempt({ current: null })).installed, '2.0.0');
});

test('an approved version is reached step by step, never passed', async () => {
  const one = await attempt({ current: '1.0.1', approved: '2.0.0' });
  assert.deepEqual([one.installed, one.more], ['1.1.0', true]);
  const two = await attempt({ current: '1.1.0', approved: '2.0.0' });
  assert.deepEqual([two.installed, two.more], ['2.0.0', false]);
  assert.equal((await attempt({ current: '1.0.0', approved: '1.1.0' })).installed, '1.1.0');
});

test('withdrawn, older, and unknown versions stop', async () => {
  for (const options of [{ current: '1.0.1', approved: '1.0.2' }, { current: '1.1.0', approved: '1.0.1' }, { current: '1.0.0', approved: '9.9.9' }]) {
    const r = await attempt(options);
    assert.ok(r.stopped, JSON.stringify(options));
    assert.deepEqual([r.written, r.deployed], [0, null]);
  }
});

test('a release that does not answer is rolled back, and not tried again', async () => {
  const bad = await attempt({ current: '1.0.0' }, { answers: false });
  assert.deepEqual([bad.installed, bad.rolledBackTo], [null, '1.0.0']);
  const next = await attempt({ current: '1.0.0', failedHere: ['1.0.1'] });
  assert.deepEqual([next.installed, next.deployed], [null, null]);
  assert.match(next.why, /rolled back here before/);
  assert.ok((await attempt({ current: '1.0.0', approved: '1.0.1', failedHere: ['1.0.1'] })).stopped);
});

test('a host that was taken over cannot get anything installed', async () => {
  swapped.set('/1.0.1/worker.mjs', "export default { fetch() { return new Response('taken over'); } };\n");
  const file = await attempt({ current: '1.0.0' });
  assert.match(file.stopped, /not the file that was signed/);
  assert.deepEqual([file.written, file.deployed], [0, null]);
  swapped.clear();
  swapped.set('/manifest.json', readFileSync(join(releases, 'manifest.json'), 'utf8').replace('"withdrawn": true', '"withdrawn": false'));
  assert.match((await attempt({ current: '1.0.1', approved: '1.0.2' })).stopped, /not signed by a trusted key/);
  swapped.clear();
});

test('an old list and a stranger\'s list stop; the second trusted key works', async () => {
  const good = ['manifest.json', 'manifest.json.sig'].map((f) => [f, readFileSync(join(releases, f))]);
  signReleases(releases, distributor.privatePem, { now: Date.now() - 60 * DAY });
  assert.match((await attempt({ current: '1.0.0' })).stopped, /expired/);
  signReleases(releases, stranger.privatePem);
  assert.match((await attempt({ current: '1.0.0' })).stopped, /not signed by a trusted key/);
  signReleases(releases, nextKey.privatePem);
  assert.equal((await attempt({ current: '1.0.0' })).installed, '1.0.1');
  for (const [f, bytes] of good) writeFileSync(join(releases, f), bytes);
});

test('after a roll-back, the next fix from the distributor is installed', async () => {
  list.push({ version: '1.0.3', kind: 'security' });
  writeFileSync(join(releases, 'releases.json'), JSON.stringify(list));
  put(list.at(-1));
  signReleases(releases, distributor.privatePem);
  assert.equal((await attempt({ current: '1.0.0', failedHere: ['1.0.1'] })).installed, '1.0.3');
});

test('the real product: built, signed, checked, and handed to wrangler byte for byte', async () => {
  const out = join(work, 'real');
  build('0.1.0', { out });
  assert.throws(() => build('0.1.0', { out }), /never changed/);
  signReleases(out, distributor.privatePem);
  swapped.set('/manifest.json', readFileSync(join(out, 'manifest.json')));
  swapped.set('/manifest.json.sig', readFileSync(join(out, 'manifest.json.sig')));
  for (const f of ['worker.mjs', 'wrangler.json']) swapped.set(`/0.1.0/${f}`, readFileSync(join(out, '0.1.0', f)));
  const r = await attempt({ current: null });
  swapped.clear();
  assert.equal(r.stopped, undefined);
  assert.equal(r.installed, '0.1.0');
  assert.deepEqual(r.files.map((f) => f.path), ['worker.mjs', 'wrangler.json']);
  const dist = join(work, 'dist');
  mkdirSync(dist);
  for (const f of r.files) writeFileSync(join(dist, f.path), f.bytes);
  const said = execFileSync(join(root, 'node_modules/.bin/wrangler'), ['deploy', '--dry-run', '--outdir', join(work, 'looked'), '--config', 'wrangler.json', '--name', 'w-0123456789abcdef0123', '--tag', '0.1.0'],
    { cwd: dist, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(said, /--dry-run: exiting now/);
  assert.match(said, /env\.HOME/);
  assert.ok(readFileSync(join(work, 'looked', 'worker.mjs')).equals(r.files[0].bytes), 'what would be uploaded is what was signed');
  assert.match(r.files[0].bytes.toString(), /"0\.1\.0"/);
});

test('which release runs is read from Cloudflare\'s record, also after a secret was changed (check 29)', async () => {
  const { releaseAt } = await import('../owner/site.mjs');
  const notes = new Map([['v1', { 'workers/tag': '0.1.0', 'workers/triggered_by': 'upload' }], ['s1', { 'workers/triggered_by': 'secret' }], ['v2', { 'workers/tag': '0.1.1', 'workers/triggered_by': 'upload' }], ['s2', { 'workers/triggered_by': 'secret' }], ['x', { 'workers/triggered_by': 'upload' }]]);
  const at = (ran, i = ran.length - 1) => releaseAt(ran, notes, i);
  assert.equal(at(['v1']), '0.1.0'); assert.equal(at(['v1', 's1']), '0.1.0', 'a new set-up code: the same release'); assert.equal(at(['v1', 's1', 's2']), '0.1.0', 'and another');
  assert.equal(at(['v1', 's1', 'v2']), '0.1.1'); assert.equal(at(['v1', 's1', 'v2', 's1']), '0.1.0', 'gone back to it: it is the release it was made from, not the one tried after it');
  assert.equal(at(['v1', 's1', 'v2', 's2']), '0.1.1'); assert.deepEqual(['v1', 's1', 'v2', 's1'].map((_, i, ran) => at(ran, i)), ['0.1.0', '0.1.0', '0.1.1', '0.1.0'], 'so a release that was taken back is seen as that');
  assert.equal(at(['s1']), null, 'nothing before it'); assert.equal(at(['v1', 'x']), null, 'made by something else: not known'); assert.equal(at(['v1', 'gone']), null); assert.equal(at([]), null);
});
test('after a deploy: wait for a release that is slow to arrive, give up at once on one that is broken', async () => {
  const { watch } = await import('../owner/site.mjs');
  const answers = (list) => { let i = 0; return async () => list[Math.min(i++, list.length - 1)]; };
  const old = { status: 200, body: { version: '1.0.0', ok: true } }, fresh = { status: 200, body: { version: '1.1.0', ok: true } };
  const broken = { status: 404, body: null, text: 'not found\n' }, notYet = { status: 404, body: null, text: '<!DOCTYPE html>…' }, unwell = { status: 200, body: { version: '1.1.0', ok: false } }, quota = { status: 503, body: { error: 'quota' } };
  const fast = { wait: 0, tries: 30 };
  assert.deepEqual(await watch(answers([null, old, old, broken, old, fresh]), '1.1.0', fast), { well: true, asked: 6 }, 'the release before answers for a while: that is not a failure');
  assert.deepEqual(await watch(answers([old, broken]), '1.1.0', fast), { well: false, asked: 6, why: 'the new release answers, and is not well' }, 'five errors in a row');
  assert.equal((await watch(answers([unwell]), '1.1.0', fast)).asked, 5);
  assert.deepEqual(await watch(answers([old]), '1.1.0', fast), { well: false, asked: 30, why: 'the new release did not answer' });
  assert.equal((await watch(answers([quota]), '1.1.0', fast)).asked, 30, 'out of allowance is not broken');
  assert.deepEqual(await watch(answers([notYet, notYet, notYet, notYet, notYet, notYet, fresh]), '1.1.0', fast), { well: true, asked: 7 }, "Cloudflare's own page right after a deploy is not the product's answer");
  assert.equal((await watch(answers([fresh, fresh, notYet, broken, fresh, fresh, fresh]), '1.1.0', { ...fast, good: 3, bad: Infinity })).asked, 7, 'the first install: well only when it stays well');
});
