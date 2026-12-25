// Check 26: can whoever hands out the hub place it for a person who has nothing but a browser?
// This script plays the handing-out side. With plain HTTP calls only (no wrangler, no login) it
//   1. asks Cloudflare for a temporary account (a puzzle has to be solved first; Cloudflare's terms are accepted),
//   2. puts a hub-like worker there (an entrance, an Object with SQLite, a page, a key),
//   3. looks whether it works, and what else the temporary account's key may do.
// What the person would get is the "claim" link: opened within 60 minutes, it moves the worker into their own account.
//   node check.mjs place      does 1 to 3 (ONE temporary account)
//   node check.mjs hub        puts the real product (core/, built as a release is built) into the same temporary account
//   node check.mjs puzzle     how long would the puzzle take in a person's browser? (no account, nothing is sent)
//   node check.mjs look       is it still there?
//   node check.mjs remove     takes the worker away (the account itself goes by itself after 60 minutes)
// The account's key, the claim link, the address and the worker's key stay in .check/ (never in git), unprinted.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, '.check'), stateFile = join(dir, 'state.json');
const API = 'https://api.cloudflare.com/client/v4';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
const save = (s) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); };
const mode = process.argv[2];
let state = load();
const hide = (t) => { let s = String(t); for (const v of [state?.token, state?.claim, state?.key, state?.account, state?.subdomain, state?.hub?.door, state?.hub?.updater].filter(Boolean)) s = s.replaceAll(v, '<hidden>'); return s.replace(/https?:\/\/\S+/g, '<address>').replace(/[0-9a-f]{32}/g, '<id>'); };
// What an answer looks like, without what is in it.
const shape = (x) => (x && typeof x === 'object' ? (Array.isArray(x) ? [x.length, shape(x[0])] : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v && typeof v === 'object' ? shape(v) : typeof v]))) : typeof x);
const timed = async (what, f) => { const t = Date.now(); const r = await f(); return { what, ms: Date.now() - t, ...r }; };
const call = async (path, init = {}, key = state?.token) => {
  const r = await fetch(API + path, { ...init, headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...init.headers } });
  let body = null; try { body = await r.json(); } catch { /* no JSON */ }
  return { status: r.status, ok: r.ok && body?.success !== false, result: body?.result, errors: (body?.errors ?? []).map((e) => `${e.code}: ${hide(e.message)}`.slice(0, 160)) };
};

