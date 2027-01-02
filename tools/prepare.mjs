// The step before a deploy (the build command at Cloudflare, "npm run build"; on one's own machine, "npm run deploy" does it).
// Nothing has to be typed in.
//
// Why: Cloudflare starts the Worker only for the paths it is told, and answers every other one with a file, which costs nothing.
// So the URLs of a HubShip begin with a path that only this HubShip has, and a stranger cannot make the Worker start. The
// repository cannot hold these paths, because everybody would have the same. They are made here.
//
// There are four, one for each use, and each is a variable of the Worker. If one of them gets out, the others stay as they are.
//   CONSOLE_PATH   the console          DEVICE_PATH    connecting, sending, devices and their files
//   API_PATH       API keys             WEBHOOK_PATH   Webhooks
//
// What is deployed now is read first: a path that is there is used again, and one that is missing is made at random. So a path is
// changed by taking its variable away from the Worker at Cloudflare and deploying again (or: npm run deploy -- --new device). Every
// URL that begins with it changes.
// If what is deployed cannot be read, this stops: making new ones would change every URL of a HubShip that is in use.
//
// It writes the settings that are deployed, .wrangler/deploy/, which "wrangler deploy" follows: those of wrangler.jsonc, with the paths.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, '.wrangler', 'deploy');
export const PATHS = { console: 'CONSOLE_PATH', device: 'DEVICE_PATH', api: 'API_PATH', webhook: 'WEBHOOK_PATH' };
const isPath = (p) => typeof p === 'string' && /^\/[\w-]{20,64}\/$/.test(p);
const settings = () => JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8').replace(/("(?:[^"\\]|\\.)*")|\/\/.*/g, '$1').replace(/,(\s*[}\]])/g, '$1'));

/** The variables of the Worker as it is deployed now; {} when there is none yet. Throws when it cannot be told. */
function deployed(name) {
  const wrangler = (...args) => JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), ...args, '--name', name, '--json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180_000, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } }));
  let now; try { now = wrangler('deployments', 'status'); } catch (e) { if (/\[code: 10007\]/.test(`${e.stderr}${e.stdout}`)) return {}; throw e; }
  const [version] = (now.versions ?? []).sort((a, b) => b.percentage - a.percentage); if (!version) return {};
  return Object.fromEntries(wrangler('versions', 'view', version.version_id).resources.bindings.filter((b) => b.type === 'plain_text').map((b) => [b.name, b.text]));
}

/** Writes the settings to deploy. { name, renew: uses that get a new path, now: the variables deployed now (asked of Cloudflare if left out) } -> { paths, made: the uses with a new path } */
export function prepare({ name, renew = [], now } = {}) {
  const base = settings(), paths = {}, made = [];
  name ??= process.env.WRANGLER_CI_OVERRIDE_NAME ?? base.name; // the name chosen at Cloudflare
  rmSync(out, { recursive: true, force: true }); // what an earlier run left must not steer the questions
  now ??= deployed(name);
  for (const [use, variable] of Object.entries(PATHS)) { if (!isPath(now[variable]) || renew.includes(use)) made.push(use); paths[variable] = made.includes(use) ? `/${randomBytes(15).toString('base64url')}/` : now[variable]; }
  const { build, ...rest } = base; // build: what stops a deploy without this step
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'wrangler.json'), JSON.stringify({
    ...rest, name, main: join(root, base.main), vars: { ...base.vars, ...paths },
    assets: { ...base.assets, directory: join(root, base.assets.directory), run_worker_first: Object.values(paths).map((p) => p + '*') },
  }, null, 2));
  writeFileSync(join(out, 'config.json'), JSON.stringify({ configPath: './wrangler.json' }));
  return { paths, made };
}
/** Why it could not be told, in the words of Wrangler. */
export const why = (e) => `${e.stderr || e.stdout || e.message}`.replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter((l) => l.trim()).slice(0, 8).join('\n');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const say = (...words) => console.log('HubShip:', ...words);
  if (process.argv.includes('--guard')) { console.error('HubShip: stopped. Deploy with "npm run deploy". At Cloudflare, the build command has to be "npm run build". Without that step, every URL would stop working.'); process.exit(1); }
  try {
    const { paths, made } = prepare();
    say(made.length === 4 ? 'paths made for the first time' : made.length ? `new paths for: ${made.join(', ')}. Every URL that begins with them changes` : 'the paths stay as they are');
    if (made.includes('console')) say(`the console is at ${paths.CONSOLE_PATH} after the address of this Worker (the variable CONSOLE_PATH)`);
  } catch (e) { console.error(`HubShip: stopped, and nothing was changed. What is deployed now could not be read, and new paths would change every URL. Try again.\n${why(e)}`); process.exit(1); }
}
