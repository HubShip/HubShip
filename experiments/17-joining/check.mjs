// node check.mjs   Twenty devices come in by four ways; one breaks; a key leaks. What does the owner have to do, and what can go wrong?
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { mint, Place } from './join.mjs';
const N = 20, names = Array.from({ length: N }, (_, i) => `sensor ${i + 1}`), chips = names.map((_, i) => `aa:bb:cc:00:00:${(i + 16).toString(16)}`), rows = [];
const say = (way, row) => { rows.push({ way, ...row }); console.log(`  ${way.padEnd(34)}${Object.entries(row).map(([k, v]) => `${k}: ${v}`).join('   ')}`); };

console.log(`${N} devices with the same job`);
{ const p = new Place(), keys = names.map((n) => p.add(n)); assert.ok(keys.every((k) => p.speaks(k))); say('one by one', { 'steps for the owner': p.steps, 'different programs to write': N, 'if one leaks': 'that one device' }); }
{ const p = new Place(), keys = p.addMany(names).map((x) => x[1]); assert.ok(keys.every((k) => p.speaks(k))); say('a list of names', { 'steps for the owner': p.steps, 'different programs to write': N, 'if one leaks': 'that one device' }); }
for (const ask of [false, true]) {
  const p = new Place(), j = p.joinKey({ many: N, hours: 24, ask, tags: ['house1'] });
  const keys = chips.map((c) => p.join(j, c).key);
  if (ask) { assert.ok(keys.every((k) => !p.speaks(k))); p.approve([...p.devices.keys()]); }
  assert.ok(keys.every((k) => p.speaks(k))); assert.equal(new Set(keys).size, N);
  assert.ok(p.join(j, 'ff:ff').no, 'the twenty-first is refused');
  say(`join key${ask ? ', the owner agrees' : ''}`, { 'steps for the owner': p.steps, 'different programs to write': 1, 'if it leaks': ask ? 'strangers appear in the list, and wait' : 'strangers come in, up to the number and the day' });
}

console.log('\nwhat must not happen');
const p = new Place(), j = p.joinKey({ many: 3, hours: 1 }), mine = p.join(j, 'chip-1').key, id = p.speaks(mine);
const good = {
  'a join key cannot speak as a device': p.speaks(j) === null,
  'who says "I am chip-1" does not get its place': p.join(j, 'chip-1').key === undefined && p.speaks(mine) === id,
  'after an hour the join key is nothing': (() => { p.now = 3601; return Boolean(p.join(j, 'chip-9').no); })(),
  'made-up keys wake nothing (10,000 tried)': (() => { const w = p.woken; for (let i = 0; i < 10000; i++) { p.join(`j${i}.aaaa.bbbb`, 'x'); p.speaks(`d${i}.aaaa.bbbb`); } return p.woken === w; })(),
  'another place\'s key wakes nothing': (() => { const w = p.woken; p.speaks(mint('dx').replace(/.$/, (c) => (c === 'A' ? 'Q' : 'A'))); return p.woken === w; })(),
};
// A machine breaks: another takes over its entry. Name, groups, rules and where its values go belong to the entry.
const before = { ...p.devices.get(id) }, next = p.rekey(id);
good['a replaced machine: same entry, the old key is dead'] = p.speaks(next) === id && p.speaks(mine) === null && p.devices.get(id).name === before.name && p.devices.get(id).tags === before.tags;
for (const [k, ok] of Object.entries(good)) console.log(`  ${ok ? 'ok ' : 'NO '} ${k}`);
writeFileSync(new URL('result.json', import.meta.url), JSON.stringify({ rows, good }, null, 1));
process.exit(Object.values(good).every(Boolean) ? 0 : 1);
