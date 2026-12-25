// One object for one device. It holds the device's state, its connection and its own clock.
//
// Three ways to store what a device sends, to see what each costs in rows written
// (the free plan counts rows written per day, and setAlarm() counts as one row):
//   naive   - one row for the state, one for "last seen", and the alarm is set again on every message
//   merged  - one row holds both; the alarm is set again only when it fires
//   changed - writes only when the state really changed; "last seen" lives in the connection's attachment
import { DurableObject } from 'cloudflare:workers';

// Local only: counters the check reads. They live in the process, not in any object, so sleep does not clear them.
let built = 0;
const alarmLog = [];
export const constructed = () => built;
export const alarms = () => alarmLog;

export class Device extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    built++;
    // Memory only. Both start again when the object wakes from sleep, which is how the check sees a wake.
    this.bornAt = Date.now();
    this.handled = 0;
    this.silence = Number(env.SILENCE_MS);
    // Answered by the runtime itself: a ping does not wake the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID');
  }

  get id() { return this.ctx.id.name; }

  read(key) {
    const rows = this.ctx.storage.sql.exec('SELECT value FROM kv WHERE key = ?', key).toArray();
    return rows.length ? JSON.parse(rows[0].value) : undefined;
  }

  write(cost, key, value) {
    const cursor = this.ctx.storage.sql.exec(
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value),
    );
    cursor.toArray();
    cost.rows += cursor.rowsWritten;
  }

  async arm(cost, at) {
    await this.ctx.storage.setAlarm(at);
    cost.rows += 1; // billed as one row written
    cost.alarmsSet += 1;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const mode = url.searchParams.get('mode') ?? 'merged';

    if (url.pathname.endsWith('/desired') && request.method === 'PUT') {
      // The owner's side: store what the device should become, and push it at once if the device is connected.
      const cost = { rows: 0, alarmsSet: 0, registryRows: 0 };
      const desired = await request.json();
      this.write(cost, 'desired', desired);
      const sockets = this.ctx.getWebSockets();
      for (const s of sockets) s.send(JSON.stringify({ desired, born: this.bornAt }));
      return Response.json({ pushedTo: sockets.length, ...cost });
    }

    if (request.headers.get('Upgrade') === 'websocket') {
      // The fast road: stay connected. The object may sleep while the connection stays open.
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ mode, connectedAt: Date.now(), lastSeen: Date.now() });
      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === 'POST') {
      // The slow road: one round trip, for devices that sleep. Same handling, same answer.
      return Response.json(await this.apply(await request.json(), 'merged', null));
    }

    return new Response('not found', { status: 404 });
  }

  async webSocketMessage(socket, text) {
    const who = socket.deserializeAttachment();
    const answer = await this.apply(JSON.parse(text), who.mode, socket);
    socket.send(JSON.stringify({ ...answer, connectedAt: who.connectedAt }));
  }

  webSocketClose(socket, code) {
    try { socket.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed already */ }
  }

  /** Takes what a device sent, by either road, and returns what it should know. */
  async apply(message, mode, socket) {
    const cost = { rows: 0, alarmsSet: 0, registryRows: 0 };
    const now = Date.now();
    this.handled++;

    if (mode === 'naive') {
      this.write(cost, 'reported', message.reported);
      this.write(cost, 'lastSeen', now);
      await this.arm(cost, now + this.silence);
    } else if (mode === 'merged') {
      this.write(cost, 'device', { reported: message.reported, lastSeen: now });
    } else {
      const stored = this.read('device');
      if (JSON.stringify(stored?.reported) !== JSON.stringify(message.reported)) {
        this.write(cost, 'device', { reported: message.reported, lastSeen: now });
      }
      socket.serializeAttachment({ ...socket.deserializeAttachment(), lastSeen: now });
    }

    // First message ever, or back from offline: tell the registry, and make sure the silence alarm is waiting.
    if (this.read('online') !== true) {
      this.write(cost, 'online', true);
      cost.registryRows += await this.env.REGISTRY.getByName('all').mark(this.id, true);
    }
    if (mode !== 'naive' && (await this.ctx.storage.getAlarm()) === null) await this.arm(cost, now + this.silence);

    return { ack: message.n, desired: this.read('desired') ?? null, born: this.bornAt, handled: this.handled, ...cost };
  }

  lastSeen() {
    const stored = this.read('device')?.lastSeen ?? this.read('lastSeen') ?? 0;
    const live = this.ctx.getWebSockets().map((s) => s.deserializeAttachment()?.lastSeen ?? 0);
    return Math.max(stored, ...live);
  }

  /** The object's own clock. It fires once per silence period, not once per message. */
  async alarm() {
    const cost = { rows: 0, alarmsSet: 0, registryRows: 0 };
    const last = this.lastSeen();
    const offline = Date.now() - last >= this.silence;
    if (offline) {
      // Nothing to wait for until the device talks again, so the alarm is not set.
      this.write(cost, 'online', false);
      cost.registryRows += await this.env.REGISTRY.getByName('all').mark(this.id, false);
    } else {
      await this.arm(cost, last + this.silence);
    }
    alarmLog.push({ id: this.id ?? null, at: Date.now(), born: this.bornAt, last, offline, rows: cost.rows, registryRows: cost.registryRows });
    if (alarmLog.length > 500) alarmLog.shift(); // a counter for the check, not a record: keep it small
  }
}
