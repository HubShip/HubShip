// Makes a random worker name and a random key, once, and keeps them in .check/ (never in git).
// Run as a command it prints the name:  node setup.mjs
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '.check');
const stateFile = join(dir, 'state.json');

export function load() {
  if (!existsSync(stateFile)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') };
    writeFileSync(stateFile, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
    // The form "wrangler deploy --secrets-file" reads.
    writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }) + '\n', { mode: 0o600 });
  }
  return { dir, ...JSON.parse(readFileSync(stateFile, 'utf8')) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(load().name);
