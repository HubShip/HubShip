// The Datasets: where values go. A Dataset is not part of a device. A device that is replaced goes on into the same
// one, and several devices may fill one. A Dataset holds values under short names (temp, hum …).
// One hour of one name from one device is one row: the summary that stays (how many, lowest, highest, sum) and the
// values themselves (6 bytes each: seconds into the hour, and a 4-byte number), which go after a while.
export const HOUR = 3600, DAY = 86400;
export const NAME = /^[a-z][a-z0-9_]{0,23}$/;
// A value takes 6 bytes: its second in the hour, and the number to seven digits. A trial: an hour that holds a number
// which needs more (a meter at 12345678.9, a position) takes 10 bytes for each, after one byte more in front: so its
// length is odd, and the rows that are there already are read as ever.
export const clean = (v) => Number(v.toPrecision(12)); // 21.299999999999997 is 21.3
const short = (raw, v) => Number(Math.fround(v).toPrecision(7)) === v || (Math.fround(raw) === raw && Math.abs(raw) < 1e6 && !Number.isInteger(raw)); // the second: what a small device holds as 21.3 (19.700000762939453)
export const pack = (l) => {
  const pts = l.map(([s, v]) => [s, clean(v)]), wide = !l.every(([, v], i) => short(v, pts[i][1])), size = wide ? 10 : 6, from = wide ? 1 : 0, o = new Uint8Array(from + pts.length * size), w = new DataView(o.buffer);
  pts.forEach(([s, v], i) => { const at = from + i * size; w.setUint16(at, s); if (wide) w.setFloat64(at + 2, v); else w.setFloat32(at + 2, v); }); return o;
};
export const unpack = (b, h) => {
  const w = new DataView(b), wide = w.byteLength % 2 === 1, size = wide ? 10 : 6, o = [];
  for (let i = wide ? 1 : 0; i + size <= w.byteLength; i += size) o.push([h * HOUR + w.getUint16(i), wide ? w.getFloat64(i + 2) : Number(w.getFloat32(i + 2).toPrecision(7))]); return o;
};

