// The deploy command of the owner's repository, for the check on a real account:  node build.mjs
// It runs where the deploy credentials are (Workers Builds), finds out which release is installed by asking
// Cloudflare, lets update.mjs choose and check the next one, deploys it, and rolls back if it does not answer.
// Along the way it prints what it finds about the place it runs in. It never prints the value of a variable.
//
// For this check the "distributor" is the releases/ folder of the same repository, served on 127.0.0.1 for
// the length of the build. In the real thing the releases come from outside; whether a build can reach
// outside is looked at separately below.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { compare, update } from './update.mjs';

const DRY = process.env.BUILD_DRY === '1'; // on a developer's machine: deploy nothing
const started = Date.now();
const since = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
const say = (what, detail) => console.log(`[check 05] ${since().padStart(7)}  ${what}${detail === undefined ? '' : ': ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const firstLine = (e) => String(e.stderr || e.message).split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' / ').slice(0, 240);
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const wrangler = (...args) => execFileSync('npx', ['--yes', 'wrangler@4.177.0', ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });

// 1. Where am I?
say('node', process.version);
say('variables that are set (names only)', Object.keys(process.env).filter((k) => /^(CLOUDFLARE|CF_|WORKERS_CI|WRANGLER|CI$)/.test(k)).sort().join(' ') || 'none');
for (const url of ['https://developers.cloudflare.com/workers/', 'https://www.rfc-editor.org/rfc/rfc8292.txt']) {
  try { say(`can reach ${new URL(url).host}`, String((await fetch(url, { method: 'HEAD' })).status)); } catch (e) { say(`cannot reach ${new URL(url).host}`, e.cause?.code ?? e.message); }
}

// 2. Which release is installed? Asked from Cloudflare's record of the deployment, not from the product.
function installed() {
  if (DRY) return { tag: process.env.BUILD_CURRENT || null, versionId: null };
  let versionId;
  try { versionId = JSON.parse(wrangler('deployments', 'status', '--json')).versions?.[0]?.version_id; } catch (e) { say('no deployment could be read', firstLine(e)); return { tag: null, versionId: null }; }
  try {
    const version = JSON.parse(wrangler('versions', 'list', '--json')).find((v) => v.id === versionId);
    return { versionId, tag: version?.annotations?.['workers/tag'] ?? null };
  } catch (e) { say('the versions could not be listed', firstLine(e)); return { versionId, tag: null }; }
}
const before = installed();
say('installed now', before.tag ?? 'nothing with a release tag');

// 2b. Which releases were deployed here and then taken back? Also read from Cloudflare's record: in the list of
// deployments, a release that is followed by an older one was rolled back. Nothing is kept in the repository.
function rolledBackHere() {
  if (DRY) return (process.env.BUILD_FAILED || '').split(',').filter(Boolean);
  try {
    const tagOf = new Map(JSON.parse(wrangler('versions', 'list', '--json')).map((v) => [v.id, v.annotations?.['workers/tag']]));
    const deployments = JSON.parse(wrangler('deployments', 'list', '--json')).sort((a, b) => Date.parse(a.created_on) - Date.parse(b.created_on));
    const tags = deployments.map((d) => tagOf.get(d.versions?.[0]?.version_id)).filter((t) => /^\d+\.\d+\.\d+$/.test(t ?? ''));
    say('releases deployed here, oldest first', tags.join(' > ') || 'none');
    const failed = new Set();
    for (let i = 1; i < tags.length; i++) if (compare(tags[i], tags[i - 1]) < 0) failed.add(tags[i - 1]);
    return [...failed];
  } catch (e) { say('the list of deployments could not be read', firstLine(e)); return []; }
}
const failedHere = rolledBackHere();
say('rolled back here before', failedHere.join(', ') || 'nothing');

// 3. The stand-in distributor.
const host = createServer((req, res) => { try { res.end(readFileSync(`releases${req.url}`)); } catch { res.writeHead(404).end(); } }).listen(8799, '127.0.0.1');
const trusted = JSON.parse(readFileSync('trusted.json', 'utf8'));

let address = null;
let outcome;
try {
  outcome = await update({
    trusted,
    current: before.tag,
    failedHere,
    write: async (files) => {
      rmSync('dist', { recursive: true, force: true });
      mkdirSync('dist');
      for (const f of files) writeFileSync(`dist/${f.path}`, f.bytes);
      say('checked and written', files.map((f) => `${f.path} (${f.bytes.length} bytes)`).join(', '));
    },
    deploy: async (version) => {
      const out = wrangler('deploy', '--tag', version, '--message', `release ${version}`, ...(DRY ? ['--dry-run'] : []));
      address = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0] ?? null;
      say(DRY ? 'wrangler looked at it (dry run)' : 'deployed', version);
    },
    // The new version must answer with its own number. A newly deployed worker may take up to two minutes to
    // be everywhere, so this keeps asking for a while before it gives up.
    healthy: async (version) => {
      if (DRY) return true;
      if (!address) { say('no address in the deploy output: cannot ask the new version'); return false; }
      let last = '';
      for (let i = 0; i < 50; i++) {
        try { const r = await fetch(`${address}/`); last = `${r.status} ${(await r.text()).slice(0, 60)}`; if (r.ok && JSON.parse(last.slice(4)).version === version) { say('the new version answers', `after ${i + 1} tries`); return true; } } catch (e) { last = last || String(e.cause?.code ?? e.message); }
        await sleep(3000);
      }
      say('the new version does not answer as it should', last.replace(/https:\/\/[^ ]+/g, '<address>'));
      return false;
    },
    rollBack: async () => {
      if (!before.versionId) { say('nothing to roll back to'); return; }
      try { wrangler('rollback', before.versionId, '--yes', '--message', 'the new release did not answer'); say('rolled back', `to the version that carried ${before.tag}`); } catch (e) { say('the rollback failed', firstLine(e)); }
    },
  });
} catch (e) {
  outcome = { stopped: e.stderr ? firstLine(e) : e.message };
}
host.close();
say('outcome', outcome);
if (!DRY) say('installed afterwards', installed().tag ?? 'nothing with a release tag');
say('done');
// A build that installed nothing new is still a good build. Only a stop (a bad signature, a failed deploy) fails it.
if (outcome.stopped || outcome.rolledBackTo !== undefined) process.exitCode = 1;
