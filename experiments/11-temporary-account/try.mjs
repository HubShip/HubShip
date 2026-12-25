// Check 11. Puts the small worker of check 10 on a temporary Cloudflare account, without logging in,
// and looks at what a first-time user would get: how long it takes, what works, which commands accept it.
//
//   node 11-temporary-account/try.mjs --accept-terms
//
// --accept-terms   "wrangler deploy --temporary" accepts Cloudflare's Terms of Service and Privacy Policy
//                  for whoever runs it. This script does not do that unless it is said on purpose.
//
// A saved wrangler login is neither used nor changed: wrangler gets its own empty config folder and runs
// from a folder outside this project (so the project's cached account is not touched either).
// The claim URL lets anyone take the account. It is never printed; it stays in <folder>/deploy-1.out (mode 600).
// Cloudflare deletes the account and everything in it after 60 minutes unless someone claims it.
//
//   TEMP11_DIR=<folder>   use this folder again (the same temporary account, while it lasts)
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.argv.includes('--accept-terms')) {
  console.error('This accepts Cloudflare\'s Terms of Service (https://www.cloudflare.com/terms/) and Privacy Policy\n(https://www.cloudflare.com/privacypolicy/) for you. Run it again with --accept-terms if you do.');
  process.exit(2);
}

const WebSocket = createRequire(import.meta.url)('ws');
const here = dirname(fileURLToPath(import.meta.url));
const wrangler = join(here, '..', 'node_modules', '.bin', 'wrangler');
const dir = process.env.TEMP11_DIR ?? mkdtempSync(join(tmpdir(), 'check11-'));
const app = join(dir, 'app');
chmodSync(dir, 0o700);
mkdirSync(join(app, 'src'), { recursive: true });
mkdirSync(join(dir, 'config'), { recursive: true });
copyFileSync(join(here, '..', '10-live-update', 'src', 'index.js'), join(app, 'src', 'index.js'));
writeFileSync(join(app, 'wrangler.jsonc'), readFileSync(join(here, '..', '10-live-update', 'wrangler.jsonc'), 'utf8').replace('check-10-live-update', 'check-11-temporary'));
if (!existsSync(join(dir, 'state.json'))) {
  const state = { name: `check-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') };
  writeFileSync(join(dir, 'state.json'), JSON.stringify(state), { mode: 0o600 });
  writeFileSync(join(app, 'secrets.json'), JSON.stringify({ CHECK_KEY: state.key }), { mode: 0o600 });
}
const state = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'));

// No credentials from the environment either.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLOUDFLARE_|CF_|WRANGLER_)/.test(k)));
Object.assign(env, { XDG_CONFIG_HOME: join(dir, 'config'), WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', NO_COLOR: '1', FORCE_COLOR: '0' });
const hide = (text) => String(text)
  .replace(/claimToken=[\w.%-]+/g, 'claimToken=<hidden>')
  .replace(/[a-z0-9-]+\.workers\.dev/g, '<address>')
  .replace(/(Account:\s+)[^(\n]+/g, '$1<name> ')
  .replace(/\b[0-9a-f]{32}\b/g, '<id>')
  .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, '<uuid>');
const say = (what, entry) => console.log(JSON.stringify({ at: new Date().toISOString(), what, ...entry }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let runs = 0;
function run(args, { keep } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [wrangler, ...args], { cwd: app, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 240_000);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (keep) writeFileSync(join(dir, `${keep}-${++runs}.out`), out, { mode: 0o600 });
      resolve({ code, out, seconds: Math.round((Date.now() - started) / 100) / 10 });
    });
  });
}
const lines = (out, pattern) => hide(out).split('\n').map((l) => l.trim()).filter((l) => pattern.test(l)).slice(0, 4);

async function look(base, path, headers) {
  try {
    const r = await fetch(base + path, { headers, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    const t = await r.text();
    return `${r.status} ${hide(/<title>([^<]*)<\/title>/.exec(t)?.[1] ?? t.replace(/\s+/g, ' ').slice(0, 90))}`;
  } catch (e) { return `failed ${e.cause?.code ?? e.name}`; }
}
function socket(base, headers) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/dev-${Date.now().toString(36)}`, { headers });
    const timer = setTimeout(() => { ws.terminate(); resolve('timeout'); }, 15_000);
    const done = (v) => { clearTimeout(timer); resolve(v); };
    ws.on('open', () => ws.send(JSON.stringify({ n: 1 })));
    ws.on('message', (d) => { ws.close(1000); done(`answered ${String(d).slice(0, 60)}`); });
    ws.on('unexpected-response', (q, r) => done(`refused ${r.statusCode}`));
    ws.on('error', (e) => done(`error ${e.code ?? hide(e.message)}`));
  });
}
async function probe(base, label) {
  const auth = { Authorization: `Bearer ${state.key}` };
  say(label, {
    withKey: await look(base, '/version', auth),
    withoutKey: await look(base, '/version', {}),
    object: await look(base, `/ask?o=o-${Date.now().toString(36)}`, auth),
    webSocket: await socket(base, auth),
    plainHttp: await look(base.replace(/^https:/, 'http:'), '/version', auth),
  });
}

