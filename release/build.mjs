// The distributor's side: builds one release of the product into a folder of releases.
//
//   node release/build.mjs <version> [feature|security] [--from <version>] [--out <releases folder>]
//
// A release is two files: worker.mjs (the whole product, one file) and wrangler.json (the settings that belong
// to exactly this code: its Objects and their migrations). Both are in the signed list, so the owner's updater
// deploys them as they are; nothing is built again on the owner's side.
// After building, sign the list:  node release/sign.mjs sign <releases folder> <private key file>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function build(version, { kind = 'feature', from, out = join(root, 'release', 'out'), core = join(root, 'core') } = {}) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`not a version: ${version}`);
  if (!['feature', 'security'].includes(kind)) throw new Error(`not a kind of release: ${kind}`);
  const folder = join(out, version);
  if (existsSync(folder)) throw new Error(`${version} is already built: a release is never changed, make a new one`);
  const listFile = join(out, 'releases.json');
  const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : [];

  const work = mkdtempSync(join(tmpdir(), 'build-'));
  try {
    execFileSync(join(root, 'node_modules', '.bin', 'wrangler'), ['deploy', '--dry-run', '--outdir', work, '--define', `__VERSION__:${JSON.stringify(version)}`],
      { cwd: core, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });
    const worker = readFileSync(join(work, 'index.js'), 'utf8').replace(/\n\/\/# sourceMappingURL=.*\n?$/, '\n');
    // The settings of the release come from the ones the product is developed with, minus what is only for that.
    const dev = JSON.parse(readFileSync(join(core, 'wrangler.jsonc'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'));
    const settings = {
      main: 'worker.mjs',
      no_bundle: true, // upload worker.mjs as it is: the bytes that run are the bytes that were signed
      compatibility_date: dev.compatibility_date,
      send_metrics: false,
      workers_dev: true,
      preview_urls: false, // a second address would be a second way to be found
      durable_objects: dev.durable_objects,
      migrations: dev.migrations,
    };
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'worker.mjs'), worker);
    writeFileSync(join(folder, 'wrangler.json'), JSON.stringify(settings, null, 2) + '\n');
  } finally { rmSync(work, { recursive: true, force: true }); }
  list.push({ version, kind, ...(from ? { from } : {}) });
  writeFileSync(listFile, JSON.stringify(list, null, 2) + '\n');
  return folder;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const from = flag('--from'), out = flag('--out');
  const [version, kind] = args;
  if (!version) { console.error('usage: build.mjs <version> [feature|security] [--from <version>] [--out <releases folder>]'); process.exit(2); }
  console.log(build(version, { kind, from, ...(out ? { out: resolve(out) } : {}) }));
}
