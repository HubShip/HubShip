// Check 44: the same records, kept one by one, one by one with a running number, and many in one row. What is counted for each thing that HubShip does.
import { DurableObject } from 'cloudflare:workers';
const MIN = 60_000, DAY = 1440 * MIN, END = Date.parse('2027-01-01T00:00:00Z'), DAYS = 30, DEV = 5, C = 1;
const rec = (d, k) => ({ temp: 20 + d + (k % 10) / 10, humidity: 40 + (k % 20), battery: 88 });
const FULL = { pack: 100, packkey: 100, packat: 100, pack30: 30, pack300: 300 }; // a row is full at so many records
export class Box extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; }
  x(q, ...a) { const c = this.sql.exec(q, ...a), rows = c.toArray(); this.r += c.rowsRead; this.w += c.rowsWritten; return rows; }
  make(s) {
    for (const t of this.sql.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('rec', 'pack')").toArray()) this.sql.exec(`DROP TABLE ${t.name}`);
    const key = 'PRIMARY KEY (channel, device, time)) WITHOUT ROWID', all = `WITH RECURSIVE n(v) AS (SELECT 0 UNION ALL SELECT v + 1 FROM n WHERE v < ${DAYS * 1440 - 1}), d(v) AS (SELECT 1 UNION ALL SELECT v + 1 FROM d WHERE v < ${DEV}) SELECT ${C}, d.v, ${END - DAYS * DAY} + n.v * ${MIN}, json_object('temp', 20 + d.v + (n.v % 10) / 10.0, 'humidity', 40 + n.v % 20, 'battery', 88) FROM n, d`;
    if (s === 'row') { this.sql.exec(`CREATE TABLE rec (channel INTEGER NOT NULL, device INTEGER NOT NULL, time INTEGER NOT NULL, data TEXT NOT NULL, ${key}`); this.sql.exec(`INSERT INTO rec ${all}`); }
    if (s.startsWith('id')) { this.sql.exec(`CREATE TABLE rec (id INTEGER PRIMARY KEY${s === 'idplain' ? '' : ' AUTOINCREMENT'}, channel INTEGER NOT NULL, device INTEGER NOT NULL, time INTEGER NOT NULL, data TEXT NOT NULL)`); this.sql.exec(`INSERT INTO rec (channel, device, time, data) ${all}`); if (s !== 'idonly') this.sql.exec('CREATE UNIQUE INDEX rec_time ON rec (channel, device, time)'); }
    if (FULL[s]) {
      this.sql.exec(`CREATE TABLE pack (channel INTEGER NOT NULL, device INTEGER NOT NULL, start INTEGER NOT NULL, last INTEGER NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, ${s === 'packkey' ? 'PRIMARY KEY (channel, device, start)) WITHOUT ROWID' : 'UNIQUE (channel, device, start))'}`);
      if (s === 'packat') this.sql.exec('CREATE INDEX pack_at ON pack (at)');
      for (let d = 1; d <= DEV; d++) for (let k = 0; k < DAYS * 1440; k += FULL[s]) { const list = []; for (let i = k; i < Math.min(k + FULL[s], DAYS * 1440); i++) list.push(`[${END - DAYS * DAY + i * MIN},${JSON.stringify(rec(d, i))}]`); const at = (i) => END - DAYS * DAY + i * MIN; this.sql.exec('INSERT INTO pack VALUES (?, ?, ?, ?, ?, ?, ?)', C, d, at(k), at(k + list.length - 1), list.length, k, list.join(',')); }
    }
  }
  /** Keeps records of one device that came together, in order of time. */
  put(s, d, list, at) {
    if (!FULL[s]) { for (const [t, v] of list) this.x(`INSERT INTO rec (channel, device, time, data) VALUES (?, ?, ?, ?) ${s === 'idonly' ? '' : 'ON CONFLICT (channel, device, time) DO UPDATE SET data = excluded.data'}`, C, d, t, JSON.stringify(v)); return; }
    while (list.length) {
      const [t] = list[0], p = this.x('SELECT start, last, n FROM pack WHERE channel = ? AND device = ? AND start <= ? ORDER BY start DESC LIMIT 1', C, d, t)[0], text = (l) => l.map(([a, b]) => `[${a},${JSON.stringify(b)}]`).join(',');
      if (!p || (p.n >= FULL[s] && t > p.last)) { const l = list.splice(0, FULL[s]); this.x('INSERT INTO pack VALUES (?, ?, ?, ?, ?, ?, ?)', C, d, t, l.at(-1)[0], l.length, at, text(l)); continue; }
      if (t > p.last) { const l = list.splice(0, FULL[s] - p.n); this.x("UPDATE pack SET data = data || ',' || ?, last = ?, n = n + ?, at = ? WHERE channel = ? AND device = ? AND start = ?", text(l), l.at(-1)[0], l.length, at, C, d, p.start); continue; }
      const old = JSON.parse(`[${this.x('SELECT data FROM pack WHERE channel = ? AND device = ? AND start = ?', C, d, p.start)[0].data}]`), one = list.shift(), i = old.findIndex((r) => r[0] >= one[0]); if (old[i][0] === one[0]) old[i] = one; else old.splice(i, 0, one); // in the middle, or once more the same
      this.x('UPDATE pack SET data = ?, n = ?, at = ? WHERE channel = ? AND device = ? AND start = ?', text(old), old.length, at, C, d, p.start);
    }
  }
  span(s, from, to) { let n = 0, sum = 0; for (let d = 1; d <= DEV; d++) { if (!FULL[s]) { for (const r of this.x(s === 'idonly' ? 'SELECT time, data FROM rec WHERE channel = ? AND device = ? AND time >= ? AND time < ?' : 'SELECT time, data FROM rec WHERE channel = ? AND device = ? AND time >= ? AND time < ? ORDER BY time', C, d, from, to)) { n++; sum += JSON.parse(r.data).temp; } continue; }
    const first = this.x('SELECT start FROM pack WHERE channel = ? AND device = ? AND start <= ? ORDER BY start DESC LIMIT 1', C, d, from)[0]?.start ?? from; for (const r of this.x('SELECT data FROM pack WHERE channel = ? AND device = ? AND start >= ? AND start < ? ORDER BY start', C, d, first, to)) for (const [t, v] of JSON.parse(`[${r.data}]`)) if (t >= from && t < to) { n++; sum += v.temp; } } return { n, sum: Math.round(sum * 10) / 10 }; }
  async fetch(request) {
    const q = new URL(request.url).searchParams, s = q.get('shape'), what = q.get('do'), now = END + Number(q.get('k') ?? 0) * MIN; this.r = this.w = 0; let out = {};
    if (what === 'make') { this.make(s); return Response.json({ size: this.sql.databaseSize }); }
    if (what === 'send') this.put(s, 1, [[now, rec(1, 1)]], 1e6);
    if (what === 'sixty') this.put(s, 2, Array.from({ length: 60 }, (_, i) => [now + i * MIN, rec(2, i)]), 1e6);
    if (what === 'late') this.put(s, 3, [[END - 5 * DAY + 30_000, rec(3, 1)]], 1e6);
    if (what === 'again') this.put(s, 3, [[END - 2 * MIN, rec(3, 2)]], 1e6);
    if (what === 'many') for (let i = 0; i < 2000; i++) this.put(s, 4, [[END + i * MIN, rec(4, i)]], 1e6);
    if (what === 'now') { for (let d = 1; d <= DEV; d++) if (FULL[s]) this.x('SELECT data FROM pack WHERE channel = ? AND device = ? ORDER BY start DESC LIMIT 1', C, d); else if (s === 'idonly') this.x('SELECT data FROM rec WHERE channel = ? AND device = ? ORDER BY id DESC LIMIT 1', C, d); else this.x('SELECT data FROM rec WHERE channel = ? AND device = ? ORDER BY time DESC LIMIT 1', C, d); }
    if (what === 'day') out = this.span(s, END - DAY, END);
    if (what === 'month') out = this.span(s, END - 30 * DAY, END);
    if (what === 'since') { // all that came after the last look: ten of them
      if (s === 'row') for (let d = 1; d <= DEV; d++) this.x('SELECT time, data FROM rec WHERE channel = ? AND device = ? AND time >= ? ORDER BY time', C, d, END - 60 * MIN);
      if (s.startsWith('id')) out.n = this.x('SELECT id, time, data FROM rec WHERE id > ?', DAYS * 1440 * DEV - 10).length;
      if (FULL[s]) for (let d = 1; d <= DEV; d++) this.x('SELECT data FROM pack WHERE channel = ? AND device = ? AND start >= ? ORDER BY start', C, d, this.x('SELECT start FROM pack WHERE channel = ? AND device = ? AND start <= ? ORDER BY start DESC LIMIT 1', C, d, END - 2 * MIN)[0].start);
    }
    if (what === 'changed') out.n = s === 'packat' ? this.x('SELECT start FROM pack WHERE at > ?', 500_000).length : this.x('SELECT start FROM pack WHERE channel = ? AND start >= ? AND at > ?', C, END - 30 * DAY, 500_000).length;
    if (what === 'drop') { if (FULL[s]) this.x('DELETE FROM pack WHERE channel = ? AND device = 5 AND last < ?', C, END - 29 * DAY); else this.x('DELETE FROM rec WHERE channel = ? AND device = 5 AND time < ?', C, END - 29 * DAY); }
    return Response.json({ read: this.r, written: this.w, ...out });
  }
}
export default { fetch: (request, env) => env.BOX.getByName(new URL(request.url).searchParams.get('shape')).fetch(request) };
