// Check 08: what happens at the free plan's daily limits for Durable Objects.
// One kind of object that can do each billed thing on its own: take a request and touch nothing, set an alarm,
// write rows, read rows. Every failure is caught and returned as text, so the check can see what an owner would see.
import { DurableObject } from 'cloudflare:workers';

const FAR = 30 * 86_400_000; // alarms are set a month ahead: none is meant to fire during the check
const tell = (e) => ({ error: String(e?.message ?? e).slice(0, 300), name: e?.name, retryable: e?.retryable, overloaded: e?.overloaded });

export class Meter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.bornAt = Date.now(); // memory only: a new value means the object was started again
  }

  nothing() { return { born: this.bornAt }; }

  /** Sets the alarm n times, one after the other. Each setAlarm() is billed as one row written. */
  async arm(n = 1) {
    let done = 0;
    try { for (; done < n; done++) await this.ctx.storage.setAlarm(Date.now() + FAR + done); } catch (e) { return { done, ...tell(e) }; }
    return { done };
  }

  /** Writes n rows with one statement. The table never grows past the largest n: the same rows are written again. */
  rows(n = 1) {
    try {
      const sql = this.ctx.storage.sql;
      sql.exec('CREATE TABLE IF NOT EXISTS pad (id INTEGER PRIMARY KEY, v INTEGER NOT NULL)');
      const cursor = sql.exec('WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c WHERE x < ?) INSERT OR REPLACE INTO pad (id, v) SELECT x, ? FROM c', n, Date.now());
      cursor.toArray();
      return { rowsWritten: cursor.rowsWritten, rowsRead: cursor.rowsRead };
    } catch (e) { return tell(e); }
  }

  count() {
    try {
      const sql = this.ctx.storage.sql;
      sql.exec('CREATE TABLE IF NOT EXISTS pad (id INTEGER PRIMARY KEY, v INTEGER NOT NULL)');
      const cursor = sql.exec('SELECT count(*) AS n FROM pad');
      const { n } = cursor.one();
      return { n, rowsRead: cursor.rowsRead };
    } catch (e) { return tell(e); }
  }

  /** Only reads: one SELECT, nothing that could count as a write. The table must exist already. */
  select() {
    try {
      const cursor = this.ctx.storage.sql.exec('SELECT count(*) AS n FROM pad');
      const { n } = cursor.one();
      return { n, rowsRead: cursor.rowsRead };
    } catch (e) { return tell(e); }
  }

  /** The key-value side of the same storage, read only. */
  async kvGet() { try { return { value: (await this.ctx.storage.get('k')) ?? null }; } catch (e) { return tell(e); } }

  async alarmAt() { try { return { at: await this.ctx.storage.getAlarm() }; } catch (e) { return tell(e); } }

  alarm() { /* setAlarm() needs this to exist */ }

  fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('not found', { status: 404 });
    const mode = new URL(request.url).searchParams.get('mode') ?? 'echo';
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [mode]); // the mode rides on the connection as a tag: nothing is stored
    return new Response(null, { status: 101, webSocket: client });
  }

  // echo: touches nothing.  arm: one setAlarm per message, as a watchdog that is pushed back on every message would.
  // A message may also name one thing to do ("op"): that is how the check reaches an object that is already
  // connected when no new connection can be made.
  async webSocketMessage(socket, text) {
    const [mode] = this.ctx.getTags(socket);
    const { n, op } = JSON.parse(text);
    let extra;
    if (op) { try { extra = { op, born: this.bornAt, result: await this.run(op) }; } catch (e) { extra = { op, result: tell(e) }; } }
    else if (mode === 'arm') { try { await this.ctx.storage.setAlarm(Date.now() + FAR + (n % 1000)); } catch (e) { extra = tell(e); } }
    socket.send(JSON.stringify({ ack: n, ...extra }));
  }

  run(op) {
    if (op === 'nothing') return this.nothing();
    if (op === 'select') return this.select();
    if (op === 'kvGet') return this.kvGet();
    if (op === 'getAlarm') return this.alarmAt();
    if (op === 'arm') return this.arm(1);
    if (op === 'write') return this.rows(1);
    return { error: `unknown op ${op}` };
  }

  webSocketClose(socket, code) {
    try { socket.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed already */ }
  }
}

const notFound = () => new Response('not found', { status: 404 });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function hasKey(request, env) {
  if (!env.CHECK_KEY) return false; // no key set: closed to everyone
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY));
}

export default {
  async fetch(request, env) {
    if (!(await hasKey(request, env))) return notFound();
    const url = new URL(request.url);
    const meter = (name) => env.METER.getByName(name);
    const safe = async (f) => { try { return await f(); } catch (e) { return tell(e); } };
    const name = url.searchParams.get('o') ?? '';
    const n = Number(url.searchParams.get('n') ?? '1');

    if (url.pathname === '/nothing') return Response.json({ worker: 'ok' });
    const ws = /^\/ws\/([a-z0-9-]{1,40})$/.exec(url.pathname);
    if (ws) { try { return await meter(ws[1]).fetch(request); } catch (e) { return Response.json(tell(e), { status: 503 }); } }
    if (!/^[a-z0-9-]{1,40}$/.test(name)) return notFound();
    if (url.pathname === '/rows' && request.method === 'POST') return Response.json(await safe(() => meter(name).rows(n)));
    if (url.pathname === '/arm' && request.method === 'POST') return Response.json(await safe(() => meter(name).arm(n)));
    if (url.pathname === '/probe') {
      // Each billed thing on its own, so that it shows which of them stops.
      const o = meter(name);
      return Response.json({
        plain: await safe(() => o.nothing()),
        read: await safe(() => o.count()),
        select: await safe(() => o.select()),
        kvGet: await safe(() => o.kvGet()),
        getAlarm: await safe(() => o.alarmAt()),
        write: await safe(() => o.rows(1)),
        alarm: await safe(() => o.arm(1)),
        fresh: await safe(() => meter(url.searchParams.get('fresh') ?? `${name}-fresh`).nothing()),
      });
    }
    return notFound();
  },
};
