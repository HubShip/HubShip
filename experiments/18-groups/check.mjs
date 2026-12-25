// node check.mjs   Three ways of making groups, against what the five uses ask for; and three rules for two groups
// that want different things of the same device.
import { writeFileSync } from 'node:fs';
const out = {};
const dice = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

// What each use wants to address: a name for the group, and which devices are meant. A device is a place, a kind, extras.
const dev = (id, place, kind, ...more) => ({ id, place, kind, more });
const USES = {
  home: { devices: [dev('remote', 'living', 'remote'), dev('lamp1', 'living', 'lamp'), dev('lamp2', 'bed', 'lamp'), dev('t1', 'living', 'sensor'), dev('t2', 'bed', 'sensor')],
    wants: { 'all lamps': (d) => d.kind === 'lamp', 'the living room': (d) => d.place === 'living' } },
  field: { devices: [1, 2, 3].flatMap((h) => [dev(`fan${h}`, `house${h}`, 'fan'), ...[1, 2, 3, 4].map((n) => dev(`s${h}${n}`, `house${h}`, 'sensor'))]),
    wants: { 'house 2': (d) => d.place === 'house2', 'all sensors': (d) => d.kind === 'sensor', 'the sensors of house 2': (d) => d.kind === 'sensor' && d.place === 'house2' } },
  mountain: { devices: [dev('relay', 'hut', 'relay'), ...[1, 2, 3, 4, 5, 6].map((i) => dev(`c${i}`, i < 4 ? 'north' : 'south', 'child'))],
    wants: { 'all children': (d) => d.kind === 'child', 'the north side': (d) => d.place === 'north' } },
  shops: { devices: [1, 2, 3, 4, 5].flatMap((s) => [dev(`f${s}1`, `shop${s}`, 'fridge'), dev(`f${s}2`, `shop${s}`, 'fridge'), dev(`d${s}`, `shop${s}`, 'screen', ...(s < 3 ? ['trial'] : []))]),
    wants: { 'all fridges': (d) => d.kind === 'fridge', 'shop 2': (d) => d.place === 'shop2', 'the screens of shop 2': (d) => d.kind === 'screen' && d.place === 'shop2', 'screens that try the new program first': (d) => d.kind === 'screen' && d.more.includes('trial') } },
  factory: { devices: Array.from({ length: 30 }, (_, i) => dev(`m${i}`, `line${1 + (i % 3)}`, i % 2 ? 'press' : 'lathe', ...(i < 5 ? ['old'] : []))),
    wants: { 'line 1': (d) => d.place === 'line1', 'all presses': (d) => d.kind === 'press', 'the presses of line 1': (d) => d.kind === 'press' && d.place === 'line1', 'the old ones': (d) => d.more.includes('old') } },
};
const eq = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
// Can a scheme name exactly those devices, without making a group only for this one wish?
const SCHEMES = {
  'a namespace each (today)': (devices, want) => [...new Set(devices.map((d) => d.place))].some((p) => eq(devices.filter((d) => d.place === p).map((d) => d.id), want)),
  'one role, and tags': (devices, want) => named(devices, want, false),
  'tags only': (devices, want) => named(devices, want, false),
  'tags only, and two together (#shop2 #screen)': (devices, want) => named(devices, want, true),
};
function named(devices, want, both) {
  const tags = [...new Set(devices.flatMap((d) => [d.place, d.kind, ...d.more]))], has = (d, t) => [d.place, d.kind, ...d.more].includes(t);
  if (tags.some((t) => eq(devices.filter((d) => has(d, t)).map((d) => d.id), want))) return true;
  return both && tags.some((a) => tags.some((b) => eq(devices.filter((d) => has(d, a) && has(d, b)).map((d) => d.id), want)));
}
console.log('1. wishes that can be named, of those the five uses have');
for (const [scheme, can] of Object.entries(SCHEMES)) {
  const missing = [];
  let n = 0;
  for (const [use, u] of Object.entries(USES)) for (const [wish, f] of Object.entries(u.wants)) { n++; if (!can(u.devices, u.devices.filter(f).map((d) => d.id))) missing.push(`${use}: ${wish}`); }
  (out.schemes ??= {})[scheme] = { of: n, can: n - missing.length, missing };
  console.log(`  ${scheme.padEnd(46)} ${n - missing.length} of ${n}   ${missing.join('; ')}`);
}

// Two groups want different things of one device. Which rule gives the same result for the same settings,
// whatever the order in which they were made?
const TAGS = ['a', 'b', 'c'], KEYS = ['x', 'y'];
const RULES = {
  'the latest setting wins': (s, tags) => s.wishes.filter((w) => tags.includes(w.tag)).sort((p, q) => p.at - q.at),
  'the tag put on last wins': (s, tags) => s.wishes.filter((w) => tags.includes(w.tag)).sort((p, q) => tags.indexOf(p.tag) - tags.indexOf(q.tag)),
  'the groups have an order': (s, tags) => s.wishes.filter((w) => tags.includes(w.tag)).sort((p, q) => q.tag.localeCompare(p.tag)),
  'a clash is refused when it is made': 'refuse',
};
console.log('\n2. the same settings made in another order: how often is the device told something else? (2,000 tries)');
for (const [rule, how] of Object.entries(RULES)) {
  const r = dice(11);
  let differ = 0, refused = 0;
  for (let i = 0; i < 2000; i++) {
    const tags = TAGS.filter(() => r() < 0.7), wishes = TAGS.map((tag) => ({ tag, value: Object.fromEntries(KEYS.filter(() => r() < 0.6).map((k) => [k, Math.floor(r() * 3)])) }));
    const play = () => {
      const ops = [...tags.map((t) => ({ t })), ...wishes.map((w) => ({ w }))].map((o) => [r(), o]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
      const s = { wishes: [] }, on = [];
      let no = false;
      ops.forEach((o, at) => {
        if (o.t) on.push(o.t); else s.wishes.push({ ...o.w, at });
        if (how === 'refuse') {
          const mine = s.wishes.filter((w) => on.includes(w.tag));
          if (KEYS.some((k) => new Set(mine.filter((w) => k in w.value).map((w) => w.value[k])).size > 1)) { no = true; if (o.t) on.pop(); else s.wishes.pop(); }
        }
      });
      if (no) refused++;
      const list = how === 'refuse' ? s.wishes.filter((w) => on.includes(w.tag)) : how(s, on);
      return JSON.stringify(KEYS.map((k) => list.reduce((v, w) => w.value[k] ?? v, null))) + (no ? '!' : '');
    };
    const one = play(), two = play();
    // A refusal is said aloud: the owner knows. Only what differs in silence counts.
    if (one !== two && !one.endsWith('!') && !two.endsWith('!')) differ++;
  }
  (out.rules ??= {})[rule] = { differ, refused: refused / 2 };
  console.log(`  ${rule.padEnd(38)} different in silence ${String(differ).padStart(4)}   refused ${refused / 2}`);
}
writeFileSync(new URL('result.json', import.meta.url), JSON.stringify(out, null, 1));