say('folder', { dir });
const who = await run(['whoami']);
say('whoami', { lines: lines(who.out, /authenticated|logged in|temporary/i) });
if (/You are logged in/.test(who.out)) { say('stop', { why: 'wrangler found a login in the separate config folder; this must not happen' }); process.exit(1); }

const plain = await run(['deploy', '--name', state.name, '--secrets-file', 'secrets.json', '--define', 'VERSION:"t0"']);
say('deploy without --temporary', { code: plain.code, seconds: plain.seconds, lines: lines(plain.out, /temporary|CLOUDFLARE_API_TOKEN/) });

const first = await run(['deploy', '--temporary', '--name', state.name, '--secrets-file', 'secrets.json', '--define', 'VERSION:"t1"'], { keep: 'deploy' });
say('deploy --temporary', { code: first.code, seconds: first.seconds, lines: lines(first.out, /Terms|proof|Account:|Claim within|Uploaded|Deployed|ERROR/) });
if (first.code !== 0) { say('stop', { why: 'the temporary deployment failed', tail: hide(first.out).replace(/\s+/g, ' ').slice(-400) }); process.exit(1); }
const base = /https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/.exec(first.out)?.[0];
const account = /Account:\s+(.+?)\s+\((created|reused)\)/.exec(first.out);
writeFileSync(join(dir, 'address'), `${base}\n`, { mode: 0o600 });
say('names', {
  account: account ? `${account[1].replace(/[a-z]/g, 'a').replace(/[A-Z]/g, 'A').replace(/[0-9]/g, '9')} (${account[2]})` : null,
  subdomain: base?.split('.')[1].replace(/[a-z]/g, 'a').replace(/[0-9]/g, '9'),
});

await probe(base, 'right after');
await sleep(60_000);
await probe(base, 'one minute later');

const second = await run(['deploy', '--temporary', '--name', state.name, '--secrets-file', 'secrets.json', '--define', 'VERSION:"t2"'], { keep: 'deploy' });
say('deploy again', { code: second.code, seconds: second.seconds, lines: lines(second.out, /Account:|Claim within|ERROR/) });
for (const command of [['deployments', 'list'], ['versions', 'list'], ['secret', 'list']]) {
  const r = await run([...command, '--temporary', '--name', state.name]);
  say(`wrangler ${command.join(' ')} --temporary`, { code: r.code, lines: lines(r.out, /Account:|Created|Version|ERROR|Unknown|name/) });
}
say('done', { claim: `the claim URL is in ${join(dir, 'deploy-1.out')}; anyone who has it can take the account`, delete: 'not claimed: Cloudflare deletes it after 60 minutes' });
