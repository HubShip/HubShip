// The end of stage 1, on a real Cloudflare account: install the product, update it three times, let one broken
// release roll back by itself, and see that a connected device and the data live through all of it.
// It uses the wrangler login of this machine, puts ONE worker under a random name on the account, and removes
// it at the end. A few hundred requests in all.
//
//   node tools/account-check.mjs --account          (about ten minutes)
//
// The "distributor" is a folder on this machine, served on 127.0.0.1: the updater runs here and can read it;
// the product on Cloudflare cannot, so its own "what is new" stays empty in this check.
// Addresses and keys are never printed. The record is .check/account/run.jsonl (not in git).
import { cpSync, appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Device } from '../clients/js/device.js';
import { site } from '../owner/site.mjs';
import { build } from '../release/build.mjs';
import { newKeys, signReleases } from '../release/sign.mjs';
import { passkey, sleep } from '../test/local.mjs';

if (!process.argv.includes('--account')) { console.error('This deploys to the Cloudflare account this machine is logged in to. Run it with --account.'); process.exit(2); }

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = join(root, '.check', 'account');
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true, mode: 0o700 });
const releases = join(work, 'releases'), record = join(work, 'run.jsonl');
const started = Date.now();
let address = null;
const hide = (v) => JSON.parse(JSON.stringify(v ?? null).replaceAll(address ?? '\u0000', '<address>').replace(/[\w-]+\.[\w-]+\.workers\.dev/g, '<address>'));
const note = (what, detail) => {
  const line = { at: new Date().toISOString(), since: Math.round((Date.now() - started) / 100) / 10, what, ...hide(detail) };
  appendFileSync(record, JSON.stringify(line) + '\n');
  console.log(`${String(line.since).padStart(6)}s  ${what}  ${JSON.stringify(hide(detail) ?? {})}`);
};
const timed = async (fn) => { const t = Date.now(); const out = await fn(); return [out, Math.round((Date.now() - t) / 100) / 10]; };

// ---- the distributor, on this machine ----
const keys = newKeys();
const broken = join(work, 'core-broken');
function release(version, kind, { bad = false } = {}) {
  if (bad) {
    cpSync(join(root, 'core'), broken, { recursive: true, filter: (f) => !f.includes('.wrangler') });
    const file = join(broken, 'src', 'index.js'), text = readFileSync(file, 'utf8');
    const well = 'return Response.json(await home().status()';
    if (!text.includes(well)) throw new Error('cannot make the broken release');
    writeFileSync(file, text.replace(well, "throw new Error('broken on purpose'); return Response.json(await home().status()"));
  }
  build(version, { kind, out: releases, ...(bad ? { core: broken } : {}) });
  signReleases(releases, keys.privatePem);
}
const host = createServer((req, res) => { res.setHeader('Connection', 'close'); try { res.end(readFileSync(join(releases, req.url))); } catch { res.writeHead(404).end(); } });
await new Promise((r) => host.listen(8799, '127.0.0.1', r));
writeFileSync(join(work, 'trusted.json'), JSON.stringify({ releases: 'http://127.0.0.1:8799', keys: [keys.publicKey] }));
const s = site(join(work, 'site'), join(work, 'trusted.json'));

