// Check 19: how long from a button to the lamp, and until a whole group has heard?
// Three ways for a press to reach the lamps:
//   place   one Object holds every connection
//   mix     each device has its own Object; one Object in the middle knows who is meant
//   own     the same, and the rule that joins button and lamp is one more Object on the way
// Every lamp's Object writes what it should be before it sends (one row), as the real thing would.
import { DurableObject } from 'cloudflare:workers';

export class Cell extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.born = Date.now();
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS wish (dev TEXT PRIMARY KEY, value TEXT)');
  }
  cell(name) { return this.env.CELL.getByName(name); }
  async fetch(request) {
    const url = new URL(request.url);
    const [client, server] = Object.values(new WebSocketPair());
    const about = { run: url.searchParams.get('run'), dev: url.searchParams.get('dev'), way: url.searchParams.get('way') };
    this.ctx.acceptWebSocket(server, [about.dev]);
    server.serializeAttachment(about);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, text) {
    const about = ws.deserializeAttachment(), { run, way } = about, { press, to, noise, limit } = JSON.parse(text);
    if (noise) {
      // A device gone wild. Each message costs what a value costs: a look at the store. With a limit, one that says
      // more than that many in ten seconds is cut off.
      if (limit) {
        const now = Date.now();
        if (!about.since || now - about.since > 10_000) { about.since = now; about.n = 0; }
        ws.serializeAttachment(about);
        if (++about.n > limit) { ws.close(4008, 'too many'); return; }
        ws.serializeAttachment(about);
      }
      this.ctx.storage.sql.exec('SELECT value FROM wish WHERE dev = ?', about.dev).toArray();
      return;
    }
    if (way === 'place') this.light(to, press);
    else if (way === 'mix') await this.cell(`${run}/middle`).spread(run, to, press);
    else await this.cell(`${run}/rule`).act(run, to, press);
    ws.send(JSON.stringify({ done: press }));
  }
  act(run, to, press) { return this.cell(`${run}/middle`).spread(run, to, press); }
  spread(run, to, press) { return Promise.all(to.map((dev) => this.cell(`${run}/dev/${dev}`).light([dev], press))); }
  light(devs, press) {
    for (const dev of devs) {
      this.ctx.storage.sql.exec('INSERT INTO wish (dev, value) VALUES (?, ?) ON CONFLICT (dev) DO UPDATE SET value = excluded.value', dev, String(press));
      for (const s of this.ctx.getWebSockets(dev)) s.send(JSON.stringify({ light: press, dev }));
    }
    return this.born;
  }
  async wipe() { for (const s of this.ctx.getWebSockets()) s.close(1000, 'over'); await this.ctx.storage.deleteAll(); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), q = (k) => url.searchParams.get(k);
    if (request.headers.get('Authorization') !== `Bearer ${env.CHECK_KEY}`) return new Response('not found\n', { status: 404 });
    if (url.pathname === '/ready') return Response.json({ ok: true, colo: request.cf?.colo ?? null });
    const home = q('way') === 'place' ? `${q('run')}/place` : `${q('run')}/dev/${q('dev')}`;
    if (request.headers.get('Upgrade') === 'websocket') return env.CELL.getByName(home).fetch(request);
    if (url.pathname === '/wipe') { await env.CELL.getByName(home).wipe(); return Response.json({ ok: true }); }
    return new Response('not found\n', { status: 404 });
  },
};
