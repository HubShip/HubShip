// A trial (docs/research/methods-by-function.ja.md, chapter 18): what one request costs when someone sends in masses,
// by the kind of URL they hold. Counted here: calls that reach the place's Object, rows read, rows written. The
// request to the Worker itself is one each time, whatever comes of it, and nothing here can stop that one.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { base, inside, mf, open } from './place-stage.mjs';

after(() => mf.dispose());
const N = 200;
const send = async (path, body) => (await fetch(`${base}/${path}`, { method: 'POST', body: JSON.stringify(body) })).status;

test('what one request costs, by what the sender holds', async () => {
  const p = await open(), own = await p.device('own'), named = await p.put('joining', { many: 2, hours: null, mode: 'name' }), register = await p.put('joining', { many: 1, hours: null });
  assert.equal(await send(`${named.key}/first`, { now: { temp: 1 } }), 200); assert.equal(await send(`${named.key}/second`, { now: { temp: 1 } }), 200); // the room is used up
  assert.equal(await send(register.key, { chip: 'aa:0' }), 200);
  const kinds = {
    'nothing (a made-up URL)': (i) => send(`${own.key.slice(0, -4)}${String(i).padStart(4, '0')}`, { now: { temp: i } }),
    'a shared URL, a new name, no room left': (i) => send(`${named.key}/new-${i}`, { now: { temp: i } }),
    'a shared URL, a name that is in, a value each time': (i) => send(`${named.key}/first`, { now: { temp: i } }),
    'a shared URL, a name that is in, nothing to say': () => send(`${named.key}/first`, {}),
    'a device URL, a value each time': (i) => send(own.key, { now: { temp: i } }),
    'a provisioning URL, no room left': (i) => send(register.key, { chip: `bb:${i}` }),
  }, out = {};
  for (const [kind, one] of Object.entries(kinds)) {
    const before = await inside(p.ns, 'counts'), seen = {};
    for (let i = 0; i < N; i++) { const s = await one(i); seen[s] = (seen[s] ?? 0) + 1; }
    const now = await inside(p.ns, 'counts'), taken = seen[200] ?? 0, round = (x) => Math.round(x * 100) / 100;
    out[kind] = { answers: JSON.stringify(seen), object: round((now.calls - before.calls) / N), read: round((now.read - before.read) / N), written: now.written - before.written, forEachTaken: taken ? round((now.written - before.written) / taken) : 0 };
  }
  console.log(Object.entries(out).map(([k, v]) => `  ${k}: answers ${v.answers}; to the Object ${v.object} each, rows read ${v.read} each, rows written ${v.written} in all (${v.forEachTaken} for each that was taken)`).join('\n'));
  assert.deepEqual([out['nothing (a made-up URL)'].object, out['nothing (a made-up URL)'].written], [0, 0], 'the Object is not woken');
  assert.equal(out['a shared URL, a new name, no room left'].written, 0, 'turned away without a row');
  assert.equal(out['a provisioning URL, no room left'].written, 0);
});

test('with a number of messages a day for one device: past it, a request is turned away without a row', async () => {
  const p = await open(), own = await p.device('own'), named = await p.put('joining', { many: 1, hours: null, mode: 'name' });
  await p.put('settings', { cap: 50 }); assert.equal((await p.get('')).cap, 50);
  const run = async (path) => {
    const before = await inside(p.ns, 'counts'), seen = {};
    for (let i = 0; i < N; i++) { if (i === 90) await new Promise((r) => setTimeout(r, 10_500)); const s = await send(path, { now: { temp: i } }); seen[s] = (seen[s] ?? 0) + 1; } // a pause, so that "too fast" is not what turns it away
    const now = await inside(p.ns, 'counts'); return { seen, calls: now.calls - before.calls, written: now.written - before.written };
  };
  const a = await run(own.key), b = await run(`${named.key}/first`);
  console.log(`  a device URL: ${JSON.stringify(a)}\n  a shared URL and a name: ${JSON.stringify(b)}`);
  for (const r of [a, b]) { assert.deepEqual(r.seen, { 200: 50, 429: 150 }); assert.equal(r.calls, N); assert.ok(r.written <= 50 * 2 + 25, String(r.written)); } // two for each that was taken, the word to the people, and the clock set now and then
  const before = await inside(p.ns, 'counts'); for (let i = 0; i < 50; i++) assert.equal(await send(own.key, { now: { temp: i } }), 429);
  assert.equal((await inside(p.ns, 'counts')).written - before.written, 0, 'not one row more');
  assert.equal((await p.log('day used up')).length, 2, 'the people are told once for each');
  // A connection is cut, and connecting again is turned away without a row, too.
  const again = await p.link(own.key).then(() => 'let in', () => 'turned away'); assert.equal(again, 'turned away');
  assert.equal((await inside(p.ns, 'counts')).written - before.written, 0);
  await p.put('settings', { cap: null }); assert.equal(await send(own.key, { now: { temp: 1 } }), 200, 'without the number it goes on');
});