export class Values {
  constructor(place) { this.place = place; }
  load() {
    this.sets = new Map(this.place.run('SELECT * FROM dataset').map((s) => [s.id, s]));
    this.last = new Map(); // `${dataset} ${name}` -> device -> [time, value]
    this.whole = new Set(); // of these, the rows have been looked at too: a connection knows only what its own device said
  }
  remember(set, name, src, p) { const k = `${set} ${name}`, l = this.last.get(k) ?? this.last.set(k, new Map()).get(k); if (!(l.get(src)?.[0] > p[0])) l.set(src, p); }
  /** The newest value from each device that fills this. After a sleep, from the rows. */
  latest(set, name) {
    const k = `${set} ${name}`;
    if (!this.whole.has(k)) {
      this.whole.add(k); if (!this.last.has(k)) this.last.set(k, new Map());
      for (const r of this.place.run('SELECT src, max(h) AS h, pts FROM hours WHERE dataset = ? AND name = ? AND pts IS NOT NULL GROUP BY src', set, name)) this.remember(set, name, r.src, unpack(r.pts, r.h).at(-1));
    }
    return this.last.get(k);
  }
  /** Writes values: one row for each hour they fall into. They may come late, and out of order. */
  keep(set, name, src, points) {
    const hours = new Map();
    for (const [t, v] of points) { const h = Math.floor(t / HOUR); (hours.get(h) ?? hours.set(h, []).get(h)).push([Math.floor(t) - h * HOUR, v]); }
    for (const [h, l] of hours) {
      const had = this.place.run('SELECT * FROM hours WHERE dataset = ? AND name = ? AND h = ? AND src = ?', set, name, h, src)[0], vs = l.map((p) => p[1]);
      // Of an hour whose values are gone already, only the summary is still told.
      const all = had && !had.pts ? null : [...(had ? unpack(had.pts, 0) : []), ...l].sort((x, y) => x[0] - y[0]);
      // Not INSERT OR REPLACE: that takes the old row away and puts a new one, and is counted as two rows written. This
      // is counted as one when the hour is there already (docs/research/check-30-rows-and-restore.ja.md).
      this.place.run('INSERT INTO hours (dataset, name, h, src, n, lo, hi, sum, pts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (dataset, name, h, src) DO UPDATE SET n = excluded.n, lo = excluded.lo, hi = excluded.hi, sum = excluded.sum, pts = excluded.pts', set, name, h, src, (had?.n ?? 0) + l.length, Math.min(had?.lo ?? Infinity, ...vs), Math.max(had?.hi ?? -Infinity, ...vs), (had?.sum ?? 0) + vs.reduce((x, y) => x + y, 0), all && pack(all));
    }
  }
  /** Takes values away again: those of one name between two times (a trial). An hour that lies wholly inside goes. Of
   *  an hour at the edge the values inside go, and its summary is made anew from those that stay; if its values are
   *  gone already and only the summary is left, the hour stays as it is. Returns how many went. */
  forget(set, name, from, to) {
    let gone = 0;
    for (const r of this.place.run('SELECT h, src, n, pts FROM hours WHERE dataset = ? AND name = ? AND h >= ? AND h <= ?', set, name, Math.floor(from / HOUR), Math.floor(to / HOUR))) {
      const stay = r.h * HOUR >= from && (r.h + 1) * HOUR - 1 <= to ? [] : r.pts ? unpack(r.pts, 0).filter(([s]) => r.h * HOUR + s < from || r.h * HOUR + s > to) : null;
      if (stay === null || stay.length === r.n) continue;
      gone += r.n - stay.length; const vs = stay.map((p) => p[1]);
      if (!stay.length) this.place.run('DELETE FROM hours WHERE dataset = ? AND name = ? AND h = ? AND src = ?', set, name, r.h, r.src);
      else this.place.run('UPDATE hours SET n = ?, lo = ?, hi = ?, sum = ?, pts = ? WHERE dataset = ? AND name = ? AND h = ? AND src = ?', vs.length, Math.min(...vs), Math.max(...vs), vs.reduce((x, y) => x + y, 0), pack(stay), set, name, r.h, r.src);
    }
    this.last.delete(`${set} ${name}`); this.whole.delete(`${set} ${name}`); // the newest is looked up again
    return gone;
  }
  /** A trial: a sensor was off, and is put right from one time to another: each value times "times", and "add" more. An
   *  hour at the edge of which only the summary is left stays as it is. Returns how many were changed. */
  adjust(set, name, from, to, add, times) {
    let changed = 0; const right = (v) => clean(v * times + add);
    for (const r of this.place.run('SELECT h, src, n, lo, hi, sum, pts FROM hours WHERE dataset = ? AND name = ? AND h >= ? AND h <= ?', set, name, Math.floor(from / HOUR), Math.floor(to / HOUR))) {
      const whole = r.h * HOUR >= from && (r.h + 1) * HOUR - 1 <= to; let l = null;
      if (r.pts) { l = unpack(r.pts, 0).map(([s, v]) => (r.h * HOUR + s >= from && r.h * HOUR + s <= to ? (changed++, [s, right(v)]) : [s, v])); const vs = l.map((p) => p[1]); Object.assign(r, { lo: Math.min(...vs), hi: Math.max(...vs), sum: vs.reduce((x, y) => x + y, 0) }); }
      else if (whole) { const ends = [right(r.lo), right(r.hi)]; changed += r.n; Object.assign(r, { lo: Math.min(...ends), hi: Math.max(...ends), sum: r.sum * times + add * r.n }); }
      else continue;
      this.place.run('UPDATE hours SET lo = ?, hi = ?, sum = ?, pts = ? WHERE dataset = ? AND name = ? AND h = ? AND src = ?', r.lo, r.hi, r.sum, l ? pack(l) : null, set, name, r.h, r.src);
    }
    this.last.delete(`${set} ${name}`); this.whole.delete(`${set} ${name}`);
    return changed;
  }
  /** Between two times: every value for up to three days (also those that still wait in a connection), else (or when asked so) a line an hour.
   *  daily: a line a day instead, made from those of its hours; the number says where a day begins (seconds east of UTC). */
  read({ set, name, from, to, hourly = false, daily = null }) {
    const a = Math.floor(from / HOUR), b = Math.floor(to / HOUR);
    if (daily !== null) return { every: DAY, hours: this.place.run('SELECT CAST((h * 3600 + ?) / 86400 AS INTEGER) * 86400 - ? AS t, src, sum(n) AS n, min(lo) AS lo, max(hi) AS hi, sum(sum) / sum(n) AS mean FROM hours WHERE dataset = ? AND name = ? AND h >= ? AND h <= ? GROUP BY 1, src ORDER BY 1', daily, daily, set, name, a, b) };
    if (hourly || b - a > 72) return { hours: this.place.run('SELECT h * 3600 AS t, src, n, lo, hi, sum / n AS mean FROM hours WHERE dataset = ? AND name = ? AND h >= ? AND h <= ? ORDER BY h', set, name, a, b) };
    return { points: this.points(set, name, from, to) };
  }
  points(set, name, from, to) {
    const out = this.place.run('SELECT h, src, pts FROM hours WHERE dataset = ? AND name = ? AND h >= ? AND h <= ? AND pts IS NOT NULL', set, name, Math.floor(from / HOUR), Math.floor(to / HOUR)).flatMap((r) => unpack(r.pts, r.h).map(([t, v]) => [t, v, r.src]));
    for (const { a: link } of this.place.links.values()) for (const [t, v] of link.buf[`${set} ${name}`] ?? []) out.push([Math.floor(t), v, link.id]);
    return out.filter(([t]) => t >= from && t <= to).sort((x, y) => x[0] - y[0]);
  }
  /** As a table, a day at a time: every value while it is there, else a line an hour. */
  *lines(set, name, from, to, called) {
    const cell = (x) => (/[",\n]|^[=+@-]/.test(x) ? `"${/^[=+@-]/.test(x) ? "'" : ''}${x.replaceAll('"', '""')}"` : x), iso = (t) => new Date(t * 1000).toISOString().slice(0, 19) + 'Z'; // a name must not become a formula in a table
    yield 'time,device,value,lowest,highest,count\n';
    const [{ a, b }] = this.place.run('SELECT min(h) AS a, max(h) AS b FROM hours WHERE dataset = ? AND name = ?', set, name);
    for (let h = Math.max(a ?? 0, Math.floor(from / HOUR)); a !== null && h <= Math.min(b, Math.floor(to / HOUR)); h += 24) {
      const rows = this.place.run('SELECT * FROM hours WHERE dataset = ? AND name = ? AND h >= ? AND h < ? ORDER BY h', set, name, h, h + 24);
      if (rows.length) yield rows.flatMap((r) => (r.pts ? unpack(r.pts, r.h).filter(([t]) => t >= from && t <= to).map(([t, v]) => `${iso(t)},${cell(called(r.src))},${v},,,\n`) : [`${iso(r.h * HOUR)},${cell(called(r.src))},${Number((r.sum / r.n).toPrecision(7))},${r.lo},${r.hi},${r.n}\n`])).join('') || ' ';
    }
  }
  names(set) { return [...new Set([...this.place.run('SELECT DISTINCT name FROM hours WHERE dataset = ?', set).map((r) => r.name), ...[...this.last].filter(([k, l]) => l.size && k.startsWith(`${set} `)).map(([k]) => k.slice(set.length + 1))])].sort(); } // only to have looked for one does not make it a name
  /** Once a day: values older than a Dataset keeps them go; their summaries stay. */
  tidy(now) { for (const s of this.sets.values()) if (s.days) this.place.run('UPDATE hours SET pts = NULL WHERE dataset = ? AND h < ? AND pts IS NOT NULL', s.id, Math.floor((now - s.days * DAY) / HOUR)); }
}
