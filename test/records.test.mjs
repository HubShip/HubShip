// Where the records are kept: many in one row. Against a plain list of the same records, with SQLite itself and no server.
//   node --test test/records.test.mjs        SEED=7 node --test …  the same walk once more
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { RECORD, Records } from '../core/src/records.js';
const SEED = Number(process.env.SEED ?? Date.now() % 1e6), KB = 1024, MIN = 60_000, T0 = Date.parse('2027-01-01T00:00:00Z');
function made() {
  const db = new DatabaseSync(':memory:'), settings = new Map(), h = { asked: 0, renewed: 0, written: 0, all(q, ...a) { this.asked++; const s = db.prepare(q); if (/^\s*SELECT/.test(q)) return s.all(...a).map((x) => ({ ...x })); const r = s.run(...a); this.written += Number(r.changes); return []; }, one(q, ...a) { return this.all(q, ...a)[0]; }, run(q, ...a) { this.all(q, ...a); },
    setting: (k) => settings.get(k), set: (k, v) => settings.set(k, structuredClone(v)), forget() { settings.clear(); }, days: { renew() { h.renewed++; } }, sql: { exec: (q, ...a) => (/^SELECT/.test(q) ? db.prepare(q).all(...a) : db.exec(q)) } };
  db.exec(RECORD); db.exec('CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT)'); db.exec('CREATE TABLE pack (channel INTEGER NOT NULL, device INTEGER NOT NULL, start INTEGER NOT NULL, last INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (channel, device, start))');
  return { h, r: new Records(h), rows: (d = 1) => db.prepare('SELECT start, last, octet_length(data) AS size, data FROM pack WHERE channel = 1 AND device = ? ORDER BY start').all(d), db };
}
const rec = (time, size = 0, v = 1) => ({ time, text: JSON.stringify({ v, ...(size ? { s: 'あ'.repeat(size / 3) } : {}) }) });
const sound = (rows) => { let before = -Infinity; for (const x of rows) { assert.ok(x.start > before, 'they overlap'); const t = x.data.split('\n').map((l) => Number(l.slice(0, l.indexOf('{')))); assert.equal(t[0], x.start); assert.equal(t.at(-1), x.last); assert.ok(t.every((a, i) => !i || a > t[i - 1]), 'not in order'); if (t.length > 1) assert.ok(x.size <= 128 * KB + 1, `too big: ${x.size}`); before = x.last; } };

