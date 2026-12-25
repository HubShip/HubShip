// Check 23: which ways of getting collected values onto a dashboard can be built here at all.
// One Object holds values the way the product does (one row for a name and an hour: a summary and the values
// themselves, 6 bytes each), and this entrance tries each way of reading them, of keeping what was read, and of
// handing it out. Everything is behind a key; without it, every path is "not found".
import { DurableObject } from 'cloudflare:workers';

const HOUR = 3600;
const pack = (points) => { const b = new Uint8Array(points.length * 6), v = new DataView(b.buffer); points.forEach(([s, x], i) => { v.setUint16(i * 6, s); v.setFloat32(i * 6 + 2, x); }); return b; };
const unpack = (blob, h) => { const u = new Uint8Array(blob), v = new DataView(u.buffer, u.byteOffset, u.byteLength), out = []; for (let i = 0; i < u.length; i += 6) out.push([h * HOUR + v.getUint16(i), Math.round(v.getFloat32(i + 2) * 100) / 100]); return out; };

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS hours (name TEXT, h INTEGER, n INTEGER, lo REAL, hi REAL, sum REAL, pts BLOB, PRIMARY KEY (name, h)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (name TEXT, d INTEGER, n INTEGER, lo REAL, hi REAL, sum REAL, PRIMARY KEY (name, d)) WITHOUT ROWID');
    this.sql.exec('CREATE TABLE IF NOT EXISTS kept (id TEXT PRIMARY KEY, body BLOB) WITHOUT ROWID');
  }
  /** Rows as a device sending one value a minute would leave them. raw: with the values themselves, or the summary only. */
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
  /** What a dashboard asks for when it is opened. kind: raw (every value), hours or days (summaries). */
  #read(kind, names, from, hours) {
    let rows = 0;
    const series = names.map((name) => {
      const q = kind === 'days'
        ? this.sql.exec('SELECT d * 86400 AS t, lo, hi, sum / n AS mean FROM days WHERE name = ? AND d >= ? AND d < ?', name, Math.floor(from / 24), Math.floor((from + hours) / 24))
        : this.sql.exec(`SELECT h, lo, hi, sum / n AS mean${kind === 'raw' ? ', pts' : ''} FROM hours WHERE name = ? AND h >= ? AND h < ?`, name, from, from + hours);
      const got = q.toArray();
      rows += q.rowsRead;
      return { name, points: kind === 'raw' ? got.flatMap((r) => (r.pts ? unpack(r.pts, r.h) : [])) : got.map((r) => [r.t ?? r.h * HOUR, r.lo, r.hi, Math.round(r.mean * 100) / 100]) };
    });
    return { rows, series };
  }
  read(kind, names, from, hours) {
    const { rows, series } = this.#read(kind, names, from, hours), text = JSON.stringify(series);
    return { rowsRead: rows, points: series.reduce((n, s) => n + s.points.length, 0), bytes: text.length };
  }
  /** Made ahead: what a dashboard shows for one stretch of time, kept as one row. Reading it later is one row and no work. */
  build(id, kind, names, from, hours) {
    const { rows, series } = this.#read(kind, names, from, hours), body = new TextEncoder().encode(JSON.stringify(series));
    const w = this.sql.exec('INSERT OR REPLACE INTO kept VALUES (?, ?)', id, body);
    return { rowsRead: rows, rowsWritten: w.rowsWritten, bytes: body.length };
  }
  kept(id) { const q = this.sql.exec('SELECT body FROM kept WHERE id = ?', id), r = q.toArray()[0]; return r ? { body: new Uint8Array(r.body), rowsRead: q.rowsRead } : null; }
  /** How large may one kept row be? */
  big(bytes) {
    try { this.sql.exec('INSERT OR REPLACE INTO kept VALUES (?, ?)', 'big', new Uint8Array(bytes)); const back = this.sql.exec('SELECT length(body) AS n FROM kept WHERE id = ?', 'big').one().n; this.sql.exec('DELETE FROM kept WHERE id = ?', 'big'); return { bytes, kept: back === bytes }; } catch (e) { return { bytes, kept: false, why: String(e.message).slice(0, 160) }; }
  }
  /** Made by the clock, with nobody asking: the Object wakes itself, builds, and sleeps again. */
  async wake(inSeconds, job) { await this.ctx.storage.put('job', job); await this.ctx.storage.setAlarm(Date.now() + inSeconds * 1000); return { set: true }; }
  async alarm() { const j = await this.ctx.storage.get('job'); if (j) { const made = this.build(j.id, j.kind, j.names, j.from, j.hours); await this.ctx.storage.put('woke', { at: Date.now(), ...made }); } }
  async woke() { return (await this.ctx.storage.get('woke')) ?? null; }
}

