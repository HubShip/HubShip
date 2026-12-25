// Fills the owner's repository on the account (an Artifacts repository) and pushes it. Run by whoever is logged
// in to Cloudflare, after the repository exists:
//
//   node account/push.mjs 1     the first release only (1.0.0)
//   node account/push.mjs 2     a fix appears (1.0.1)
//   node account/push.mjs 3     a broken release appears (1.0.2 answers with the wrong number)
//   node account/push.mjs 4     a newer fix appears (1.0.3); the broken release is still in the list
//
// The repository gets settings and the small update step: no source of the product. The releases/ folder in it
// stands in for the distributor's host (see build.mjs). The signing key is made once and kept in .check/.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newKeys, publicOf, signReleases } from '../release/sign.mjs';
import { load } from '../setup.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const stage = Number(process.argv[2]);
if (![1, 2, 3, 4].includes(stage)) { console.error('usage: node account/push.mjs 1|2|3|4'); process.exit(2); }
const state = load();
const repo = JSON.parse(readFileSync(join(state.dir, 'repo-create.json'), 'utf8')); // what "wrangler artifacts repos create --json" printed
const keyFile = join(state.dir, 'distributor.pem');
if (!existsSync(keyFile)) writeFileSync(keyFile, newKeys().privatePem, { mode: 0o600 });
const privatePem = readFileSync(keyFile, 'utf8');

const work = mkdtempSync(join(tmpdir(), 'check-05-repo-'));
try {
  cpSync(join(here, '..', 'thin', 'update.mjs'), join(work, 'update.mjs'));
  cpSync(join(here, 'build.mjs'), join(work, 'build.mjs'));
  writeFileSync(join(work, 'package.json'), JSON.stringify({ name: state.name, private: true, type: 'module' }, null, 2) + '\n');
  writeFileSync(join(work, 'trusted.json'), JSON.stringify({ releases: 'http://127.0.0.1:8799', keys: [publicOf(privatePem)] }, null, 2) + '\n');
  writeFileSync(join(work, '.gitignore'), 'dist/\nnode_modules/\n.wrangler/\n');
  // The same settings as thin/wrangler.jsonc, with the real name, which must match the worker the build belongs to.
  writeFileSync(join(work, 'wrangler.jsonc'), JSON.stringify({ name: state.name, main: 'dist/worker.mjs', compatibility_date: '2026-12-01', send_metrics: false, no_bundle: true, workers_dev: true, preview_urls: false }, null, 2) + '\n');
  const list = [{ version: '1.0.0', kind: 'feature' }, { version: '1.0.1', kind: 'security' }, { version: '1.0.2', kind: 'security' }, { version: '1.0.3', kind: 'security' }].slice(0, stage);
  mkdirSync(join(work, 'releases'));
  writeFileSync(join(work, 'releases', 'releases.json'), JSON.stringify(list));
  for (const r of list) {
    mkdirSync(join(work, 'releases', r.version));
    const answers = r.version === '1.0.2' ? 'broken' : r.version; // the broken release says the wrong number
    writeFileSync(join(work, 'releases', r.version, 'worker.mjs'), `export default { fetch() { return Response.json({ version: '${answers}' }); } };\n`);
  }
  signReleases(join(work, 'releases'), privatePem);

  // ONLY_WRITE=<folder>: write the files there and stop, to try build.mjs on this machine without pushing.
  if (process.env.ONLY_WRITE) { cpSync(work, process.env.ONLY_WRITE, { recursive: true }); console.log(`written to ${process.env.ONLY_WRITE}`); process.exit(0); }

  // The token goes to git through the environment, so it never appears in a command line.
  const git = (args, extra = {}) => execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...extra } });
  const withToken = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: `Authorization: Bearer ${repo.token}` };
  git(['init', '-q', '-b', 'main']);
  git(['add', '-A']);
  git(['-c', 'user.name=check', '-c', 'user.email=check@example.com', 'commit', '-q', '-m', `stage ${stage}: releases ${list.map((r) => r.version).join(', ')}`]);
  // Each stage is a fresh history of one commit, so the push replaces what is there.
  const hide = (text) => String(text).replaceAll(repo.token, '<token>').replace(/[0-9a-f]{32}/g, '<account>');
  try {
    const out = execFileSync('git', ['push', '--force', repo.remote, 'HEAD:main'], { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...withToken } });
    console.log(JSON.stringify({ pushed: `stage ${stage}`, files: git(['ls-files']).trim().split('\n'), git: hide(out).trim() }, null, 2));
  } catch (e) {
    console.error(hide(e.stderr || e.message));
    process.exitCode = 1;
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
