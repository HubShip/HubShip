// node check.mjs   The five uses, small and in real time, against the one-Object hub, on this machine. Between almost
// every two steps the Object is pushed out of memory (its connections stay), so that nothing may rest on memory.
// CHECK_ACCOUNT=1 node check.mjs   The same on the account: there nobody can push it out, so it waits until the Object has
// really gone to sleep by itself. Whatever a clock has to do comes S times later, after that sleep. Six groups of scenes
// run side by side, each with an Object of its own.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
const WebSocket = createRequire(import.meta.url)('ws');
const shm = `/dev/shm/check-20-${process.pid}`; mkdirSync(shm); process.env.TMPDIR = shm;
const ACCOUNT = process.env.CHECK_ACCOUNT === '1', S = ACCOUNT ? 15 : 1, ONLY = process.env.CHECK_ONLY, GROUPS = ['home', 'field', 'mountain', 'shops', 'factory|one gone', 'a Command'];
if (ACCOUNT && !ONLY) {
  const there = await (await import('./account.mjs')).put('scenes');
  try {
    const all = await Promise.all(GROUPS.map((only, i) => new Promise((ok) => {
      const c = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, CHECK_ONLY: only, CHECK_BASE: `${there.base}/p/scene${i}`, CHECK_OWNER: there.OWNER }, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => { console.log(there.hide(out)); ok(code); });
    })));
    process.exitCode = all.every((c) => c === 0) ? 0 : 1;
  } finally { there.stop(); }
  process.exit();
}
process.on('exit', () => rmSync(shm, { recursive: true, force: true }));
const src = fileURLToPath(new URL('src/', import.meta.url));
const OWNER = process.env.CHECK_OWNER ?? randomBytes(12).toString('hex');
const start = (port = 0) => new Miniflare(convertV4MiniflareOptions({ host: '127.0.0.1', port, name: 'hub', modulesRoot: src, modules: ['index.js', 'place.js', 'judge.js', 'keys.js', 'page.js'].map((f) => ({ type: 'ESModule', path: src + f })), compatibilityDate: '2026-12-01',
  bindings: { SECRET: randomBytes(24).toString('hex'), OWNER }, durableObjects: { PLACE: { className: 'Place', useSQLite: true } } }));
const mf = ACCOUNT ? null : start(), base = ACCOUNT ? process.env.CHECK_BASE : String(await mf.ready).replace(/\/$/, '');
let evicted = 0;
const sleepNow = async () => {
  if (ACCOUNT) { // asking wakes it, and the count says whether it had been asleep
    const n = (await owner('woke')).times;
    for (const s of [12, 20, 30]) { await wait(s * 1000); if ((await owner('woke')).times > n) { evicted++; return; } }
    throw new Error('it did not go to sleep');
  }
  await mf.unsafeEvictDurableObject('hub', 'Place', { name: 'main', webSockets: 'hibernate' }); evicted++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, s = ACCOUNT ? 60 : 20) => { for (const end = Date.now() + s * 1000; Date.now() < end; await wait(100)) if (await f()) return true; return false; };
