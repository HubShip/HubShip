// Where the records are kept: many in one row. Against a plain list of the same records, with SQLite itself and no server.
//   node --test test/records.test.mjs        SEED=7 node --test …  the same walk once more
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { PACK, Records } from '../core/src/records.js';
const SEED = Number(process.env.SEED ?? Date.now() % 1e6), KB = 1024, MIN = 60_000, HOUR = 60 * MIN, T0 = Date.parse('2027-01-01T00:00:00Z');
function made() {
  const db = new DatabaseSync(':memory:'), h = { written: 0, read: 0, all(q, ...a) { const s = db.prepare(q); if (/^\s*SELECT/.test(q)) { const l = s.all(...a).map((x) => ({ ...x })); this.read += l.length; return l; } this.written += Number(s.run(...a).changes); return []; }, one(q, ...a) { return this.all(q, ...a)[0]; }, run(q, ...a) { this.all(q, ...a); } };
  db.exec(PACK); return { h, r: new Records(h), rows: (series = 1) => db.prepare('SELECT start, last, newest, octet_length(data) AS size, data FROM pack WHERE series = ? ORDER BY start').all(series) };
}
const rec = (time, size = 0, v = 1, device = 1) => ({ device, time, text: JSON.stringify({ v, ...(size ? { s: 'あ'.repeat(size / 3) } : {}) }) });
const order = (a, b) => a.time - b.time || a.device - b.device, bare = (l) => l.map(({ time, device, text }) => ({ time, device, text }));
/** What has to be true of the rows, whatever came. */
function sound(rows) {
  let before = -Infinity; const newest = {};
  for (const [k, x] of rows.entries()) {
    const l = x.data.split('\n').map((t) => { const [, time, device] = /^(-?\d+),(\d+)\{/.exec(t); return { time: Number(time), device: Number(device) }; });
    assert.ok(x.start > before, 'they overlap'); assert.equal(l[0].time, x.start); assert.equal(l.at(-1).time, x.last); assert.ok(l.every((a, i) => !i || order(l[i - 1], a) < 0), 'not in order'); const at = new Map(); for (const t of x.data.split('\n')) { const k = t.slice(0, t.indexOf(',')); at.set(k, (at.get(k) ?? 0) + Buffer.byteLength(t) + 1); } assert.ok(x.size <= 128 * KB + 1 || x.size - Math.max(...at.values()) <= 64 * KB, `too big: ${x.size}`); // those of one time stay together, whatever their size
    for (const a of l) newest[a.device] = a.time; before = x.last; if (k < rows.length - 1) assert.equal(x.newest, null);
  }
  if (rows.length) assert.deepEqual(JSON.parse(rows.at(-1).newest), newest);
}

test(`whatever comes, in whatever order, is read as it was sent (SEED=${SEED})`, () => {
  let seed = SEED; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (let round = 0; round < 6; round++) {
    const { r, rows } = made(), plain = new Map(), key = (x) => `${x.time},${x.device}`, grain = [1, MIN / 4, MIN][round % 3]; let now = T0; // the finer the grain, the more records of the same time
    for (let k = 0; k < 150; k++) {
      const kind = rnd(11), list = [], size = [0, 0, 30, 300, 3000, 9000][rnd(6)], many = 1 + rnd(kind < 2 ? 200 : 20), huge = rnd(30) ? -1 : rnd(many), one = 1 + rnd(4), known = [...plain.values()];
      for (let i = 0; i < many; i++) {
        now += rnd(3) * grain; const again = kind === 8 && known[rnd(known.length)];
        list.push(rec(again ? again.time : kind < 6 ? now : kind < 8 ? T0 - 30 * MIN + rnd(now - T0 + 60 * MIN) : kind === 10 ? now + 9 * HOUR : undefined, i === huge ? 200 * KB : size, k, again ? again.device : kind % 2 ? one : 1 + rnd(4)));
      }
      const out = r.put(1, list, now), same = new Set(); assert.equal(out.length, list.length);
      for (const [i, { time, again }] of out.entries()) { const x = { ...list[i], time }, t = key(x); if (list[i].time === undefined) assert.ok(time >= now && !again); else assert.equal(time, list[i].time); if (again !== (plain.has(t) || same.has(t))) assert.ok(time > T0 + 9 * HOUR - MIN || again === false, 'again'); same.add(t); plain.set(t, x); }
      if (!rnd(40)) { const to = T0 + rnd(now - T0); let done = false; while (!done) ({ done } = r.clear(1, to)); for (const [t, x] of plain) if (x.time < to) plain.delete(t); }
      if (!rnd(6)) { // put right afterwards: some change (and grow), some go, in parts of a few rows
        const a = T0 - 40 * MIN + rnd(now - T0 + 80 * MIN), b = a + 1 + rnd(rnd(3) ? 30 * MIN : now - T0 + 10 * HOUR), only = [null, [1, 3]][rnd(2)], kind = rnd(4), pick = (x) => (x.time + x.device) % 7, as = (x) => (pick(x) > kind ? x.text : kind === 3 || pick(x) === 1 ? null : JSON.stringify({ ...JSON.parse(x.text), fixed: k, ...(kind === 2 ? { more: 'x'.repeat(900) } : {}) }));
        for (let from = a; from !== null;) from = r.revise(1, only, from, b, as, 1 + rnd(5)); for (const [t, x] of plain) if (x.time >= a && x.time < b && (!only || only.includes(x.device))) { const text = as(x); if (text === null) plain.delete(t); else plain.set(t, { ...x, text }); }
        for (const s of [1, -1]) sound(rows(s)); assert.deepEqual([...r.all(1, null, -1e15)], bare([...plain.values()].sort(order)));
      }
      if (k % 15) continue;
      for (const s of [1, -1]) sound(rows(s)); const all = bare([...plain.values()].sort(order)), from = T0 - 40 * MIN + rnd(now - T0 + 80 * MIN), to = from + rnd(now - T0 + 10 * MIN), few = all.filter((x) => x.time >= from && x.time < to);
      assert.deepEqual([...r.all(1, null, from, to)], few); assert.deepEqual([...r.all(1, null, -1e15)], all);
      for (const some of [[1], [2, 4], [9]]) { const l = [...r.all(1, some, from, to, null, true)]; assert.deepEqual(l.filter((x) => x.text !== null), few.filter((x) => some.includes(x.device))); assert.ok(l.every((x, i) => !i || order(l[i - 1], x) < 0)); if (l.length) { const i = rnd(l.length); assert.deepEqual([...r.all(1, some, from, to, l[i])], l.slice(i + 1).filter((x) => x.text !== null)); } }
      const newest = {}; for (const x of all) newest[x.device] = x.time; assert.deepEqual(r.newest(1), newest); const held = {};
      for (const d of [1, 2, 3, 4, 9].sort((a, b) => (newest[b] ?? 0) - (newest[a] ?? 0))) { const mine = all.filter((x) => x.device === d).reverse(); assert.deepEqual([...r.back(1, d, to)], mine.filter((x) => x.time <= to)); assert.deepEqual(r.back(1, d, undefined, held).next().value, mine[0]); assert.equal(r.last(1, d, from), mine.find((x) => x.time <= from)?.time ?? null); }
    }
  }
});
test('one more at the end writes one row, whoever sends; the next begins at 64 KB', () => {
  const { h, r, rows } = made(); let two = 0; for (let i = 0; i < 5000; i++) { const w = h.written, t = T0 + i * MIN; r.put(1, [rec(t, 30, 1, i % 7)], t); two += h.written - w - 1; }
  sound(rows()); const l = rows(); assert.equal(two, l.length - 1); assert.ok(l.slice(0, -1).every((x) => x.size > 64 * KB - 100 && x.size <= 64 * KB), l.map((x) => x.size).join());
  const w = h.written, now = T0 + 7000 * MIN; r.put(1, Array.from({ length: 60 }, (_, i) => rec(T0 + (6000 + i) * MIN)), now); assert.equal(h.written - w, 1);
  const read = h.read; r.put(1, [rec(now)], now); assert.equal(h.read - read, 1);
});
test('clocks that differ a little, or that are quite wrong, do not make the others write more', () => {
  const { h, r, rows } = made(), skew = [0, 300, -2000, 5000, 9 * HOUR, 20 * 365 * 24 * HOUR]; const w = h.written; let n = 0;
  for (let i = 0; i < 3000; i++) for (const [d, s] of skew.entries()) { const now = T0 + i * MIN + d * 7000; r.put(1, [rec(now + s, 0, 1, d)], now); if (d < 4) n++; else if (d === 4) n++; }
  const wrong = 3000; assert.ok(h.written - w < n + 2 * wrong + 100, String(h.written - w)); for (const s of [1, -1]) sound(rows(s)); assert.equal([...r.all(1, null, 0)].length, 18_000); assert.equal([...r.all(1, [4], 0)].length, 3000);
  const at = h.written, now = T0 + 4000 * MIN; r.put(1, [rec(now, 0, 1, 2)], now); assert.equal(h.written - at, 1);
});
test('into the middle: a row grows to 128 KB, then it is cut in two, and the rows behind it stay as they are', () => {
  const { h, r, rows } = made(), now = T0 + 9999 * MIN; r.put(1, Array.from({ length: 4000 }, (_, i) => rec(T0 + i * MIN, 60)), now); const was = rows(), at = was[1].start; assert.ok(was.length > 4); let most = 0, cuts = 0;
  for (let i = 0; i < 2000; i++) { const w = h.written; r.put(1, [rec(at + 1 + i, 60)], now); most = Math.max(most, h.written - w); if (h.written - w > 1) cuts++; }
  const is = rows(); sound(is); assert.equal(most, 2); assert.ok(cuts >= 1 && cuts <= 4, String(cuts)); assert.deepEqual([is[0], ...is.slice(-(was.length - 2))], [was[0], ...was.slice(2)]);
});
test('older than everything, newest first: no row for each of them', () => {
  const { r, rows } = made(); for (let i = 5000; i--;) r.put(1, [rec(T0 + i * MIN, 30)], T0 + 5000 * MIN); sound(rows()); assert.ok(rows().length < 9, String(rows().length)); assert.equal([...r.all(1, null, 0)].length, 5000);
});
test('the newest of many devices takes few rows; one that is silent is found as well', () => {
  const { h, r } = made(); r.put(1, [rec(T0, 0, 7, 999)], T0); for (let i = 0; i < 200; i++) { const now = T0 + (i + 1) * MIN; r.put(1, Array.from({ length: 100 }, (_, d) => rec(now, 0, i, d)), now); }
  h.read = 0; const held = {}, times = Object.entries(r.newest(1)).sort((a, b) => b[1] - a[1]); assert.equal(times.length, 101); const got = times.map(([d]) => r.back(1, Number(d), undefined, held).next().value); assert.ok(got.every((x, i) => x.time === times[i][1])); assert.equal(JSON.parse(got.at(-1).text).v, 7); assert.ok(h.read <= 5, String(h.read));
});
test('what is being read goes on while the rows are written anew', () => {
  const { r } = made(), now = T0 + 9999 * MIN, all = Array.from({ length: 6000 }, (_, i) => rec(T0 + i * MIN, 30, 1, i % 3)); r.put(1, all, now); const got = []; let i = 0;
  for (const { time } of r.all(1, null, T0, T0 + 1e9)) { got.push(time); if (!(++i % 50)) r.put(1, Array.from({ length: 30 }, (_, k) => rec(T0 + 1 + ((i * 37 + k * 991) % 6000) * MIN)), now); }
  const old = new Set(got); assert.ok(all.every((x) => old.has(x.time))); assert.ok(got.every((t, k) => !k || t > got[k - 1]));
});
