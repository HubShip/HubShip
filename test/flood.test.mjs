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
    const before = await inside(p.ns, 'counts'), seen = new Set();
    for (let i = 0; i < N; i++) seen.add(await one(i));
    const now = await inside(p.ns, 'counts'), each = (k) => Math.round((now[k] - before[k]) / N * 100) / 100;
    out[kind] = { answers: [...seen].join(','), object: each('calls'), read: each('read'), written: each('written') };
  }
  console.log(Object.entries(out).map(([k, v]) => `  ${k}: answers ${v.answers}; to the Object ${v.object}, rows read ${v.read}, rows written ${v.written} (each)`).join('\n'));
  assert.deepEqual(out['nothing (a made-up URL)'], { answers: '404', object: 0, read: 0, written: 0 }, 'the Object is not woken');
  assert.equal(out['a shared URL, a new name, no room left'].written, 0, 'turned away without a row');
  assert.equal(out['a provisioning URL, no room left'].written, 0);
});