const json = async (r) => (r.ok ? r.json() : null);
const owner = async (call, a = {}) => json(await fetch(`${base}/o/${OWNER}/do`, { method: 'POST', body: JSON.stringify({ call, ...a }) }));
const post = async (key, msg) => json(await fetch(`${base}/${key}`, { method: 'POST', body: JSON.stringify(msg) }));
const link = (key) => new Promise((ok, no) => {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/${key}`), d = { ws, got: [], desired: null, show: null, commands: [], closed: null };
  ws.on('message', (m) => { const x = JSON.parse(m); d.got.push(x); if (x.desired) d.desired = x.desired; if (x.show) d.show = x.show; if (x.commands) d.commands.push(...x.commands); });
  ws.on('close', (c) => { d.closed = c; }); ws.on('error', no); ws.on('open', () => ok(d));
  d.say = async (m) => { const n = d.got.length; ws.send(JSON.stringify(m)); await until(() => d.got.slice(n).some((x) => 'ack' in x) || d.closed); };
});
const notices = async () => (await owner('look')).log.filter((l) => l.what === 'notice').map((l) => l.text).reverse();
const done = [], test = async (name, f) => { if (ONLY && !new RegExp(`^(${ONLY})`).test(name)) return; const w = (await owner('look')).written; try { await f(); done.push([name, true]); console.log(`ok   ${name}`); } catch (e) { done.push([name, false]); console.log(`NOT  ${name}\n     ${String(e.message).split('\n').slice(0, 6).join('\n     ')}`); } };
const T = () => Date.now() / 1000;

try {
  await test('home: a button lights both lamps, a lamp added later is lit too, and it all outlives the sleep', async () => {
    const b = await owner('add', { name: 'button' }), l1 = await owner('add', { name: 'lamp1', tags: ['light'] });
    await owner('rule', { id: 'press', def: { when: { devices: 'button', on: 'press' }, then: [{ wish: { power: 'on' }, to: '#light' }] } });
    const lamp1 = await link(l1.key), button = await link(b.key);
    await sleepNow();
    await button.say({ events: ['press'] });
    assert.ok(await until(() => lamp1.desired?.power === 'on'));
    await sleepNow();
    const lamp2 = await link((await owner('add', { name: 'lamp2', tags: ['light'] })).key);
    assert.ok(await until(() => lamp2.desired?.power === 'on'), 'the late one');
  });
  await test('home: a remote control by the clock, with no value anywhere', async () => {
    const r = await link((await owner('add', { name: 'remote' })).key), sec = (T() + 2 * S) % 86400;
    await owner('rule', { id: 'morning', def: { when: { daily: sec }, then: [{ command: 'ir', args: 'heater on', to: 'remote' }] } });
    await sleepNow();
    assert.ok(await until(() => r.commands.some((c) => c.args === 'heater on')));
  });
  await test('field: hot for a while, told once by the clock alone, the fan runs; over again, told once', async () => {
    const keys = []; for (const n of [1, 2]) keys.push((await owner('add', { name: `h1-${n}`, tags: ['house1'], routes: { temp: 'house1 temp' } })).key);
    const fan = await link((await owner('add', { name: 'fan1' })).key);
    await owner('rule', { id: 'hot', def: { when: { stores: ['house1 temp'], above: 32, back: 1, hold: 2 * S, calm: S }, then: [{ wish: { fan: 'on' }, to: 'fan1' }, { notify: 'house 1 is hot' }], after: [{ wish: { fan: 'off' }, to: 'fan1' }, { notify: 'house 1 is fine' }] } });
    await post(keys[0], { rows: { temp: [35] } }); await post(keys[1], { rows: { temp: [30] } });
    assert.equal(fan.desired?.fan, undefined);
    await sleepNow(); // nobody says anything more: only the alarm can tell
    assert.ok(await until(() => fan.desired?.fan === 'on'), 'on');
    await post(keys[0], { rows: { temp: [31.5] } }); await sleepNow(); await wait(1500);
    assert.equal(fan.desired.fan, 'on', 'half a degree under the line is not over yet');
    await post(keys[0], { rows: { temp: [29] } }); await sleepNow();
    assert.ok(await until(() => fan.desired.fan === 'off'), 'off');
    assert.deepEqual((await notices()).filter((t) => t.includes('house')), ['house 1 is hot', 'house 1 is fine']);
  });
  await test('field: a broken sensor is replaced; the old key is dead, name, group and record go on', async () => {
    const a = await owner('add', { name: 'soil 3', tags: ['house1'], routes: { soil: 'soil 3' } });
    await post(a.key, { rows: { ago: [120, 60], soil: [40, 41] } });
    const b = await owner('replace', { id: a.id });
    await sleepNow();
    assert.equal(await post(a.key, { rows: { soil: [0] } }), null, 'the old key');
    await post(b.key, { boot: 7, rows: { soil: [42] } });
    assert.deepEqual((await owner('read', { store: 'soil 3', from: T() - 1000, to: T() + 1000 })).map((p) => p[1]), [40, 41, 42]);
  });
  await test('mountain: a relay brings six hours for three children, twice, with a clock 3% slow: all there once, at the right times', async () => {
    const relay = await owner('add', { name: 'relay' });
    for (const n of [1, 2, 3]) await owner('add', { name: `c${n}`, tags: ['child'] });
    const rows = (k) => ({ n: 1, boot: 1, rows: { ago: Array.from({ length: 36 }, (_, i) => (35 - i) * 600), rain: Array.from({ length: 36 }, (_, i) => i * k) } });
    const msg = { from: { c1: rows(1), c2: rows(2), c3: rows(3) } }, t = T();
    await post(relay.key, msg); await sleepNow(); await post(relay.key, msg);
    const got = await owner('read', { store: 'c2.rain', from: t - 7 * 3600, to: t + 60 });
    assert.equal(got.length, 36); assert.ok(got.every(([at, v], i) => v === i * 2 && Math.abs(at - (t - (35 - i) * 600)) < 5), JSON.stringify(got.slice(0, 3)));
    // An old card: twenty days ago, still kept at its time.
    await post(relay.key, { from: { c1: { n: 37, boot: 1, rows: { ago: [20 * 86400], rain: [99] } } } });
    const old = await owner('read', { store: 'c1.rain', from: t - 21 * 86400, to: t - 19 * 86400 });
    assert.equal(old.length, 1);
  });
  await test('shops: all screens change with one row; the one that was away is named, and catches up; the ranking is on all', async () => {
    const s = []; for (const n of [1, 2, 3]) { s.push(await owner('add', { name: `screen${n}`, tags: ['screen', `shop${n}`] })); await owner('add', { name: `counter${n}`, tags: [`shop${n}`], routes: { guests: `guests ${n}` } }).then((c) => { s[n - 1].counter = c.key; }); }
    const on = [await link(s[0].key), await link(s[1].key)];
    await owner('board', { id: 'rank', def: { stores: ['guests 1', 'guests 2', 'guests 3'], how: 'last', gap: S, to: '#screen' } });
    const w = (await owner('look')).written, r = await owner('wish', { scope: '#screen', value: { picture: 'summer' } });
    const cost = (await owner('look')).written - w;
    assert.deepEqual([r.of, r.now], [3, 2]); assert.ok(cost <= 2, `rows ${cost}`);
    for (const d of on) { assert.ok(await until(() => d.desired?.picture === 'summer')); await d.say({ state: { picture: 'summer' } }); }
    assert.deepEqual(await owner('progress', { scope: '#screen' }), { of: 3, same: 2, not: ['screen3'] });
    await sleepNow();
    const late = await link(s[2].key); assert.ok(await until(() => late.desired?.picture === 'summer')); await late.say({ state: { picture: 'summer' } });
    assert.equal((await owner('progress', { scope: '#screen' })).same, 3);
    for (const [i, v] of [[0, 12], [1, 40], [2, 25]]) await post(s[i].counter, { rows: { guests: [v] } });
    await sleepNow();
    assert.ok(await until(() => [...on, late].every((d) => d.show?.[0]?.[0] === 'guests 2' && d.show[2][1] === 12)), JSON.stringify(late.show));
    const both = await owner('wish', { scope: '#screen #shop2', value: { picture: 'opening day' } });
    assert.equal(both.of, 1); assert.ok(await until(() => on[1].desired.picture === 'opening day')); assert.equal(on[0].desired.picture, 'summer');
  });
  await test('shops: two groups that want different things: said at once, with who wins', async () => {
    const r = await owner('wish', { scope: '#shop1', value: { picture: 'sale' } });
    assert.deepEqual(r.clashes.map((c) => [c.device, c.key, c.with, c.wins]), [['screen1', 'picture', '#screen', '#screen']].map((x) => { x[3] = r.clashes[0]?.wins; return x; }));
    assert.ok(['#shop1', '#screen'].includes(r.clashes[0].wins));
  });
  await test('factory: twelve machines join by themselves with one program; values wait in the connection and survive; the total is right', async () => {
    const j = await owner('joinkey', { many: 12, tags: ['machine'], silence: 3 * S }), keys = [];
    for (let i = 0; i < 12; i++) keys.push((await post(j.key, { chip: `aa:${i}`, name: `m${i}` })).key);
    assert.equal(await post(j.key, { chip: 'one more' }), null);
    assert.ok((await post(j.key, { chip: 'aa:3' })).wait, 'one that says it is ours is not let in');
    const m = await Promise.all(keys.map(link)), board = await link((await owner('add', { name: 'wall' })).key);
    await owner('board', { id: 'total', def: { stores: keys.map((_, i) => `m${i}.made`), how: 'last', total: true, gap: S, to: 'wall' } });
    const w = (await owner('look')).written;
    const round = (k) => Promise.all(m.map((d, i) => d.say({ rows: { made: [k * 10 + i] } })));
    for (let k = 1; k <= 3; k++) await round(k);
    const cost = (await owner('look')).written - w; // counted before the sleep: the counter itself is only in memory
    await sleepNow();
    for (let k = 4; k <= 5; k++) await round(k);
    assert.ok(await until(() => board.show?.[0]?.[1] === 12 * 50 + 66), JSON.stringify(board.show));
    assert.equal((await owner('read', { store: 'm4.made', from: T() - 600, to: T() + 60 })).length, 5);
    done.cost = { messages: 36, rows: cost };
    // One stops talking: told, and told again when it is back. The others stay as they are.
    await owner('rule', { id: 'stop', def: { when: { devices: '#machine', on: 'silent,back' }, then: [{ notify: 'a machine stopped' }], after: [{ notify: 'it is back' }] } });
    const beat = setInterval(() => m.forEach((d, i) => { if (i !== 5 && d.closed === null) d.ws.send('{}'); }), 700);
    if (!ACCOUNT) await sleepNow(); // with eleven machines talking it never sleeps by itself
    assert.ok(await until(async () => (await notices()).includes('a machine stopped')), 'stopped');
    await m[5].say({});
    assert.ok(await until(async () => (await notices()).includes('it is back')), 'back');
    clearInterval(beat);
    assert.equal((await notices()).filter((t) => t === 'a machine stopped').length, 1);
    // The line drops: what waited is written.
    m[4].ws.terminate();
    assert.ok(await until(async () => (await owner('look')).devices.find((d) => d.name === 'm4').linked === false));
    assert.equal((await owner('read', { store: 'm4.made', from: T() - 600, to: T() + 60 })).length, 5);
    globalThis.machines = m;
  });
  await test('a Command to a group: who was there gets it once; who came later does not; who has done it is known', async () => {
    const [a, b] = [await owner('add', { name: 'bell1', tags: ['bell'] }), await owner('add', { name: 'bell2', tags: ['bell'] })], one = await link(a.key);
    const c = await owner('command', { scope: '#bell', name: 'ring', ttl: 60 });
    await sleepNow();
    const late = await link((await owner('add', { name: 'bell3', tags: ['bell'] })).key), two = await link(b.key);
    assert.ok(await until(() => one.commands.length === 1 && two.commands.length === 1)); assert.equal(late.commands.length, 0);
    await one.say({ done: [c.id] });
    assert.deepEqual(await owner('progress', { command: c.id }), { of: 2, done: 1, not: ['bell2'] });
  });
  await test('one gone wild is cut off, and the others go on', async () => {
    const bad = await link((await owner('add', { name: 'wild' })).key);
    for (let i = 0; i < 150 && bad.closed === null; i++) bad.ws.send('{}');
    assert.ok(await until(() => bad.closed === 4008), String(bad.closed));
    const n = machines[0].got.length; await machines[0].say({}); assert.ok(machines[0].got.length > n);
  });
  if (!ACCOUNT) await test('any: torn down as it stood, with values only heard: what the device still holds comes again, once', async () => {
    const { key } = await owner('add', { name: 'gauge' }), read = async () => (await owner('read', { store: 'gauge.v', from: T() - 600, to: T() + 60 })).map((p) => p[1]);
    const rows = (from, to, have) => ({ boot: 5, n: from, have, rows: { ago: Array.from({ length: to - from + 1 }, (_, i) => to - from - i), v: Array.from({ length: to - from + 1 }, (_, i) => from + i) } });
    const ask = async (d, m) => { await d.say(m); return d.got.filter((x) => 'ack' in x).at(-1); };
    let d = await link(key);
    assert.deepEqual(await ask(d, rows(1, 3, 1)), { ack: 3, kept: 0 }, 'heard, not yet kept');
    await mf.unsafeEvictDurableObject('hub', 'Place', { name: 'main', webSockets: 'close' });
    assert.ok(await until(() => d.closed !== null)); d = await link(key);
    const forgot = (await read()).length === 0;
    const back = await ask(d, rows(4, 5, 1)); // it goes on as if nothing had happened
    assert.equal(back.ack, forgot ? 0 : 5);
    if (forgot) await ask(d, rows(1, 5, 1));
    assert.deepEqual(await read(), [1, 2, 3, 4, 5]);
    // The same, but the device is full: written at once. And a device that holds nothing: a hole is a hole.
    assert.deepEqual(await ask(d, { ...rows(6, 6, 1), full: true }), { ack: 6, kept: 6 });
    assert.deepEqual(await ask(d, rows(9, 9, 9)), { ack: 9, kept: 6 });
    // The device connects again before the hub knew the old line was dead: what the old one held is there once.
    const e = await link(key); await ask(e, rows(7, 10, 7)); await sleepNow();
    assert.deepEqual(await read(), [1, 2, 3, 4, 5, 6, 9, 10]);
    // And nobody is called silent for it, but one that does not come back is.
    const quick = await owner('add', { name: 'quick', silence: 2 }), away = await owner('add', { name: 'away', silence: 2 }), q = await link(quick.key), w = await link(away.key);
    const beat = setInterval(() => [q, w].forEach((d) => d.closed === null && d.ws.send('{}')), 500);
    await wait(2500);
    await mf.unsafeEvictDurableObject('hub', 'Place', { name: 'main', webSockets: 'close' }); clearInterval(beat);
    await owner('look'); await wait(700);
    const q2 = await link(quick.key), beat2 = setInterval(() => q2.ws.send('{}'), 500);
    const silent = async () => (await owner('look')).log.filter((l) => l.what === 'silent' && ['quick', 'away'].includes(l.device)).map((l) => l.device);
    assert.ok(await until(async () => (await silent()).length > 0)); await wait(1500); clearInterval(beat2);
    assert.deepEqual(await silent(), ['away']);
    console.log(`     (the Object ${forgot ? 'had forgotten them' : 'got to write them down first'})`);
  });
  const look = await owner('look');
  console.log(`\n${ACCOUNT ? 'slept' : 'pushed out of memory'} ${evicted} times; ${look.devices.length} devices${done.cost ? `; 36 messages with values wrote ${done.cost.rows} rows` : ''}; ${look.bytes} bytes`);
  if (!ONLY) writeFileSync(new URL('result.json', import.meta.url), JSON.stringify({ checks: Object.fromEntries(done), evicted, cost: done.cost }, null, 1));
} finally { await mf?.dispose(); }
process.exit(done.every(([, ok]) => ok) ? 0 : 1);