test(`whatever comes, in whatever order, is read as it was sent (SEED=${SEED})`, () => {
  let seed = SEED; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (let round = 0; round < 4; round++) {
    const { r, rows } = made(), plain = new Map([1, 2, 3].map((d) => [d, new Map()])); let now = T0;
    for (let k = 0; k < 150; k++) {
      const d = 1 + rnd(3), mine = plain.get(d), kind = rnd(10), list = [], size = [0, 0, 30, 300, 3000, 9000][rnd(6)], many = 1 + rnd(kind < 2 ? 200 : 20), huge = rnd(30) ? -1 : rnd(many);
      for (let i = 0; i < many; i++) { now += rnd(3) * MIN / 4; list.push(rec(kind < 6 ? now : kind < 8 ? T0 - 30 * MIN + rnd(now - T0 + 60 * MIN) : kind < 9 ? [...mine.keys()][rnd(mine.size)] ?? now : undefined, i === huge ? 200 * KB : size, k)); }
      const out = r.put(1, d, list, now); for (const [i, x] of out.entries()) { assert.equal(x.again, mine.has(x.time)); if (list[i].time === undefined) assert.ok(!x.again && x.time >= now); else assert.equal(x.time, list[i].time); mine.set(x.time, list[i].text); }
      if (!rnd(40)) { const to = T0 + rnd(now - T0); let done = false; while (!done) ({ done } = r.clear(1, to)); for (const m of plain.values()) for (const t of m.keys()) if (t < to) m.delete(t); }
      if (k % 15) continue;
      const sorted = (x) => [...plain.get(x)].sort((a, b) => a[0] - b[0]), from = T0 - 40 * MIN + rnd(now - T0 + 80 * MIN), to = from + rnd(now - T0 + 10 * MIN);
      for (const x of plain.keys()) { sound(rows(x)); const all = sorted(x), few = all.filter(([t]) => t >= from && t < to); assert.deepEqual([...r.span(1, x, from, to)], few); assert.deepEqual([...r.span(1, x, from, to, 5000)], few); assert.equal(r.last(1, x), all.at(-1)?.[0] ?? null); assert.equal(r.last(1, x, from), all.filter(([t]) => t <= from).at(-1)?.[0] ?? null); assert.deepEqual([...r.back(1, x, to)], all.filter(([t]) => t <= to).reverse()); }
      assert.deepEqual(r.devices(1), [...plain.keys()].filter((x) => plain.get(x).size));
      const mixed = [...plain].flatMap(([device, m]) => [...m].map(([time, text]) => ({ time, device, text }))).filter((x) => x.time >= from && x.time < to).sort((a, b) => a.time - b.time || a.device - b.device), all = (after) => [...r.all(1, r.devices(1), from, to, after)]; assert.deepEqual(all(), mixed);
      if (mixed.length) { const i = rnd(mixed.length); assert.deepEqual(all(mixed[i]), mixed.slice(i + 1)); }
    }
  }
});
test('one more at the end writes one row; the next begins at 64 KB', () => {
  const { h, r, rows } = made(); for (let i = 0; i < 5000; i++) { const w = h.written; r.put(1, 1, [rec(T0 + i * MIN, 30)]); assert.equal(h.written - w, 1); }
  sound(rows()); assert.ok(rows().slice(0, -1).every((x) => x.size > 64 * KB - 100 && x.size <= 64 * KB), rows().map((x) => x.size).join()); const w = h.written; r.put(1, 1, Array.from({ length: 60 }, (_, i) => rec(T0 + (6000 + i) * MIN))); assert.equal(h.written - w, 1);
});
test('into the middle: a row grows to 128 KB, then it is cut in two, and the rows behind it stay as they are', () => {
  const { h, r, rows } = made(); r.put(1, 1, Array.from({ length: 4000 }, (_, i) => rec(T0 + i * MIN, 60))); const was = rows(), at = was[1].start; assert.ok(was.length > 4); let most = 0, cuts = 0;
  for (let i = 0; i < 2000; i++) { const w = h.written; r.put(1, 1, [rec(at + 1 + i, 60)]); most = Math.max(most, h.written - w); if (h.written - w > 1) cuts++; }
  const is = rows(); sound(is); assert.equal(most, 2); assert.ok(cuts >= 1 && cuts <= 4, String(cuts)); assert.deepEqual([is[0], ...is.slice(-(was.length - 2))], [was[0], ...was.slice(2)]);
});
test('older than everything, newest first: no row for each of them', () => {
  const { r, rows } = made(); for (let i = 5000; i--;) r.put(1, 1, [rec(T0 + i * MIN, 30)]); sound(rows()); assert.ok(rows().length < 9, String(rows().length)); assert.equal([...r.span(1, 1, 0)].length, 5000);
});
test('records that a version before kept one in a row move in, a part at a time, also a second time', () => {
  const { h, r, db } = made(), old = db.prepare('INSERT INTO record VALUES (?, ?, ?, ?)'), put = (from, to) => { for (const c of [1, 2]) for (const d of [0, 1, 7]) for (let i = from; i < to; i++) old.run(c, d, T0 + i * MIN, `{"v":${i}}`); };
  assert.equal(r.gather(1000), true); assert.equal(h.renewed, 0); put(0, 1000); r.put(1, 7, [rec(T0 + 5000 * MIN)]); let n = 0; while (!r.gather(1000)) n++; assert.equal(n, 6); assert.equal(h.renewed, 1); assert.equal(h.all('SELECT * FROM record').length, 0); assert.equal([...r.span(1, 7, 0)].length, 1001); assert.equal([...r.span(2, 0, 0)].length, 1000);
  put(900, 1100); assert.equal(r.gather(5000), true); assert.equal([...r.span(1, 7, 0)].length, 1101); assert.equal(r.gather(5000), true); assert.equal(h.renewed, 2);
});
test('what is being read goes on while the rows are written anew', () => {
  const { r } = made(); const all = Array.from({ length: 6000 }, (_, i) => rec(T0 + i * MIN, 30)); r.put(1, 1, all); const got = []; let i = 0;
  for (const [t] of r.span(1, 1, T0, T0 + 1e9, 20_000)) { got.push(t); if (!(++i % 50)) r.put(1, 1, Array.from({ length: 30 }, (_, k) => rec(T0 + 1 + ((i * 37 + k * 991) % 6000) * MIN))); }
  const old = new Set(got); assert.ok(all.every((x) => old.has(x.time))); assert.ok(got.every((t, k) => !k || t > got[k - 1]));
});
