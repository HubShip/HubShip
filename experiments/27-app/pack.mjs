// Packs app.mjs and Node itself into one file that starts without Node or npm on the computer.
//   NODE_FOR_APP=<path to an official Node binary, 22 or newer> node pack.mjs
// The Node that a Linux distribution ships is often a small starter for a shared library: that one cannot be used.
// Take the binary from nodejs.org (check it against SHASUMS256.txt). The result is .check/build/hubship-app.
// For another system, the same steps with that system's Node binary; macOS wants the result signed again.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '.check', 'build'), node = process.env.NODE_FOR_APP;
if (!node) { console.error('set NODE_FOR_APP to an official Node binary'); process.exit(2); }
const marker = /NODE_SEA_FUSE_[0-9a-f]{32}/.exec(readFileSync(node).toString('latin1'))?.[0];
if (!marker) { console.error('this Node binary cannot carry a program inside (no marker in it)'); process.exit(2); }
mkdirSync(out, { recursive: true });
const run = (cmd, args) => execFileSync(cmd, args, { cwd: out, stdio: ['ignore', 'pipe', 'pipe'] });
run(join(here, '..', '..', 'node_modules', '.bin', 'esbuild'), [join(here, 'app.mjs'), '--bundle', '--platform=node', '--format=cjs', '--outfile=app.cjs', '--log-level=warning']);
writeFileSync(join(out, 'sea.json'), JSON.stringify({ main: 'app.cjs', output: 'app.blob', disableExperimentalSEAWarning: true }));
run(node, ['--experimental-sea-config', 'sea.json']);
copyFileSync(node, join(out, 'hubship-app'));
run('npx', ['--yes', 'postject', 'hubship-app', 'NODE_SEA_BLOB', 'app.blob', '--sentinel-fuse', marker]);
console.log(JSON.stringify({ programBytes: statSync(join(out, 'app.cjs')).size, nodeBytes: statSync(node).size, appBytes: statSync(join(out, 'hubship-app')).size }));