let ws = null;
try {
  // ---- install ----
  release('0.1.0', 'feature');
  const [installed, installTook] = await timed(() => s.install());
  const state = s.load();
  address = state.address;
  const code = new URL(installed.link).hash.slice('#setup='.length);
  const status = async () => { try { const r = await fetch(`${address}/${state.updater}`); return r.ok ? (await r.json()).version : `status ${r.status}`; } catch (e) { return `no answer (${e.cause?.code ?? e.message})`; } };
  // Right after a first deploy, some of Cloudflare's machines still answer with their own "nothing here yet"
  // page, also after others have answered well. Go on only when the product has answered three times in a row.
  for (let good = 0, i = 0; good < 3 && i < 60; i++) { good = (await status()) === installed.installed ? good + 1 : 0; if (good < 3) await sleep(1000); }
  note('installed', { version: installed.installed, tookSeconds: installTook, nameLooksRandom: /^w-[0-9a-f]{20}$/.test(state.name) });

  // ---- from outside ----
  const plain = async (url, init) => { try { const r = await fetch(url, { redirect: 'manual', ...init }); return `${r.status} ${(await r.text()).slice(0, 20).trim()}`; } catch (e) { return `no answer (${e.cause?.code ?? e.message})`; } };
  note('from outside', {
    root: await plain(`${address}/`), guess: await plain(`${address}/admin`), wrongDoor: await plain(`${address}/${'A'.repeat(43)}/`),
    plainHttp: await plain(`${address.replace('https:', 'http:')}/${state.door}/`), door: (await plain(`${address}/${state.door}/`)).slice(0, 3),
  });

  // ---- the owner and a device ----
  let cookie = '';
  const api = async (path, body) => {
    const r = await fetch(`${address}/${state.door}/api/${path}`, body === undefined ? { headers: { Cookie: cookie } } : { method: 'POST', headers: { Cookie: cookie, Origin: address }, body: JSON.stringify(body) });
    const set = r.headers.get('Set-Cookie');
    if (set) cookie = set.split(';')[0];
    const text = await r.text();
    try { return { status: r.status, ...JSON.parse(text) }; } catch { return { status: r.status, text }; }
  };
  const key = passkey(new URL(address).hostname);
  const made = await api('passkey/finish', { code, ...key.create(await api('passkey/start', { code }), address) });
  const again = await api('passkey/start', { code });
  const signedIn = await api('signin/finish', key.get(await api('signin/start', {}), address));
  note('owner', { firstPasskey: made.status, codeAgain: again.status, signIn: signedIn.status });
  const MAIN = 'namespaces/main/', device = await api(`${MAIN}devices`, { name: 'account check' });
  await api(`${MAIN}desired`, { to: device.id, set: { every: 10 } });
  // In the first seconds after a first deploy, an answer may still come from a machine that does not have the
  // whole of it yet ("not found", or Cloudflare's own page). Ask again for a while, and note how often it happened.
  let posted = null, early = 0;
  for (let i = 0; i < 30 && !posted; i++) {
    const r = await fetch(`${address}/${device.key}`, { method: 'POST', body: JSON.stringify({ state: { fw: '1' } }) });
    const text = await r.text();
    try { posted = JSON.parse(text); } catch { early++; await sleep(1000); }
  }
  if (!posted) throw new Error('the device key was not taken in 30 s');
  if (early) note('answers from a machine that was not ready', { times: early, deviceAdded: device.status });
  note('device, now and then', { added: device.status, answer: Object.keys(posted) });

  // A device that stays connected through everything that follows: the library, a value every ten seconds. Every one of
  // them has to be there at the end, once.
  const line = { closed: [], opened: 0 }, sent = [];
  class Watched extends WebSocket { constructor(u) { super(u); this.addEventListener('open', () => line.opened++); this.addEventListener('close', (e) => line.closed.push({ since: Math.round((Date.now() - started) / 1000), code: e.code })); } }
  ws = new Device(`${address.replace('https:', 'wss:')}/${device.key}`, { WebSocket: Watched }).onMeasure(() => { sent.push(1000 + sent.length); return { temp: sent.at(-1) }; });
  ws.start();

  // ---- updates ----
  const step = async (label, expect) => {
    const [out, took] = await timed(() => s.update());
    note(label, { ...out, tookSeconds: took, answersNow: await status(), connectionsOpened: line.opened, closed: line.closed.length });
    if (expect !== undefined && out.installed !== expect) throw new Error(`${label}: expected ${expect}, got ${JSON.stringify(out)}`);
    return out;
  };
  await step('nothing new', null);
  release('0.1.1', 'security');
  await step('update 1: a fix', '0.1.1');
  release('0.1.2', 'security');
  await step('update 2: a fix', '0.1.2');
  release('0.2.0', 'feature');
  await step('a feature release, not approved', null);
  note('owner approves 0.2.0', { status: (await api('settings', { approved: '0.2.0' })).status });
  await step('update 3: the approved release', '0.2.0');

  // ---- a broken release ----
  release('0.2.1', 'security', { bad: true });
  const seen = [];
  const watch = setInterval(async () => { seen.push([Math.round((Date.now() - started) / 1000), await status()]); }, 5000);
  const bad = await step('a broken release');
  await sleep(30_000);
  clearInterval(watch);
  const brokenSeen = seen.filter(([, v]) => v !== '0.2.0');
  note('what the updater key answered meanwhile', { asked: seen.length, notTheOldVersion: brokenSeen.length, firstBad: brokenSeen[0] ?? null, lastBad: brokenSeen.at(-1) ?? null, kinds: [...new Set(seen.map(([, v]) => v))] });
  if (bad.rolledBackTo !== '0.2.0') throw new Error('the broken release was not rolled back');
  const held = await step('the next run does not try it again', null);
  release('0.2.2', 'security');
  await step('the fix after the broken one', '0.2.2');

  // ---- what lived through it ----
  ws.flush(); await sleep(3000); ws.stop(); await sleep(2000);
  const view = await api(`${MAIN}devices/${device.id}`);
  const got = (await api(`${MAIN}datasets/${view.dataset}/points?name=temp`)).points?.map((x) => x[1]);
  const out = await api('export');
  note('after everything', {
    signedInStill: view.status, state: view.state, valuesMeasured: sent.length, valuesThere: got?.length,
    connectionsOpened: line.opened, closed: line.closed, exportLines: out.text?.trim().split('\n').length, log: (await api('state')).log?.map((l) => l.what).slice(0, 12),
    heldWhy: held.why,
  });
  if (JSON.stringify(got) !== JSON.stringify(sent)) throw new Error('values were lost, or came in twice');
  // ---- every passkey lost: a new set-up code ----
  const fresh = await s.code();
  const newCode = new URL(fresh.link).hash.slice('#setup='.length);
  const signedIn2 = cookie; cookie = ''; // a browser that is not signed in
  let opened = 0, tries = 0;
  for (; tries < 30 && opened !== 200; tries++) { opened = (await api('passkey/start', { code: newCode })).status; if (opened !== 200) await sleep(1000); }
  const key2 = passkey(new URL(address).hostname);
  const made2 = await api('passkey/finish', { code: newCode, ...key2.create(await api('passkey/start', { code: newCode }), address) });
  note('a new set-up code', { opens: opened, afterTries: tries, passkeyMade: made2.status, usedAgain: (await api('passkey/start', { code: newCode })).status, oldCode: (await api('passkey/start', { code })).status, devicesStillThere: (cookie = signedIn2, (await api(`${MAIN}devices`)).devices?.length) });
} catch (e) {
  note('stopped', { error: String(e.stderr || e.message).split('\n').filter(Boolean).slice(0, 4).join(' / ').slice(0, 500) });
  process.exitCode = 1;
} finally {
  try { ws?.stop(); } catch { /* not started */ }
  // ---- remove ----
  try {
    if (s.load()) {
      const [gone, took] = await timed(() => s.remove());
      await sleep(5000);
      let after = 'no answer';
      try { after = String((await fetch(`${address}/`)).status); } catch { /* gone */ }
      note('removed', { nameLooksRandom: /^w-[0-9a-f]{20}$/.test(gone.removed), tookSeconds: took, addressAnswers: after });
    }
  } catch (e) { note('REMOVE FAILED: the worker is still on the account', { error: String(e.stderr || e.message).slice(0, 300) }); process.exitCode = 1; }
  host.close();
  rmSync(broken, { recursive: true, force: true });
  setTimeout(() => process.exit(), 500);
}