const notFound = () => new Response('not found', { status: 404 });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
const json = (x, headers = {}) => Response.json(x, { headers: { 'Cache-Control': 'no-store', ...headers } });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? url.searchParams.get('key') ?? '';
    if (!env.CHECK_KEY || !crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY))) return notFound();
    const board = env.BOARD.getByName('main'), p = url.pathname, n = (k, d) => Number(url.searchParams.get(k) ?? d), id = url.searchParams.get('id') ?? 'x';
    const names = Array.from({ length: n('series', 1) }, (_, i) => `s${i}`);
    if (p === '/seed') return json(await board.seed(await request.json()));
    if (p === '/read') return json(await board.read(url.searchParams.get('kind'), names, n('from', 0), n('hours', 24)));
    if (p === '/build') return json(await board.build(id, url.searchParams.get('kind'), names, n('from', 0), n('hours', 24)));
    if (p === '/kept') { const k = await board.kept(id); return k ? new Response(k.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Rows-Read': String(k.rowsRead) } }) : notFound(); }
    if (p === '/big') return json(await board.big(n('bytes', 1000)));
    if (p === '/wake') return json(await board.wake(n('in', 5), { id, kind: 'raw', names, from: n('from', 0), hours: n('hours', 24) }));
    if (p === '/woke') return json(await board.woke());
    // Kept outside the Object: a key-value store. Reading it does not wake the Object.
    if (p === '/kv/put') { const k = await board.kept(id); if (!k) return notFound(); try { await env.KV.put(`kept:${id}`, k.body); return json({ put: k.body.length }); } catch (e) { return json({ put: false, why: String(e.message).slice(0, 200) }); } }
    if (p === '/kv/get') { const body = await env.KV.get(`kept:${id}`, 'arrayBuffer'); return body ? new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }) : notFound(); }
    // Kept in front of the entrance: Cloudflare's cache. Does it remember anything at this kind of address?
    if (p === '/cache') {
      const key = new Request(`${url.origin}/cache-entry/${id}`), had = await caches.default.match(key);
      if (had) return json({ hit: true, made: await had.text() });
      const made = String(Date.now());
      ctx.waitUntil(caches.default.put(key, new Response(made, { headers: { 'Cache-Control': 'public, max-age=3600' } })));
      return json({ hit: false, made });
    }
    // Does anything in front of the entrance remember an answer by itself, when the answer says it may be kept?
    if (p === '/edge') return new Response(String(Math.random()), { headers: { 'Cache-Control': 'public, max-age=3600' } });
    // What a browser may keep for good: a day that is over does not change.
    if (p === '/fixed') return new Response(JSON.stringify({ made: Math.random() }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=31536000, immutable' } });
    if (p === '/today') return new Response(JSON.stringify({ made: Math.random() }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=10' } });
    if (p === '/page') return new Response('<!doctype html><title>check 23</title><p>page</p>', { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' } });
    // A file that was deployed with the worker, handed out only behind the key.
    if (p === '/gated') return env.ASSETS.fetch(new Request(`${url.origin}/static/page.html`));
    if (p === '/assets-can') return json({ methods: Object.getOwnPropertyNames(Object.getPrototypeOf(env.ASSETS)).filter((m) => m !== 'constructor') });
    return notFound();
  },
};
