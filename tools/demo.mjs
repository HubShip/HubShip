// Runs the product on this machine, to look at it and try the shape of things. Nothing goes to Cloudflare.
//
//   npm run demo            starts it and prints the console URL to open
//   npm run demo -- --new   throws the demo's data away first
//
// The demo keeps its data and its console URL in .demo/ (never in git).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dir = join(root, '.demo'), kept = join(dir, 'console-url');
const PORT = Number(process.env.DEMO_PORT ?? 8787), base = `http://localhost:${PORT}`;
if (process.argv.includes('--new')) rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true, mode: 0o700 });
const child = spawn(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', String(PORT), '--persist-to', join(dir, 'store'), '--var', 'LOCAL:1'],
  { cwd: join(root, 'core'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'ignore', 'inherit'] });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill('SIGTERM'));
child.on('exit', (code) => process.exit(code ?? 0));

let first;
for (const end = Date.now() + 60_000; ; await new Promise((r) => setTimeout(r, 300))) {
  first = await fetch(`${base}/console/`, { redirect: 'manual' }).catch(() => null);
  if (first) break;
  if (Date.now() > end) { console.error('It did not start.'); child.kill('SIGTERM'); process.exit(1); }
}
// Its path leads to the console until it has been opened once. After that, only who has the URL gets in.
if (/^\/console\//.test(first.headers.get('Location') ?? '')) writeFileSync(kept, first.headers.get('Location') + '\n', { mode: 0o600 });
if (!existsSync(kept)) { console.error('The console URL of this demo is not known any more. Start anew: npm run demo -- --new'); child.kill('SIGTERM'); process.exit(1); }
console.log(`\nThe console:\n  ${base}${readFileSync(kept, 'utf8').trim()}`);
console.log('\nA pretend device:  node tools/device.mjs <the connection URL, shown under "Connections">');
console.log('Stop with Ctrl+C.\n');
