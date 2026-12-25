// Runs the product on this machine, to look at it and try the shape of things. Nothing goes to Cloudflare.
//
//   npm run demo            starts it and prints the link to open (the first time: the link that makes a passkey)
//   npm run demo -- --new   throws the demo's data away first
//
// Open the link in a browser on this machine. Passkeys work on http://localhost.
// The demo keeps its doors and its data in .demo/ (never in git).
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, '.demo'), stateFile = join(dir, 'state.json');
const PORT = Number(process.env.DEMO_PORT ?? 8787);
const key = () => randomBytes(32).toString('base64url');
const hash = (s) => createHash('sha256').update(s).digest('hex');

if (process.argv.includes('--new')) rmSync(dir, { recursive: true, force: true });
const first = !existsSync(stateFile);
if (first) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(stateFile, JSON.stringify({ door: key(), updater: key(), code: key(), mint: key(), seal: key() }) + '\n', { mode: 0o600 });
}
const s = JSON.parse(readFileSync(stateFile, 'utf8'));
const vars = { DOOR_HASH: hash(s.door), UPDATER_HASH: hash(s.updater), SETUP_HASH: hash(s.code), MINT_KEY: s.mint, SEAL_KEY: s.seal, LOCAL: '1' };
const child = spawn(process.execPath, [join(root, 'node_modules/.bin/wrangler'), 'dev', '--port', String(PORT), '--persist-to', join(dir, 'store'),
  ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])],
{ cwd: join(root, 'core'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'ignore', 'inherit'] });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill('SIGTERM'));
child.on('exit', (code) => process.exit(code ?? 0));

const base = `http://localhost:${PORT}`;
for (let i = 0; i < 120; i++) {
  try { if ((await fetch(`${base}/${s.updater}`)).ok) break; } catch { /* not up yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const state = await (await fetch(`${base}/${s.door}/api/state`)).json();
console.log(state.hasPasskey ? '\nThe screen:' : '\nOpen this once to make the first passkey:');
console.log(`  ${base}/${s.door}/${state.hasPasskey ? '' : `#setup=${s.code}`}`);
console.log('\nA stand-in device:  node tools/device.mjs <the address shown when you add a device>');
console.log('Stop with Ctrl+C.\n');
