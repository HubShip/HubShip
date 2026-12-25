// Checks the owner's side of an update (thin/update.mjs) against a stand-in distributor on this machine:
// what is installed, and what makes it stop. Nothing is deployed, and no account is needed.
// Run from experiments/: npm run check:05   (a few seconds, plus one wrangler --dry-run)
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newKeys, signReleases } from './release/sign.mjs';
import { update } from './thin/update.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'check-05-'));
const releases = join(work, 'releases');
const DAY = 86_400_000;

// The distributor: four releases, a key kept at hand, a second key for the day keys are changed, and a stranger's key.
const distributor = newKeys();
const nextKey = newKeys();
const stranger = newKeys();
const list = [
  { version: '1.0.0', kind: 'feature' },
  { version: '1.0.1', kind: 'security' },
  { version: '1.0.2', kind: 'security', withdrawn: true }, // a fix that turned out to be broken
  { version: '1.1.0', kind: 'feature' },
  { version: '2.0.0', kind: 'feature', from: '1.1.0' },    // its data can only be carried over from 1.1.0
];
mkdirSync(releases);
writeFileSync(join(releases, 'releases.json'), JSON.stringify(list));
for (const r of list) {
  mkdirSync(join(releases, r.version));
  writeFileSync(join(releases, r.version, 'worker.mjs'), `export default { fetch() { return Response.json({ version: '${r.version}' }); } };\n`);
}
signReleases(releases, distributor.privatePem);

// The release host: serves the folder, and can be told to serve something else for one path.
const swapped = new Map();
const host = createServer((req, res) => {
  try { res.end(swapped.get(req.url) ?? readFileSync(join(releases, req.url))); } catch { res.writeHead(404).end(); }
}).listen(8799, '127.0.0.1');
const trusted = { releases: 'http://127.0.0.1:8799', keys: [distributor.publicKey, nextKey.publicKey] };

/** Runs one update with stand-ins for the deploy, and tells what happened. */
async function attempt(options, { answersAfterDeploy = true } = {}) {
  const did = { written: [], deployed: null, rolledBackTo: null };
  try {
    const outcome = await update({
      trusted, ...options,
      write: async (files) => { did.written = files.map((f) => f.path); did.files = files; },
      deploy: async (version) => { did.deployed = version; },
      healthy: async () => answersAfterDeploy,
      rollBack: async (to) => { did.rolledBackTo = to; },
    });
    return { ...outcome, written: did.written.length, deployed: did.deployed, files: did.files };
  } catch (e) {
    return { stopped: e.message, written: did.written.length, deployed: did.deployed };
  }
}
const brief = ({ files, ...rest }) => rest;

try {
  const result = {};
  result.fixesOnlyWhenNothingIsApproved = brief(await attempt({ current: '1.0.0' }));
  result.nothingToDo = brief(await attempt({ current: '1.0.1' }));
  result.firstInstall = brief(await attempt({ current: null }));
  result.approvedTwoSteps = [brief(await attempt({ current: '1.0.1', approved: '2.0.0' })), brief(await attempt({ current: '1.1.0', approved: '2.0.0' }))];
  result.withdrawnIsNeverInstalled = brief(await attempt({ current: '1.0.1', approved: '1.0.2' }));
  result.olderThanCurrent = brief(await attempt({ current: '1.1.0', approved: '1.0.1' }));
  result.notInTheList = brief(await attempt({ current: '1.0.0', approved: '9.9.9' }));
  result.unhealthyAfterDeploy = brief(await attempt({ current: '1.0.0' }, { answersAfterDeploy: false }));
  // The next run after that rollback. Without the record of it, the same release would be installed again.
  result.nextRunWithoutTheRecord = brief(await attempt({ current: '1.0.0' }));
  result.nextRunWithTheRecord = brief(await attempt({ current: '1.0.0', failedHere: ['1.0.1'] }));
  result.approvedButRolledBackHere = brief(await attempt({ current: '1.0.0', approved: '1.0.1', failedHere: ['1.0.1'] }));

  // The release host is taken over: it changes a file, or the list.
  swapped.set('/1.0.1/worker.mjs', "export default { fetch() { return new Response('taken over'); } };\n");
  result.fileChangedOnTheHost = brief(await attempt({ current: '1.0.0' }));
  swapped.clear();
  swapped.set('/manifest.json', readFileSync(join(releases, 'manifest.json'), 'utf8').replace('"withdrawn": true', '"withdrawn": false'));
  result.listChangedOnTheHost = brief(await attempt({ current: '1.0.1', approved: '1.0.2' }));
  swapped.clear();

  // The host serves a list that was signed long ago (it hides newer fixes), or one signed by somebody else.
  const good = { list: readFileSync(join(releases, 'manifest.json')), sig: readFileSync(join(releases, 'manifest.json.sig')) };
  signReleases(releases, distributor.privatePem, { now: Date.now() - 60 * DAY });
  result.oldList = brief(await attempt({ current: '1.0.0' }));
  signReleases(releases, stranger.privatePem);
  result.signedByAStranger = brief(await attempt({ current: '1.0.0' }));
  signReleases(releases, nextKey.privatePem);
  result.signedByTheSecondTrustedKey = brief(await attempt({ current: '1.0.0' }));
  writeFileSync(join(releases, 'manifest.json'), good.list);
  writeFileSync(join(releases, 'manifest.json.sig'), good.sig);

  // What was checked is what wrangler would upload: put it where the settings point, and let wrangler look at it.
  const site = join(work, 'site');
  cpSync(join(here, 'thin'), site, { recursive: true });
  const ok = await attempt({ current: '1.0.0' });
  mkdirSync(join(site, 'dist'));
  for (const f of ok.files) writeFileSync(join(site, 'dist', f.path), f.bytes);
  const out = execFileSync(join(here, '..', 'node_modules', '.bin', 'wrangler'), ['deploy', '--dry-run', '--outdir', join(work, 'out'), '--tag', ok.installed], { cwd: site, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  result.wranglerDryRun = {
    accepted: /--dry-run: exiting now/.test(out),
    uploadsTheSignedBytes: readFileSync(join(work, 'out', 'worker.mjs')).equals(ok.files[0].bytes),
  };

  // The distributor puts out a newer fix. The release that was rolled back here is still in the list.
  list.push({ version: '1.0.3', kind: 'security' });
  writeFileSync(join(releases, 'releases.json'), JSON.stringify(list));
  mkdirSync(join(releases, '1.0.3'));
  writeFileSync(join(releases, '1.0.3', 'worker.mjs'), "export default { fetch() { return Response.json({ version: '1.0.3' }); } };\n");
  signReleases(releases, distributor.privatePem);
  result.newerFixAfterARollback = brief(await attempt({ current: '1.0.0', failedHere: ['1.0.1'] }));
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  host.close();
  rmSync(work, { recursive: true, force: true });
}
