// npm run deploy -- [--name <name of the Worker>] [--new console|device|api|webhook]
// Deploys HubShip from one's own machine. --new: this use gets a new path (prepare.mjs); every URL that begins with it changes.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { out, PATHS, prepare, root, why } from './prepare.mjs';

const stop = (text) => { console.error(`HubShip: ${text}`); process.exit(1); };
let given; try { given = parseArgs({ options: { name: { type: 'string' }, new: { type: 'string', multiple: true, default: [] } } }).values; } catch (e) { stop(`${e.message}\nAfter "npm run deploy", "--" has to come before these: npm run deploy -- --name my-home. Where the shell takes it away (PowerShell): node tools/deploy.mjs --name my-home`); }
for (const use of given.new) if (!PATHS[use]) stop(`--new takes one of: ${Object.keys(PATHS).join(', ')}`);
let made; try { made = prepare({ name: given.name, renew: given.new }); } catch (e) { stop(`stopped, and nothing was changed. What is deployed now could not be read. Not logged in yet? npx wrangler login\n${why(e)}`); }
const kept = mkdtempSync(join(tmpdir(), 'hubship-')), told = join(kept, 'told');
const r = spawnSync(process.execPath, [join(root, 'node_modules/wrangler/bin/wrangler.js'), 'deploy'], { cwd: root, stdio: 'inherit', env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: told } });
let at = ''; try { at = readFileSync(told, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.type === 'deploy')?.targets?.find((t) => t.startsWith('https://')) ?? ''; } catch { /* it did not get that far */ }
rmSync(kept, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); // otherwise Wrangler would follow these settings in other commands too
if (r.status !== 0) process.exit(r.status ?? 1);
if (made.made.includes('console')) console.log(`\nHubShip: open the console and bookmark it:\n  ${at}${made.paths.CONSOLE_PATH}`);
