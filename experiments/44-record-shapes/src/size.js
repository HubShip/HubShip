// Check 44, second part: a row is full at so many bytes, not at so many records. What one more record costs, and what a long graph reads.
import { DurableObject } from 'cloudflare:workers';
const MIN = 60_000, DAY = 1440 * MIN, END = Date.parse('2027-01-01T00:00:00Z'), DEV = 5, DAYS = 30;
const rec = (d, k, big) => ({ temp: 20 + d + (k % 10) / 10, humidity: 40 + (k % 20), battery: 88, ...(big ? { note: 'x'.repeat(big) } : {}) });
const one = (d, k, big) => `[${END - DAYS * DAY + k * MIN},${JSON.stringify(rec(d, k, big))}]`;
export class Box extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; }
  x(q, ...a) { const c = this.sql.exec(q, ...a), rows = c.toArray(); this.r += c.rowsRead; this.w += c.rowsWritten; return rows; }
  async fetch(request) {
    const q = new URL(request.url).searchParams, what = q.get('do'), cap = Number(q.get('cap')), big = Number(q.get('big') ?? 0), times = Number(q.get('times') ?? 1); this.r = this.w = 0; let out = {};
    if (what === 'make') { // thirty days of five devices, and device 9: one row, half full
      this.sql.exec('DROP TABLE IF EXISTS pack'); this.sql.exec('CREATE TABLE pack (channel INTEGER NOT NULL, device INTEGER NOT NULL, start INTEGER NOT NULL, last INTEGER NOT NULL, data TEXT NOT NULL, UNIQUE (channel, device, start))');
      const days = big ? 3 : DAYS; let most = 0;
      for (const d of [1, 2, 3, 4, 5]) { let list = [], size = 0, from = 0; const put = (to) => { this.sql.exec('INSERT INTO pack VALUES (1, ?, ?, ?, ?)', d, from, to, list.join(',')); most = Math.max(most, list.length); list = []; size = 0; from = to + 1; }; for (let k = 0; k < days * 1440; k++) { const t = one(d, k, big); if (size + t.length + 1 > cap && list.length) put(k - 1); list.push(t); size += t.length + 1; } if (list.length) put(days * 1440 - 1); }
      const half = []; for (let k = 0, size = 0; size < cap / 2 || !k; k++) { const t = one(9, k, big); half.push(t); size += t.length + 1; } this.sql.exec('INSERT INTO pack VALUES (1, 9, 0, ?, ?)', half.length, half.join(',')); out = { most };
    }
    if (what === 'add') for (let i = 0; i < times; i++) { this.x("UPDATE pack SET data = data || ',' || ?, last = ? WHERE channel = 1 AND device = 9 AND start = 0", one(9, i, 0), i); if (q.get('each')) await this.ctx.storage.sync(); } // each: as when they come one by one
    if (what === 'late') for (let i = 0; i < times; i++) { const [{ start, data }] = this.x('SELECT start, data FROM pack WHERE channel = 1 AND device = 1 AND start <= 100 ORDER BY start DESC LIMIT 1'), list = JSON.parse(`[${data}]`); list[Math.floor(list.length / 2)][1].temp = i; this.x('UPDATE pack SET data = ? WHERE channel = 1 AND device = 1 AND start = ?', JSON.stringify(list).slice(1, -1), start); }
    if (what === 'span') { let n = 0, bytes = 0; const from = Number(q.get('from')); for (let d = 1; d <= DEV; d++) { const first = this.x('SELECT start FROM pack WHERE channel = 1 AND device = ? AND start <= ? ORDER BY start DESC LIMIT 1', d, from)[0]?.start ?? 0; for (const r of this.x('SELECT data FROM pack WHERE channel = 1 AND device = ? AND start >= ? ORDER BY start', d, first)) { bytes += r.data.length; for (const [, v] of JSON.parse(`[${r.data}]`)) n += v.temp > 0; } } out = { n, bytes }; }
    return Response.json({ read: this.r, written: this.w, ...out });
  }
}
export default { fetch: (request, env) => env.BOX.getByName(new URL(request.url).searchParams.get('cap')).fetch(request) };
