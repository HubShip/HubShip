// Check 12: what does it cost to keep a device's values, one a minute, for months?
// One object per device. Three ways of keeping the same values:
//
//   each     one SQL row for every value
//   hour     one SQL row for every hour, rewritten each time a value is added to it
//   buffer   values wait in the WebSocket's attachment (no SQL), and are written as one row when the hour
//            is over, when the buffer is full (?cap=), or when the connection closes
//
// Every answer carries the rows that message wrote and read, as the SQL cursor counted them.
import { DurableObject } from 'cloudflare:workers';

const f32 = (values) => new Uint8Array(new Float32Array(values).buffer);
// A room temperature: a slow wave and a little noise, two decimals. The same line is in check.mjs.
const value = (t) => Math.round((21 + 4 * Math.sin(t / 229) + ((t * 7919) % 100) / 250) * 100) / 100;

export class Recorder extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.born = Date.now();
    this.sql = ctx.storage.sql;
    this.plainJoin = false; // only for showing what goes wrong, see addToHour
    this.sql.exec('CREATE TABLE IF NOT EXISTS points (t INTEGER PRIMARY KEY, v REAL NOT NULL)');
    // One row an hour: how many values, lowest, highest, sum (the summary that is kept), and the values themselves
    // as 4-byte floats (the detail that is dropped after a while).
    this.sql.exec('CREATE TABLE IF NOT EXISTS hours (h INTEGER PRIMARY KEY, n INTEGER NOT NULL, lo REAL NOT NULL, hi REAL NOT NULL, sum REAL NOT NULL, pts BLOB)');
  }

  /** Runs one statement and adds what it cost to tally. */
  run(tally, query, ...args) {
    const cursor = this.sql.exec(query, ...args);
    const rows = cursor.toArray();
    tally.w += cursor.rowsWritten;
    tally.r += cursor.rowsRead;
    return rows;
  }

  /**
   * Adds values to the row of hour h, making the row if it is not there. One row written.
   * SQLite's || gives TEXT even when both sides are BLOBs, and the bytes then read back as a broken string.
   * Hence the CAST. (plainJoin leaves it out, to show what goes wrong.)
   */
  addToHour(tally, h, values) {
    if (!values.length) return;
    const joined = this.plainJoin ? 'pts || excluded.pts' : 'CAST(pts || excluded.pts AS BLOB)';
    this.run(tally, `INSERT INTO hours (h, n, lo, hi, sum, pts) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (h) DO UPDATE SET n = n + excluded.n, lo = min(lo, excluded.lo), hi = max(hi, excluded.hi), sum = sum + excluded.sum, pts = ${joined}`,
      h, values.length, Math.min(...values), Math.max(...values), values.reduce((a, b) => a + b, 0), f32(values));
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('not found', { status: 404 });
    const url = new URL(request.url);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [url.searchParams.get('mode') ?? 'each']);
    server.serializeAttachment({ cap: Number(url.searchParams.get('cap') ?? '60'), h: null, pts: [] });
    return new Response(null, { status: 101, webSocket: client });
  }

  /** One value. a is what waits in the attachment (used by "buffer" only). */
  take(mode, a, t, v, tally) {
    const h = Math.floor(t / 60);
    if (mode === 'each') this.run(tally, 'INSERT OR REPLACE INTO points (t, v) VALUES (?, ?)', t, v);
    else if (mode === 'hour') this.addToHour(tally, h, [v]);
    else {
      if (a.h !== null && a.h !== h) { this.addToHour(tally, a.h, a.pts); a.pts = []; }
      a.h = h;
      a.pts.push(v);
      if (a.pts.length >= a.cap) { this.addToHour(tally, a.h, a.pts); a.pts = []; }
    }
  }

  webSocketMessage(ws, message) {
    const { n, t, v } = JSON.parse(message); // t: minutes since some start, given by the sender so a day can be played in seconds
    const [mode] = this.ctx.getTags(ws);
    const tally = { w: 0, r: 0 };
    let extra = {};
    try {
      if (mode === 'grow' || mode === 'grow32') {
        // How much fits in an attachment? Keeps adding until it is refused.
        const a = ws.deserializeAttachment();
        const pts = mode === 'grow32' ? new Float32Array([...(a.pts ?? []), v]) : [...(a.pts ?? []), v];
        ws.serializeAttachment({ ...a, pts });
        extra = { held: pts.length };
      } else if (mode === 'buffer') {
        const a = ws.deserializeAttachment();
        this.take(mode, a, t, v, tally);
        ws.serializeAttachment(a);
        extra = { waiting: a.pts.length };
      } else this.take(mode, null, t, v, tally);
    } catch (e) { extra = { error: String(e?.message ?? e).slice(0, 200) }; }
    ws.send(JSON.stringify({ ack: n, born: this.born, ...tally, ...extra }));
  }

  /**
   * Many values at once, through the same path, without a message for each: on this machine every message
   * that writes waits about 50 ms for the disk, so 30 days of messages would take half an hour for each layout.
   */
  fill(mode, cap, from, count, plainJoin = false) {
    this.plainJoin = plainJoin;
    const tally = { w: 0, r: 0 };
    const a = { cap, h: null, pts: [] };
    for (let t = from; t < from + count; t++) this.take(mode, a, t, value(t), tally);
    if (mode === 'buffer' && a.h !== null) this.addToHour(tally, a.h, a.pts);
    return tally;
  }

  webSocketClose(ws, code) {
    // Whatever still waits is written before the connection is gone.
    const [mode] = this.ctx.getTags(ws);
    if (mode === 'buffer') {
      const a = ws.deserializeAttachment();
      if (a.h !== null) this.addToHour({ w: 0, r: 0 }, a.h, a.pts);
    }
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed already */ }
  }

  size() { return { bytes: this.sql.databaseSize }; }

  /** What SQLite thinks the stored values are: blob or text, and how many bytes. */
  kinds() { return this.sql.exec('SELECT typeof(pts) AS kind, count(*) AS rows, sum(length(pts)) AS bytes FROM hours GROUP BY 1').toArray(); }

  /** The values of 24 hours from hour h0, for a graph. */
  day(mode, h0) {
    const tally = { w: 0, r: 0 };
    const rows = mode === 'each'
      ? this.run(tally, 'SELECT t, v FROM points WHERE t >= ? AND t < ?', h0 * 60, (h0 + 24) * 60)
      : this.run(tally, 'SELECT h, pts FROM hours WHERE h >= ? AND h < ?', h0, h0 + 24);
    const values = mode === 'each' ? rows.length : rows.reduce((sum, row) => sum + (row.pts ? row.pts.byteLength / 4 : 0), 0);
    return { ...tally, rows: rows.length, values };
  }

  /** One line an hour (lowest, highest, average) for hours h0 to h1. */
  summary(mode, h0, h1) {
    const tally = { w: 0, r: 0 };
    const rows = mode === 'each'
      ? this.run(tally, 'SELECT t / 60 AS h, count(*) AS n, min(v) AS lo, max(v) AS hi, avg(v) AS mean FROM points WHERE t >= ? AND t < ? GROUP BY 1', h0 * 60, h1 * 60)
      : this.run(tally, 'SELECT h, n, lo, hi, sum / n AS mean FROM hours WHERE h >= ? AND h < ?', h0, h1);
    return { ...tally, rows: rows.length, first: rows[0] ?? null };
  }

  /** Drops the detail older than hour h1. The summary stays (for "each" there is none to keep: the rows are gone). */
  expire(mode, h1) {
    const tally = { w: 0, r: 0 };
    if (mode === 'each') this.run(tally, 'DELETE FROM points WHERE t < ?', h1 * 60);
    else this.run(tally, 'UPDATE hours SET pts = NULL WHERE h < ? AND pts IS NOT NULL', h1);
    return { ...tally, bytesAfter: this.sql.databaseSize };
  }

  /** The stored values of one hour, to see that nothing was lost. */
  hour(h) {
    const [row] = this.sql.exec('SELECT n, typeof(pts) AS kind, pts FROM hours WHERE h = ?', h).toArray();
    if (!row) return null;
    const values = row.pts instanceof ArrayBuffer ? [...new Float32Array(row.pts)].map((v) => Math.round(v * 100) / 100) : null;
    return { n: row.n, kind: row.kind, values };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ws = /^\/d\/([a-z0-9-]{1,40})$/.exec(url.pathname);
    if (ws) return env.RECORDER.getByName(ws[1]).fetch(request);
    const o = url.searchParams.get('o') ?? '';
    if (!/^[a-z0-9-]{1,40}$/.test(o)) return new Response('not found', { status: 404 });
    const stub = env.RECORDER.getByName(o);
    const mode = url.searchParams.get('mode') ?? 'each';
    const num = (k) => Number(url.searchParams.get(k) ?? '0');
    if (url.pathname === '/ready') return Response.json({ ok: true });
    if (url.pathname === '/size') return Response.json(await stub.size());
    if (url.pathname === '/kinds') return Response.json(await stub.kinds());
    if (url.pathname === '/plain-fill') return Response.json(await stub.fill('hour', 60, num('from'), num('count'), true));
    if (url.pathname === '/fill') return Response.json(await stub.fill(mode, num('cap') || 60, num('from'), num('count')));
    if (url.pathname === '/day') return Response.json(await stub.day(mode, num('h0')));
    if (url.pathname === '/summary') return Response.json(await stub.summary(mode, num('h0'), num('h1')));
    if (url.pathname === '/expire') return Response.json(await stub.expire(mode, num('h1')));
    if (url.pathname === '/hour') return Response.json(await stub.hour(num('h')));
    return new Response('not found', { status: 404 });
  },
};