if (mode === 'place') {
  if (state) throw new Error('.check/ already holds a temporary account: this check makes only one');
  const out = { steps: [] }, step = async (what, f) => { const r = await timed(what, f); out.steps.push(r); console.error(`${what}: ${r.ok === false ? 'FAILED' : 'ok'} ${r.ms} ms`); if (r.ok === false) { console.log(hide(JSON.stringify(out, null, 1))); process.exit(1); } return r; };

  // 1. The puzzle. Cloudflare gives a seed; the answer is a chain of SHA-256, k steps of g hashes each.
  let puzzle;
  await step('ask for the puzzle', async () => { const r = await call('/provisioning/previews/challenge', { method: 'POST', body: '{}' }, null); puzzle = r.result; return { ok: r.ok, status: r.status, k: puzzle?.k, g: puzzle?.g }; });
  let solution;
  await step('solve the puzzle', async () => {
    let h = createHash('sha256').update(Buffer.from(puzzle.seed, 'base64url')).digest();
    const points = [h];
    for (let j = 0; j < puzzle.k; j++) { for (let i = 0; i < puzzle.g; i++) h = createHash('sha256').update(h).digest(); points.push(h); }
    solution = { checkpoints: Buffer.concat(points).toString('base64') };
    return { hashes: puzzle.k * puzzle.g, answerBytes: solution.checkpoints.length };
  });
  // 2. The temporary account. Sending this accepts Cloudflare's terms of service and privacy policy.
  await step('make the temporary account', async () => {
    const r = await call('/provisioning/previews', { method: 'POST', body: JSON.stringify({ termsOfService: 'https://www.cloudflare.com/terms/', privacyPolicy: 'https://www.cloudflare.com/privacypolicy/', acceptTermsOfService: 'yes', challengeToken: puzzle.challengeToken, solution }) }, null);
    const a = r.result;
    if (r.ok && a?.account?.apiToken) { state = { account: a.account.id, accountName: a.account.name, token: a.account.apiToken, accountExpiresAt: a.account.expiresAt, claim: a.claim?.url, claimExpiresAt: a.claim?.expiresAt, name: `hub-${randomBytes(6).toString('hex')}`, key: randomBytes(32).toString('hex') }; save(state); }
    return { ok: r.ok && !!state, status: r.status, errors: r.errors, answer: shape(a), accountLivesMinutes: a?.account?.expiresAt ? Math.round((Date.parse(a.account.expiresAt) - Date.now()) / 60000) : null, claimLivesMinutes: a?.claim?.expiresAt ? Math.round((Date.parse(a.claim.expiresAt) - Date.now()) / 60000) : null, claimLinkGoesTo: a?.claim?.url ? new URL(a.claim.url).origin + new URL(a.claim.url).pathname : null };
  });
  const acct = `/accounts/${state.account}`;
  await step('the key of the temporary account', async () => { const [a, u] = [await call(`${acct}/tokens/verify`), await call('/user/tokens/verify')]; return { asAccountKey: a.status, asUserKey: u.status, says: shape(a.result ?? u.result) }; });

  // 3. The hub-like worker of check 25: an entrance, one Object with SQLite, one page. Plain HTTP calls.
  const code = readFileSync(join(here, '..', '25-standard', 'src', 'index.js')), page = readFileSync(join(here, '..', '25-standard', 'public', 'board', 'index.html'));
  const pageHash = createHash('sha256').update(page).digest('hex').slice(0, 32);
  let filesKey;
  await step('send the page (a file)', async () => {
    const session = await call(`${acct}/workers/scripts/${state.name}/assets-upload-session`, { method: 'POST', body: JSON.stringify({ manifest: { '/board/index.html': { hash: pageHash, size: page.length } } }) });
    if (!session.ok) return { ok: false, status: session.status, errors: session.errors };
    filesKey = session.result.jwt;
    for (const bucket of session.result.buckets ?? []) {
      const form = new FormData();
      for (const hash of bucket) form.append(hash, new File([page.toString('base64')], hash, { type: 'text/html' }));
      const up = await call(`/accounts/${state.account}/workers/assets/upload?base64=true`, { method: 'POST', body: form }, session.result.jwt);
      if (!up.ok) return { ok: false, status: up.status, errors: up.errors };
      if (up.result?.jwt) filesKey = up.result.jwt;
    }
    return { ok: true, buckets: session.result.buckets?.length ?? 0 };
  });
  await step('put the worker (entrance, Object with SQLite, key)', async () => {
    const form = new FormData();
    form.set('metadata', new Blob([JSON.stringify({ main_module: 'index.js', compatibility_date: '2026-12-01',
      bindings: [{ type: 'durable_object_namespace', name: 'PLACE', class_name: 'Place' }, { type: 'secret_text', name: 'CHECK_KEY', text: state.key }],
      migrations: { new_tag: 'v1', new_sqlite_classes: ['Place'] }, assets: { jwt: filesKey, config: {} } })], { type: 'application/json' }));
    form.set('index.js', new File([code], 'index.js', { type: 'application/javascript+module' }));
    const r = await call(`${acct}/workers/scripts/${state.name}`, { method: 'PUT', body: form });
    return { ok: r.ok, status: r.status, errors: r.errors };
  });
  await step('give it an address', async () => {
    const on = await call(`${acct}/workers/scripts/${state.name}/subdomain`, { method: 'POST', body: JSON.stringify({ enabled: true, previews_enabled: false }) });
    const sub = await call(`${acct}/workers/subdomain`);
    if (sub.result?.subdomain) { state.subdomain = sub.result.subdomain; state.address = `https://${state.name}.${state.subdomain}.workers.dev`; save(state); }
    return { ok: on.ok && !!state.address, statusOn: on.status, statusName: sub.status, errors: [...on.errors, ...sub.errors], addressNameWasThereAlready: !!sub.result?.subdomain };
  });
  const auth = { Authorization: `Bearer ${state.key}` };
  await step('wait until it answers', async () => {
    let tries = 0, strange = 0;
    for (; tries < 120; tries++) { try { const r = await fetch(`${state.address}/screens`, { headers: auth }); if (r.status === 200 && (await r.text()).includes('screens')) break; strange++; } catch { strange++; } await sleep(1000); }
    return { ok: tries < 120, askedTimes: tries + 1, answersBeforeItWorked: strange };
  });
  await step('does it work', async () => {
    const nowH = Math.floor(Date.now() / 3_600_000), today = Math.floor(nowH / 24);
    const pageNoKey = (await fetch(`${state.address}/board/`)).status, valuesNoKey = (await fetch(`${state.address}/d/day?d=${today}`)).status;
    const seeded = await fetch(`${state.address}/seed`, { method: 'POST', headers: auth, body: JSON.stringify({ name: 's0', from: nowH - 2, hours: 3, raw: true }) }).then((r) => r.json());
    const read = await fetch(`${state.address}/d/day?d=${today}&series=1`, { headers: auth });
    const connect = (path) => new Promise((ok, no) => { const ws = new WebSocket(`${state.address.replace(/^http/, 'ws')}${path}?key=${state.key}`), got = []; ws.onmessage = (m) => got.push(m.data); ws.onopen = () => ok({ ws, got }); ws.onerror = () => no(new Error('no connection')); });
    const screen = await connect('/live'), device = await connect('/device');
    for (let i = 0; i < 3; i++) { device.ws.send(JSON.stringify({ n: 's0', v: 20 + i })); await sleep(500); }
    await sleep(1000); screen.ws.close(); device.ws.close();
    return { ok: pageNoKey === 200 && valuesNoKey === 404 && seeded.written === 3 && read.status === 200 && screen.got.length === 3, pageWithoutKey: pageNoKey, valuesWithoutKey: valuesNoKey, rowsWritten: seeded.written, rowsRead: Number(read.headers.get('x-rows-read')), valuesSentToAnOpenScreen: screen.got.length };
  });
  // 4. What else may the temporary account's key do? Only asking; nothing is made.
  await step('what else the key may do (asking only)', async () => {
    const tries = { 'list the workers': `${acct}/workers/scripts`, 'list the Git repositories (Artifacts)': `${acct}/artifacts/namespaces/default/repos`, 'see the build limits (Workers Builds)': `${acct}/builds/account/limits`, 'list the key-value namespaces': `${acct}/storage/kv/namespaces`, 'read the account': acct };
    const got = {};
    for (const [what, path] of Object.entries(tries)) { const r = await call(path); got[what] = `${r.status}${r.errors[0] ? ` (${r.errors[0]})` : ''}`; }
    return { got };
  });
  writeFileSync(join(dir, `result-${randomBytes(2).toString('hex')}.json`), hide(JSON.stringify(out, null, 1)));
  console.log(hide(JSON.stringify(out, null, 1)));
  process.exit(0);
}
if (mode === 'puzzle') {
  // The puzzle of the same size as Cloudflare gave (k steps of g hashes), with a seed made here. Nothing leaves this computer.
  const k = 1000, g = 2000, seed = randomBytes(32);
  const node = (hashOnce) => { const t = Date.now(); let h = hashOnce(seed); const points = [h]; for (let j = 0; j < k; j++) { for (let i = 0; i < g; i++) h = hashOnce(h); points.push(h); } return { ms: Date.now() - t, answer: createHash('sha256').update(Buffer.concat(points)).digest('hex') }; };
  const { hash: quick } = await import('node:crypto');
  const slow = node((b) => createHash('sha256').update(b).digest()), fast = quick ? node((b) => quick('sha256', b, 'buffer')) : null;
  // In a browser: SHA-256 written in plain JavaScript (the browser's own crypto.subtle answers only through a promise, one hash at a time).
  const inPage = async ({ seed, k, g, part }) => {
    const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    const w = new Uint32Array(64), s = new Uint32Array(8);
    // One hash of exactly 32 bytes (8 words in, 8 words out): one block, with the padding written in.
    const once = (x) => {
      for (let i = 0; i < 8; i++) w[i] = x[i];
      w[8] = 0x80000000; for (let i = 9; i < 15; i++) w[i] = 0; w[15] = 256;
      for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ (a >>> 3)) + w[i - 7] + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ (b >>> 10))) | 0; }
      let a = 0x6a09e667, b = 0xbb67ae85, c = 0x3c6ef372, d = 0xa54ff53a, e = 0x510e527f, f = 0x9b05688c, h2 = 0x1f83d9ab, h = 0x5be0cd19;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & h2)) + K[i] + w[i]) | 0;
        const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = h2; h2 = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      x[0] = (0x6a09e667 + a) | 0; x[1] = (0xbb67ae85 + b) | 0; x[2] = (0x3c6ef372 + c) | 0; x[3] = (0xa54ff53a + d) | 0; x[4] = (0x510e527f + e) | 0; x[5] = (0x9b05688c + f) | 0; x[6] = (0x1f83d9ab + h2) | 0; x[7] = (0x5be0cd19 + h) | 0;
    };
    const bytes = Uint8Array.from(seed), view = new DataView(bytes.buffer), points = new Uint8Array(32 * (k + 1)), out = new DataView(points.buffer);
    for (let i = 0; i < 8; i++) s[i] = view.getUint32(i * 4);
    const t = performance.now();
    once(s); for (let i = 0; i < 8; i++) out.setUint32(i * 4, s[i]);
    for (let j = 0; j < k; j++) { for (let i = 0; i < g; i++) once(s); for (let i = 0; i < 8; i++) out.setUint32((j + 1) * 32 + i * 4, s[i]); }
    const plainMs = performance.now() - t;
    const answer = [...new Uint8Array(await crypto.subtle.digest('SHA-256', points))].map((b) => b.toString(16).padStart(2, '0')).join('');
    // The browser's own crypto.subtle, a part of the chain only (it is slow), then counted up.
    const t2 = performance.now(); let h = bytes.buffer;
    for (let i = 0; i < part; i++) h = await crypto.subtle.digest('SHA-256', h);
    return { plainMs: Math.round(plainMs), answer, ownMsForAll: Math.round((performance.now() - t2) * (k * g / part)) };
  };
  const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const out = { hashes: k * g, node: { oneObjectPerHashMs: slow.ms, quickMs: fast?.ms ?? null }, browser: {} };
  try {
    const page = await browser.newPage();
    await page.route('https://puzzle.test/', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>puzzle</title>' }));
    await page.goto('https://puzzle.test/');
    const cdp = await page.context().newCDPSession(page);
    for (const [what, rate] of [['thisComputer', 1], ['sixTimesSlower', 6]]) {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      const r = await page.evaluate(inPage, { seed: [...seed], k, g, part: 20000 });
      out.browser[what] = { plainJavaScriptMs: r.plainMs, sameAnswerAsNode: r.answer === slow.answer, browsersOwnCryptoMsCountedUp: r.ownMsForAll };
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify(out, null, 1));
  process.exit(Object.values(out.browser).every((x) => x.sameAnswerAsNode) ? 0 : 1);
}
if (mode === 'hub') {
  // The real product, as the owner's installer (owner/site.mjs) places it, but with HTTP calls instead of wrangler:
  // one file, two Objects with SQLite, five secrets, two plain values. No files, no timers: the product has none.
  if (!state) throw new Error('nothing was placed from here');
  if (state.hub) throw new Error('the product was already placed');
  const { build } = await import(join(here, '..', '..', 'release', 'build.mjs'));
  const version = '0.0.1', out = join(dir, 'release');
  const folder = build(version, { out });
  const worker = readFileSync(join(folder, 'worker.mjs')), settings = JSON.parse(readFileSync(join(folder, 'wrangler.json'), 'utf8'));
  const rnd = () => randomBytes(32).toString('base64url'), hash = (x) => createHash('sha256').update(x).digest('hex');
  const hub = { name: `w-${randomBytes(10).toString('hex')}`, door: rnd(), updater: rnd(), code: rnd() };
  state.hub = hub; save(state);
  const out2 = { workerBytes: worker.length, steps: [] }, acct = `/accounts/${state.account}`;
  const secret = (name, text) => ({ type: 'secret_text', name, text }), plain = (name, text) => ({ type: 'plain_text', name, text });
  const form = new FormData();
  form.set('metadata', new Blob([JSON.stringify({ main_module: 'worker.mjs', compatibility_date: settings.compatibility_date,
    bindings: [...settings.durable_objects.bindings.map((b) => ({ type: 'durable_object_namespace', name: b.name, class_name: b.class_name })),
      secret('DOOR_HASH', hash(hub.door)), secret('UPDATER_HASH', hash(hub.updater)), secret('SETUP_HASH', hash(hub.code)), secret('MINT_KEY', rnd()), secret('SEAL_KEY', rnd()),
      plain('RELEASES', 'http://127.0.0.1:8799'), plain('TRUSTED', '')],
    migrations: { new_tag: settings.migrations.at(-1).tag, new_sqlite_classes: settings.migrations.flatMap((m) => m.new_sqlite_classes ?? []) },
    annotations: { 'workers/tag': version, 'workers/message': `release ${version}` } })], { type: 'application/json' }));
  form.set('worker.mjs', new File([worker], 'worker.mjs', { type: 'application/javascript+module' }));
  out2.steps.push(await timed('put the product', async () => { const r = await call(`${acct}/workers/scripts/${hub.name}`, { method: 'PUT', body: form }); return { ok: r.ok, status: r.status, errors: r.errors }; }));
  out2.steps.push(await timed('give it an address', async () => { const r = await call(`${acct}/workers/scripts/${hub.name}/subdomain`, { method: 'POST', body: JSON.stringify({ enabled: true, previews_enabled: false }) }); return { ok: r.ok, status: r.status, errors: r.errors }; }));
  hub.address = `https://${hub.name}.${state.subdomain}.workers.dev`; save(state);
  // The same question the installer asks: does the updater's door answer with this version, and say it is well, 8 times in a row?
  out2.steps.push(await timed('wait until it says it is well, 8 times in a row', async () => {
    let well = 0, asked = 0;
    for (; asked < 60 && well < 8; asked++) { let body = null; try { body = await (await fetch(`${hub.address}/${hub.updater}`)).json(); } catch { /* not yet */ } well = body?.version === version && body.ok === true ? well + 1 : 0; await sleep(1000); }
    return { ok: well >= 8, asked };
  }));
  out2.steps.push(await timed('the first screen and a wrong door', async () => {
    const first = await fetch(`${hub.address}/${hub.door}/`), wrong = await fetch(`${hub.address}/${rnd()}/`), top = await fetch(`${hub.address}/`);
    return { ok: first.status === 200 && wrong.status === 404, firstScreen: first.status, firstScreenIs: first.headers.get('content-type'), firstScreenBytes: (await first.text()).length, wrongDoor: wrong.status, top: top.status };
  }));
  writeFileSync(join(dir, `result-hub-${randomBytes(2).toString('hex')}.json`), hide(JSON.stringify(out2, null, 1)));
  console.log(hide(JSON.stringify(out2, null, 1)));
  process.exit(out2.steps.every((x) => x.ok) ? 0 : 1);
}
if (mode === 'look') {
  if (!state) throw new Error('nothing was placed from here');
  const minutes = (t) => (t ? Math.round((Date.parse(t) - Date.now()) / 60000) : null);
  const worker = await fetch(`${state.address}/screens`, { headers: { Authorization: `Bearer ${state.key}` } }).then((r) => r.status, (e) => `no answer (${e.cause?.code ?? e.message})`);
  const product = state.hub?.address ? await fetch(`${state.hub.address}/${state.hub.updater}`).then((r) => r.status, (e) => `no answer (${e.cause?.code ?? e.message})`) : 'not placed';
  const account = await call(`/accounts/${state.account}/workers/scripts`);
  console.log(hide(JSON.stringify({ minutesLeftForTheAccount: minutes(state.accountExpiresAt), minutesLeftToClaim: minutes(state.claimExpiresAt), workerAnswers: worker, productAnswers: product, accountKeyStillWorks: account.status, workersInTheAccount: account.result?.length ?? null, errors: account.errors }, null, 1)));
  process.exit(0);
}
if (mode === 'remove') {
  if (!state) throw new Error('nothing was placed from here');
  const gone = {};
  for (const [what, name] of [['worker', state.name], ['product', state.hub?.name]]) { if (!name) continue; const r = await call(`/accounts/${state.account}/workers/scripts/${name}?force=true`, { method: 'DELETE' }); gone[what] = r.ok ? 'removed' : `not removed: ${r.status} ${r.errors[0] ?? ''}`; }
  console.log(hide(JSON.stringify(gone)));
  process.exit(Object.values(gone).every((x) => x === 'removed') ? 0 : 1);
}
console.error('usage: check.mjs place | hub | puzzle | look | remove'); process.exit(2);
