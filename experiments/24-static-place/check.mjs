// Check 24: can values be put where opening them costs nothing (plain static files at an address nobody can guess),
// and who can put them there.
//   node check.mjs static     a worker made of files only, put with wrangler: what a reader sees, how fast a change shows
//   node check.mjs push       a worker that plays the hub: with no account key, it writes into a Git repository on the account
//   node check.mjs delete     takes away whatever of the above is still there
// "wrangler pages" was tried too: wrangler 4.177 hands a new Pages project over to the same files-only worker as "static".
// Names and addresses stay in .check/ (never in git) and are not printed.
import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), stateFile = join(dir, 'state.json');
const wrangler = join(here, '..', '..', 'node_modules', '.bin', 'wrangler');
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mode = process.argv[2];
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {});
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };
const hide = (t) => String(t).replace(/https?:\/\/\S+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>');
const run = (args) => execFileSync(wrangler, args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
// Runs wrangler without blocking, so the address can be asked while the new files are being put.
const start = (args, extraEnv = {}) => new Promise((resolve) => { const t = Date.now(); execFile(wrangler, args, { cwd: dir, env: { ...env, ...extraEnv }, encoding: 'utf8', maxBuffer: 64 << 20 }, (err, stdout, stderr) => resolve({ ok: !err, ms: Date.now() - t, stdout, stderr })); });
const state = load();

// One day of ten graphs is about 272 KB of JSON (check 23). `mark` makes each making of a file different.
const bundle = (mark) => JSON.stringify({ mark, values: Array.from({ length: 14400 }, (_, i) => [i, Math.round(2000 + 500 * Math.sin(i / 97 + mark.length))]) }).padEnd(271751, ' ');
const site = join(dir, 'site');
const put = (name, body) => { const f = join(site, state.folder, name); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, body); };
const take = (name) => rmSync(join(site, state.folder, name), { force: true });
const ask = async (base, path, headers = {}) => { const t = Date.now(); try { const r = await fetch(base + path, { headers, cache: 'no-store', redirect: 'manual' }); const text = await r.text(); return { status: r.status, ms: Date.now() - t, bytes: text.length, mark: /"mark":"([^"]+)"/.exec(text)?.[1], cache: r.headers.get('cache-control'), etag: r.headers.get('etag'), edge: r.headers.get('cf-cache-status'), type: r.headers.get('content-type') }; } catch (e) { return { status: 0, ms: Date.now() - t, error: e.cause?.code || e.message }; } };
const uploaded = (out) => (out.match(/Uploaded \d+ of \d+ assets?|No updated asset files to upload|Found \d+ new or modified static assets? to upload|Uploaded \d+ files?( \(\d+ already uploaded\))?/gi) || []).join('; ');

// Puts the files while asking the address every half second: when does the change show, and is there a moment without an answer?
const change = async (what, base, args, watchPath, wantMark, extraEnv) => {
  const seen = []; let done = false;
  const putting = start(args, extraEnv).then((r) => { done = true; return r; });
  const t0 = Date.now(); let shownAt = null, trouble = 0, asks = 0;
  while (true) {
    const a = await ask(base, watchPath); asks++;
    if (a.status !== 200 && a.status !== 404) trouble++;
    if (shownAt === null && a.mark === wantMark) shownAt = Date.now() - t0;
    if (seen.at(-1)?.mark !== a.mark || seen.at(-1)?.status !== a.status) seen.push({ atMs: Date.now() - t0, status: a.status, mark: a.mark });
    if (done && (shownAt !== null || Date.now() - t0 > 120000)) break;
    await sleep(500);
  }
  const r = await putting;
  if (!r.ok) console.error(hide(r.stderr).split('\n').filter(Boolean).slice(-6).join('\n'));
  return { what, ok: r.ok, putTookMs: r.ms, shownAfterMs: shownAt, asks, answersThatWereNeither200Nor404: trouble, seen, sent: uploaded(r.stdout + r.stderr), out: r };
};

if (mode === 'static') {
  if (state[mode]) throw new Error(`.check/ already holds a ${mode} place: delete it first`);
  rmSync(site, { recursive: true, force: true });
  state.folder = randomBytes(16).toString('hex'); // the part of the address nobody can guess
  const name = `check-${randomBytes(6).toString('hex')}`; state[mode] = { name }; save(state);
  const result = { where: mode, steps: [] }, day = (n) => `day-${String(n).padStart(3, '0')}.json`, P = `/${state.folder}`;
  writeFileSync(join(dir, 'static.json'), JSON.stringify({ name, compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, assets: { directory: './site' } }, null, 2));
  const args = ['deploy', '--config', join(dir, 'static.json')];
  // 1. the first putting: a page and one day
  put('page.html', '<!doctype html><title>check 24</title><p>a page</p>'); put(day(1), bundle('first'));
  const first = await start(args, { WRANGLER_LOG: 'debug' });
  writeFileSync(join(dir, `log-${mode}.txt`), first.stdout + first.stderr, { mode: 0o600 });
  if (!first.ok) { console.error(hide(first.stderr).split('\n').filter(Boolean).slice(-8).join('\n')); throw new Error('the first putting failed'); }
  const base = (first.stdout + first.stderr).match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
  if (!base) throw new Error('put, but there is no address');
  state[mode].address = base; save(state);
  // which calls wrangler made to put the files (paths only): this is what a program without wrangler would have to do
  result.callsWranglerMade = [...new Set(((first.stdout + first.stderr).match(/(GET|POST|PUT|PATCH|DELETE) https:\/\/api\.cloudflare\.com\/client\/v4\S*/g) || []).map((l) => l.replace(/https:\/\/api\.cloudflare\.com\/client\/v4/, '').replace(/[0-9a-f]{32}/g, ':id').replace(name, ':name').replace(/\?.*/, '')))];
  let t = Date.now(), a; do { a = await ask(base, `${P}/${day(1)}`); if (a.status !== 200) await sleep(1000); } while (a.status !== 200 && Date.now() - t < 180000);
  result.first = { putTookMs: first.ms, answeredAfterAnotherMs: Date.now() - t, sent: uploaded(first.stdout + first.stderr) };
  // 2. what a reader sees
  const file = await ask(base, `${P}/${day(1)}`);
  result.reader = {
    theFile: { status: file.status, bytes: file.bytes, cache: file.cache, edge: file.edge, type: file.type, hasEtag: !!file.etag },
    sameFileAgainWithItsEtag: file.etag ? (await ask(base, `${P}/${day(1)}`, { 'If-None-Match': file.etag })).status : null,
    thePage: (await ask(base, `${P}/page.html`)).status, thePageWithoutHtml: (await ask(base, `${P}/page`)).status,
    theFolder: (await ask(base, `${P}/`)).status, theTop: (await ask(base, '/')).status, aNameThatIsNotThere: (await ask(base, `${P}/day-999.json`)).status,
    aGuessedFolder: (await ask(base, `/${randomBytes(16).toString('hex')}/${day(1)}`)).status,
  };
  const step = async (what, edit, watch, mark) => { edit(); const r = await change(what, base, args, watch, mark); delete r.out; result.steps.push(r); console.error(`${what}: ${r.ok ? 'ok' : 'FAILED'} ${r.putTookMs} ms`); return r; };
  // 3. today's file changes, and yesterday's file appears
  await step('one file changed, one added', () => { put(day(1), bundle('second')); put(day(2), bundle('other')); }, `${P}/${day(1)}`, 'second');
  result.addedFileIsThere = (await ask(base, `${P}/${day(2)}`)).status;
  // 4. a file is taken away
  await step('one file taken away, one changed', () => { take(day(2)); put(day(1), bundle('third')); }, `${P}/${day(1)}`, 'third');
  result.takenFileAnswers = (await ask(base, `${P}/${day(2)}`)).status;
  // 5. two months of days at once (60 files, 16 MB), then one more change on top of them
  await step('60 files added (16 MB), one changed', () => { for (let n = 10; n < 70; n++) put(day(n), bundle(`d${n}-${randomBytes(4).toString('hex')}`)); put(day(1), bundle('fourth')); }, `${P}/${day(1)}`, 'fourth');
  await step('one file changed, 60 others untouched', () => put(day(1), bundle('fifth')), `${P}/${day(1)}`, 'fifth');
  // 6. a note to browsers that past days never change
  await step('a _headers file added', () => { writeFileSync(join(site, '_headers'), `/${state.folder}/day-0*\n  Cache-Control: public, max-age=31536000, immutable\n`); put(day(1), bundle('sixth')); }, `${P}/${day(1)}`, 'sixth');
  result.afterHeadersFile = { cache: (await ask(base, `${P}/${day(1)}`)).cache, headersFileItself: (await ask(base, '/_headers')).status };
  // 7. five changes one right after another: is anything refused?
  for (let i = 1; i <= 5; i++) await step(`quick change ${i} of 5`, () => put(day(1), bundle(`quick${i}`)), `${P}/${day(1)}`, `quick${i}`);
  writeFileSync(join(dir, `result-${mode}-${randomBytes(2).toString('hex')}.json`), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
  process.exit(result.steps.every((s) => s.ok) ? 0 : 1);
}
if (mode === 'push') {
  if (state.push) throw new Error('.check/ already holds a push worker: delete it first');
  const tag = randomBytes(6).toString('hex'), p = state.push = { name: `check-${tag}`, repo: `check-${tag}-values`, key: randomBytes(32).toString('hex') };
  state.folder ||= randomBytes(16).toString('hex'); save(state);
  writeFileSync(join(dir, 'pusher.json'), JSON.stringify({ name: p.name, main: '../src/pusher.js', compatibility_date: '2026-12-01', send_metrics: false, workers_dev: true, preview_urls: false, artifacts: [{ binding: 'GIT', namespace: 'default' }] }, null, 2));
  writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: p.key }) + '\n', { mode: 0o600 });
  let out;
  try { out = run(['deploy', '--config', join(dir, 'pusher.json'), '--secrets-file', join(dir, 'secrets.json')]); } catch (e) { console.error(hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-8).join('\n')); throw new Error('the worker could not be put'); }
  p.address = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0]; save(state);
  if (!p.address) throw new Error('put, but there is no address');
  const call = async (path, body) => { for (let i = 0; ; i++) { try { const r = await fetch(p.address + path, { method: 'POST', headers: { Authorization: `Bearer ${p.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ repo: p.repo, ...body }) }); if (r.status === 200) return await r.json(); if (i > 40) return { ok: false, status: r.status }; } catch (e) { if (i > 40) return { ok: false, error: e.message }; } await sleep(1500); } };
  const slim = (r) => { const { ids, commit, ...rest } = r; return rest; };
  const result = { where: 'push' }, big = `${state.folder}/day-001.json`;
  result.make = await call('/make', {});
  const one = await call('/push', { files: { 'made.txt': 'made 1\n' }, message: 'the first writing' });
  result.firstSmall = slim(one);
  const two = await call('/push', { files: { [big]: bundle('first') }, keep: one.ids, message: 'a day of values' });
  result.aDayOfValues = slim(two);
  const three = await call('/push', { files: { 'made.txt': 'made 3\n' }, keep: two.ids || {}, message: 'only the small file again' });
  result.smallAgainOnTopOfTheDay = slim(three);
  result.quick = []; let ids = three.ids || {};
  for (let i = 1; i <= 5; i++) { const r = await call('/push', { files: { 'made.txt': `quick ${i}\n` }, keep: ids, message: `quick ${i}` }); ids = r.ids || ids; result.quick.push({ ok: r.ok, tookMs: r.tookMs, status: r.status }); }
  result.look = await call('/look', {});
  result.readThroughTheBinding = await call('/read', { path: big });
  // An ordinary git on this machine reads the repository back, with a read-only key the worker made.
  const reader = await call('/reader', {}), clone = join(dir, 'clone');
  rmSync(clone, { recursive: true, force: true });
  try {
    const gitEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: `Authorization: Bearer ${reader.key}` };
    execFileSync('git', ['clone', '-q', reader.remote, clone], { env: gitEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    const text = readFileSync(join(clone, big), 'utf8');
    result.ordinaryGit = { cloned: true, commits: execFileSync('git', ['rev-list', '--count', 'HEAD'], { cwd: clone, encoding: 'utf8' }).trim(), theDayIsTheSame: text === bundle('first'), small: readFileSync(join(clone, 'made.txt'), 'utf8').trim(), fsck: execFileSync('git', ['fsck', '--strict'], { cwd: clone, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() || 'clean' };
  } catch (e) { result.ordinaryGit = { cloned: false, why: hide(e.stderr || e.message).replaceAll(reader.key || '-', '<key>').split('\n').filter(Boolean).slice(-3).join(' ').slice(0, 300) }; }
  rmSync(clone, { recursive: true, force: true });
  const bare = reader.remote ? await fetch(`${reader.remote}/info/refs?service=git-upload-pack`).then((r) => r.status, () => 0) : null;
  result.withoutAKey = bare;
  writeFileSync(join(dir, `result-push-${randomBytes(2).toString('hex')}.json`), JSON.stringify(result, null, 1));
  console.log(hide(JSON.stringify(result, null, 1)));
  process.exit(result.firstSmall.ok && result.aDayOfValues.ok && result.ordinaryGit.cloned ? 0 : 1);
}
if (mode === 'delete') {
  const did = [];
  if (state.push) {
    try { const r = await fetch(state.push.address + '/drop', { method: 'POST', headers: { Authorization: `Bearer ${state.push.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ repo: state.push.repo }) }); did.push(`repository: ${r.status === 200 && !(await r.json()).failed ? 'removed' : 'FAILED through the worker'}`); } catch (e) { did.push('repository: FAILED ' + e.message); }
    if (!did.at(-1).endsWith('removed')) { try { run(['artifacts', 'repos', 'delete', state.push.repo, '--namespace', 'default', '--force']); did[did.length - 1] = 'repository: removed'; } catch (e) { did.push(hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300)); } }
  }
  for (const [what, args] of [['static', state.static && ['delete', '--name', state.static.name, '--force']], ['push', state.push && did[0]?.endsWith('removed') && ['delete', '--name', state.push.name, '--force']]]) {
    if (!args) continue;
    try { run(args); did.push(`${what}: removed`); delete state[what]; save(state); } catch (e) { did.push(`${what}: FAILED ${hide(e.stderr || e.message).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300)}`); }
  }
  console.log(did.join('\n') || 'nothing is there');
  process.exit(did.every((d) => d.endsWith('removed')) ? 0 : 1);
}
console.error('usage: check.mjs static | push | delete'); process.exit(2);
