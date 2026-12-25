// Check 25: how far the hub goes by itself. One worker: an entrance, one Object that holds the values, and one
// page deployed with it. Nothing else on the account, no extra key, nothing outside.
// The page (no values in it) is a plain file and needs no key. Everything that carries values is behind the key.
import { DurableObject } from 'cloudflare:workers';

const HOUR = 3600;
const pack = (points) => { const b = new Uint8Array(points.length * 6), v = new DataView(b.buffer); points.forEach(([s, x], i) => { v.setUint16(i * 6, s); v.setFloat32(i * 6 + 2, x); }); return b; };
const unpack = (blob, h) => { const u = new Uint8Array(blob), v = new DataView(u.buffer, u.byteOffset, u.byteLength), out = []; for (let i = 0; i < u.length; i += 6) out.push([h * HOUR + v.getUint16(i), Math.round(v.getFloat32(i + 2) * 100) / 100]); return out; };

export class Place extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS hours (name TEXT, h INTEGER, n INTEGER, lo REAL, hi REAL, sum REAL, pts BLOB, PRIMARY KEY (name, h)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (name TEXT, d INTEGER, n INTEGER, lo REAL, hi REAL, sum REAL, PRIMARY KEY (name, d)) WITHOUT ROWID');
  }
  /** Rows as a device sending one value a minute would leave them (the same shape as check 23). */
  seed({ name, from, hours, raw, days }) {
    let written = 0;
    for (let h = from; h < from + (hours ?? 0); h++) {
      const points = Array.from({ length: 60 }, (_, m) => [m * 60, 20 + 5 * Math.sin((h * 60 + m) / 229) + (m % 7) / 10]);
      const xs = points.map((p) => p[1]);
      written += this.sql.exec('INSERT OR REPLACE INTO hours VALUES (?, ?, 60, ?, ?, ?, ?)', name, h, Math.min(...xs), Math.max(...xs), xs.reduce((a, b) => a + b, 0), raw ? pack(points) : null).rowsWritten;
    }
    for (let d = Math.floor(from / 24); d < Math.floor(from / 24) + (days ?? 0); d++) written += this.sql.exec('INSERT OR REPLACE INTO days VALUES (?, ?, 1440, 15, 25, 28800)', name, d).rowsWritten;
    return { written };
  }
  /** kind: raw (every value), hours or days (summaries: lowest, highest, mean). */
  read(kind, names, from, hours) {
    let rowsRead = 0;
    const series = names.map((name) => {
      const q = kind === 'days'
        ? this.sql.exec('SELECT d * 86400 AS t, lo, hi, sum / n AS mean FROM days WHERE name = ? AND d >= ? AND d < ?', name, Math.floor(from / 24), Math.floor((from + hours) / 24))
        : this.sql.exec(`SELECT h, lo, hi, sum / n AS mean${kind === 'raw' ? ', pts' : ''} FROM hours WHERE name = ? AND h >= ? AND h < ?`, name, from, from + hours);
      const got = q.toArray();
      rowsRead += q.rowsRead;
      return { name, points: kind === 'raw' ? got.flatMap((r) => (r.pts ? unpack(r.pts, r.h) : [])) : got.map((r) => [r.t ?? r.h * HOUR, r.lo, r.hi, Math.round(r.mean * 100) / 100]) };
    });
    return { rowsRead, text: JSON.stringify({ kind, series }) };
  }
  /** A screen or a device connects and stays. The Object may sleep while they stay connected. */
  async fetch(request) {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [new URL(request.url).pathname === '/device' ? 'device' : 'viewer']);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  /** A value arrives from a device: every screen that is open gets it at once. Nothing is written here. */
  webSocketMessage(ws, message) {
    if (!this.ctx.getTags(ws).includes('device')) return;
    const m = JSON.parse(message), out = JSON.stringify({ n: m.n, t: Math.floor(Date.now() / 1000), v: m.v });
    let sent = 0;
    for (const screen of this.ctx.getWebSockets('viewer')) { try { screen.send(out); sent++; } catch { /* it has just gone */ } }
    ws.send(String(sent)); // for the check: how many screens were told
  }
  webSocketClose(ws) { try { ws.close(1000); } catch { /* already closed */ } }
  screens() { return this.ctx.getWebSockets('viewer').length; }
}

const notFound = () => new Response('not found', { status: 404 });
export default {
  async fetch(request, env) {
    const url = new URL(request.url), q = url.searchParams, p = url.pathname;
    const key = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? q.get('key');
    if (!env.CHECK_KEY || key !== env.CHECK_KEY) return notFound();
    const place = env.PLACE.get(env.PLACE.idFromName('home'));
    const names = Array.from({ length: Number(q.get('series') ?? 10) }, (_, i) => `s${i}`);
    const values = (r, keep) => new Response(r.text, { headers: { 'Content-Type': 'application/json', 'Cache-Control': keep, 'X-Rows-Read': String(r.rowsRead) } });
    if (p === '/live' || p === '/device') return request.headers.get('Upgrade') === 'websocket' ? place.fetch(request) : new Response('a WebSocket is expected', { status: 426 });
    if (p === '/seed' && request.method === 'POST') return Response.json(await place.seed(await request.json()));
    if (p === '/screens') return Response.json({ screens: await place.screens() });
    // One day, every value. A day that is over never changes: the browser may keep it for good. Today: for a minute.
    if (p === '/d/day') { const d = Number(q.get('d')); return values(await place.read('raw', names, d * 24, 24), d < Math.floor(Date.now() / 86_400_000) ? 'private, max-age=31536000, immutable' : 'private, max-age=60'); }
    // A longer stretch, as summaries. They change once an hour.
    if (p === '/d/range') return values(await place.read(q.get('kind') === 'days' ? 'days' : 'hours', names, Number(q.get('from')), Number(q.get('hours'))), 'private, max-age=3600');
    return notFound();
  },
};
