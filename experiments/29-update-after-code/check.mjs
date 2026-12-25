// Check 29: the owner asks for a new set-up code (the way back in when every passkey is lost). That changes a secret,
// and Cloudflare then runs a version of its own making, which does not carry the release's tag. Does the next update
// still know which release is installed?
//
//   node check.mjs     one worker on the account this machine is logged in to, under a random name:
//                      install 0.1.0 → new set-up code → update to 0.1.1
//                      → new set-up code again → a release that is broken (0.1.2): taken back → update once more → remove
//
// It uses the owner's own tool (owner/site.mjs) as it is, and releases built and signed on this machine. The name,
// the keys and the address stay in .check/ (never in git) and are not printed.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { site } from '../../owner/site.mjs';
import { build } from '../../release/build.mjs';
import { newKeys, signReleases } from '../../release/sign.mjs';

const here = dirname(fileURLToPath(import.meta.url)), work = join(here, '.check'), root = join(here, '..', '..');
const hide = (t) => String(t).replace(/https?:\/\/\S+/g, '<address>').replace(/w-[0-9a-f]{20}/g, '<name>').replace(/[0-9a-f]{32}/g, '<id>').replace(/[\w-]{40,}/g, '<key>');
const say = (step, what) => console.log(`${step}: ${hide(typeof what === 'string' ? what : JSON.stringify(what))}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

rmSync(work, { recursive: true, force: true }); mkdirSync(work, { recursive: true, mode: 0o700 });
const keys = newKeys(), releases = join(work, 'releases');
build('0.1.0', { kind: 'feature', out: releases }); signReleases(releases, keys.privatePem);
const shelf = createServer((req, res) => { res.setHeader('Connection', 'close'); try { res.end(readFileSync(join(releases, req.url))); } catch { res.writeHead(404).end(); } });
await new Promise((r) => shelf.listen(0, '127.0.0.1', r));
writeFileSync(join(work, 'trusted.json'), JSON.stringify({ releases: `http://127.0.0.1:${shelf.address().port}`, keys: [keys.publicKey] }));
const s = site(join(work, 'site'), join(work, 'trusted.json'));

/** What Cloudflare's own record says: the deployments in order, each with its version's tag and what made it. */
function record() {
  const state = s.load(), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
  const json = (...args) => JSON.parse(execFileSync(join(root, 'node_modules', '.bin', 'wrangler'), [...args, '--config', 'wrangler.json', '--name', state.name, '--json'], { cwd: join(work, 'site', 'dist'), env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  const of = new Map(json('versions', 'list').map((v) => [v.id, v.annotations ?? {}]));
  return json('deployments', 'list').sort((a, b) => Date.parse(a.created_on) - Date.parse(b.created_on)).map((d) => { const a = of.get(d.versions?.[0]?.version_id) ?? {}; return { tag: a['workers/tag'] ?? null, by: a['workers/triggered_by'] ?? null }; });
}
/** Asks the product itself, through the door of the updater: which version answers. */
const answers = async () => { const state = s.load(); try { return (await (await fetch(`${state.address}/${state.updater}`)).json()).version; } catch { return null; } };
/** Is this set-up code taken? (Nothing is made with it.) */
async function taken(link, tries = 20) {
  const state = s.load(), code = new URL(link).hash.slice('#setup='.length);
  for (let i = 0; i < tries; i++) { const r = await fetch(`${state.address}/${state.door}/api/passkey/start`, { method: 'POST', headers: { Origin: state.address }, body: JSON.stringify({ code }) }); if (r.status === 200) return true; await sleep(1500); }
  return false;
}

let failed = false, cleaned = false;
/** Takes the worker away again. Also when the run is cut short: nothing may stay on the account. */
async function cleanUp() {
  if (cleaned) return; cleaned = true;
  try { if (s.load()) { const r = await s.remove(); say('removed', Boolean(r.removed)); } rmSync(work, { recursive: true, force: true }); }
  catch (e) { console.error('REMOVE FAILED: the worker is still on the account (its name is in .check/site/state.json):', hide(String(e.stderr || e.message).slice(0, 300))); process.exitCode = 1; }
  shelf.close();
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, async () => { await cleanUp(); process.exit(1); });
try {
  const first = await s.install(); say('1 install', { installed: first.installed, answers: await answers() }); say('  Cloudflare\'s record', record());
  say('  the first set-up code is taken', await taken(first.link));
  const again = await s.code(); say('2 new set-up code', { taken: await taken(again.link), oldStillTaken: await taken(first.link, 1) }); say('  Cloudflare\'s record', record());
  build('0.1.1', { kind: 'security', out: releases }); signReleases(releases, keys.privatePem);
  try { const u = await s.update(); say('3 update', { ...u, answers: await answers() }); } catch (e) { failed = true; say('3 update STOPPED', e.message); }
  say('  Cloudflare\'s record', record());
  if (!failed) {
    say('4 the new set-up code is still taken after the update', await taken(again.link));
    const third = await s.code(); say('5 new set-up code again', { taken: await taken(third.link) });
    // A release that is broken: the same files, but its entrance answers everything like a path that does not exist.
    cpSync(join(releases, '0.1.1'), join(releases, '0.1.2'), { recursive: true });
    const good = readFileSync(join(releases, '0.1.2', 'worker.mjs'), 'utf8'), broken = good.replace(/(\w+) as default/, 'broken_entrance as default');
    if (broken === good) throw new Error('the built file does not end as expected: no broken release could be made');
    writeFileSync(join(releases, '0.1.2', 'worker.mjs'), `const broken_entrance = { fetch() { return new Response('not found\\n', { status: 404 }); } };\n${broken}`);
    writeFileSync(join(releases, 'releases.json'), JSON.stringify([...JSON.parse(readFileSync(join(releases, 'releases.json'), 'utf8')), { version: '0.1.2', kind: 'security' }], null, 2) + '\n');
    signReleases(releases, keys.privatePem);
    const u2 = await s.update(); say('6 update to a broken release', { ...u2, answers: await answers() }); say('  Cloudflare\'s record', record());
    say('  the newest set-up code is still taken', await taken(third.link));
    const u3 = await s.update(); say('7 update once more', { ...u3, answers: await answers() });
  }
} catch (e) { failed = true; say('FAILED', String(e.stderr || e.message).split('\n').filter(Boolean).slice(-6).join(' / ')); }
finally { await cleanUp(); }
if (failed) process.exitCode = 1;
