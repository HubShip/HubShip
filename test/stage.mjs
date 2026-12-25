// A place for a client's own tests to talk to, when those tests are not written in JavaScript (the Arduino
// library is tested with pytest). It starts the product, signs in as the owner, and then does what it is told,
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
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { install, passkey, stopAll } from './local.mjs';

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
  const { site } = await import('../owner/site.mjs');
  const { build } = await import('../release/build.mjs');
  const { newKeys, signReleases } = await import('../release/sign.mjs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const work = join(root, '.check', process.env.STAGE_NAME === 'second' ? 'stage-second' : 'stage'); // two at once: one of them is the second
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true, mode: 0o700 });
  const keys = newKeys(), releases = join(work, 'releases');
  build('0.1.0', { kind: 'feature', out: releases });
  signReleases(releases, keys.privatePem);
  const shelf = createServer((req, res) => { res.setHeader('Connection', 'close'); try { res.end(readFileSync(join(releases, req.url))); } catch { res.writeHead(404).end(); } });
  await new Promise((r) => shelf.listen(0, '127.0.0.1', r));
  writeFileSync(join(work, 'trusted.json'), JSON.stringify({ releases: `http://127.0.0.1:${shelf.address().port}`, keys: [keys.publicKey] }));
  const s = site(join(work, 'site'), join(work, 'trusted.json'));
  cleanUp = async () => {
    try { if (s.load()) await s.remove(); } catch (e) { process.stderr.write(`REMOVE FAILED: the worker is still on the account: ${String(e.stderr || e.message).slice(0, 300)}\n`); process.exitCode = 1; }
    shelf.close();
  };
  try {
    const installed = await s.install();
    const state = s.load(), address = state.address;
    const code = new URL(installed.link).hash.slice('#setup='.length);
    let cookie = '';
    // For a while after a first deploy, an answer may come from a machine that does not have the product yet. It is told
    // by its form: the product answers this door with JSON (or with an export). Then nothing was done, and it is asked again.
    let early = 0;
    call = async (path, body) => {
      for (let i = 0; ; i++) {
        const r = await fetch(`${address}/${state.door}/api/${path}`, body === undefined ? { headers: { Cookie: cookie } } : { method: 'POST', headers: { Cookie: cookie, Origin: address }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) });
        const set = r.headers.get('Set-Cookie');
        if (set) cookie = set.split(';')[0];
        const text = await r.text();
        try { return { status: r.status, data: JSON.parse(text) }; } catch { if (r.ok || i >= 30) return { status: r.status, data: text }; }
        process.stderr.write(`not there yet (${++early}): ${path} ${r.status} ${JSON.stringify(text.slice(0, 40))}\n`);
        await new Promise((x) => setTimeout(x, 1000));
      }
    };
    const key = passkey(new URL(address).hostname);
    const made = await call('passkey/finish', { code, ...key.create((await call('passkey/start', { code })).data, address) }), inside = await call('signin/finish', key.get((await call('signin/start', {})).data, address));
    if (inside.status !== 200) throw new Error(`could not sign in: ${JSON.stringify([made, inside])}`);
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
