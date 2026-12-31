// A place for a client's own tests to talk to, when those tests are not written in JavaScript (the Arduino
// library is tested with pytest). It starts the product, gets in as the owner, and then does what it is told,
// one line of JSON in, one line out:
//
//   node test/stage.mjs local      the product on this machine, reachable from this machine only
//   node test/stage.mjs lan        the same, reachable from the local network too (for a real board; no TLS)
//   node test/stage.mjs account    one worker on the Cloudflare account this machine is logged in to, removed at the end
//
//   → {"ready":true,"http":"http://…","ws":"ws://…"}
//   ← {"path":"devices","body":{"name":"x"}}        (no body: a GET)
//   → {"status":200,"data":{…}}
//   ← {"path":"files?name=x","bytes":"<base64>"}    (a file, as it is)
//
// It ends, and cleans up, when its input is closed.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { install, stopAll } from './local.mjs';

const mode = process.argv[2] ?? 'local';
const say = (x) => process.stdout.write(JSON.stringify(x) + '\n');
let call, ready, cleanUp = async () => stopAll();

if (mode === 'local' || mode === 'lan') {
  const port = Number(process.env.STAGE_PORT ?? 8895);
  const a = await install(port, {}, mode === 'lan' ? { ip: '0.0.0.0' } : {});
  await a.owner();
  call = async (path, body) => { const r = await a.call(path, body, { raw: Buffer.isBuffer(body) }); return { status: r.status, data: r.data }; };
  let host = '127.0.0.1';
  if (mode === 'lan') {
    host = Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address;
    if (!host) throw new Error('this machine has no address on a local network');
  }
  ready = { http: `http://${host}:${port}`, ws: `ws://${host}:${port}` };
} else if (mode === 'account') {
  // Deployed as an owner would: straight from this repository, with the settings file at its top, under a random name.
  // Nobody signs in: whoever has the address of the screen can do everything, and only this program has it.
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const work = join(root, '.check', process.env.STAGE_NAME === 'second' ? 'stage-second' : 'stage'); // two at once: one of them is the second
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true, mode: 0o700 });
  const name = `w-${randomBytes(10).toString('hex')}`;
  writeFileSync(join(work, 'name'), name + '\n', { mode: 0o600 }); // if this program is cut short, the worker to remove is this one
  const wrangler = (...args) => execFileSync(join(root, 'node_modules', '.bin', 'wrangler'), [...args, '--config', join(root, 'wrangler.jsonc'), '--name', name],
    { cwd: root, encoding: 'utf8', env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let deployed = false;
  cleanUp = async () => {
    try { if (deployed) wrangler('delete'); rmSync(work, { recursive: true, force: true }); } catch (e) { process.stderr.write(`REMOVE FAILED: the worker is still on the account: ${String(e.stderr || e.message).slice(0, 300)}\n`); process.exitCode = 1; }
  };
  try {
    const out = wrangler('deploy');
    deployed = true;
    const address = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
    if (!address) throw new Error('deployed, but wrangler did not say at which address');
    // For a while after a first deploy, an answer may come from a machine that does not have the product yet.
    let door = null, early = 0;
    for (let i = 0; !door; i++) {
      const r = await fetch(`${address}/`, { redirect: 'manual' }).catch(() => null);
      door = r?.status === 302 ? /^\/([\w-]{43})\/$/.exec(new URL(r.headers.get('Location'), address).pathname)?.[1] : null;
      if (!door) { if (i >= 60) throw new Error(`the product does not show its door: ${r?.status}`); await new Promise((x) => setTimeout(x, 1000)); }
    }
    // The product answers this door with JSON (or with an export). Anything else: nothing was done yet, and it is asked again.
    call = async (path, body) => {
      for (let i = 0; ; i++) {
        const r = await fetch(`${address}/${door}/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { Origin: address }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) });
        const text = await r.text();
        try { return { status: r.status, data: JSON.parse(text) }; } catch { if (r.ok || i >= 30) return { status: r.status, data: text }; }
        process.stderr.write(`not there yet (${++early}): ${path} ${r.status} ${JSON.stringify(text.slice(0, 40))}\n`);
        await new Promise((x) => setTimeout(x, 1000));
      }
    };
    const opened = await call('state'); // the screen has been opened: from now on "/" shows nothing
    if (opened.status !== 200 || opened.data.open !== true) throw new Error(`could not get in: ${opened.status}`);
    ready = { http: address, ws: address.replace('https:', 'wss:') };
  } catch (e) { await cleanUp(); throw e; }
} else throw new Error('local, lan or account');

let ending = false;
const end = async () => { if (ending) return; ending = true; await cleanUp(); setTimeout(() => process.exit(), 300); };
process.on('SIGTERM', end);
process.on('SIGINT', end);
say({ ready: true, ...ready });
for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue;
  try { const { path, body, bytes } = JSON.parse(line); say(await call(path, bytes === undefined ? body : Buffer.from(bytes, 'base64'))); } catch (e) { say({ status: 0, data: String(e.message) }); }
}
await end();
