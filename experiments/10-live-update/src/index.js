// Check 10: what a new deployment does to objects that are running and to connections that are open.
// Every answer says which version of the code wrote it, and when that object was last built in memory.
import { DurableObject } from 'cloudflare:workers';

// Set when deploying (--define VERSION:'"v2"'), so each deployment really is different code.
const version = typeof VERSION === 'string' ? VERSION : 'dev';

export class Live extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.born = Date.now(); // memory only: a new value means the object was built again
    this.count = 0; // memory only: answers since it was built
  }

  who() {
    return { version, born: this.born, count: ++this.count };
  }

  /** A request that stays in flight for a while. */
  async slow(seconds) {
    await scheduler.wait(seconds * 1000);
    return this.who();
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('not found', { status: 404 });
    const [client, server] = Object.values(new WebSocketPair());
    if (new URL(request.url).searchParams.get('kind') === 'plain') {
      // An ordinary WebSocket: the object cannot hibernate while this is open.
      server.accept();
      server.addEventListener('message', (e) => {
        server.send(JSON.stringify({ ...JSON.parse(e.data), ...this.who(), openedBy: version }));
      });
    } else {
      // A WebSocket the object can sleep under. What is attached here is all the next version gets to know.
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ openedBy: version });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    ws.send(JSON.stringify({ ...JSON.parse(message), ...this.who(), ...ws.deserializeAttachment() }));
  }

  webSocketClose(ws, code, reason) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, reason); } catch { /* closed already */ }
  }
}

const notFound = () => new Response('not found', { status: 404 });
const tell = (e) => ({ error: String(e?.message ?? e).slice(0, 200) });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
async function hasKey(request, env) {
  if (!env.CHECK_KEY) return false; // no key set: closed to everyone
  const given = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY));
}

export default {
  async fetch(request, env) {
    if (!(await hasKey(request, env))) return notFound();
    const url = new URL(request.url);
    const safe = async (f) => { try { return await f(); } catch (e) { return tell(e); } };

    if (url.pathname === '/version') return Response.json({ worker: version });
    const ws = /^\/ws\/([a-z0-9-]{1,40})$/.exec(url.pathname);
    if (ws) { try { return await env.LIVE.getByName(ws[1]).fetch(request); } catch (e) { return Response.json(tell(e), { status: 503 }); } }
    const name = url.searchParams.get('o') ?? '';
    if (!/^[a-z0-9-]{1,40}$/.test(name)) return notFound();
    // The door and the object answer in one reply, so a new door talking to an old object shows.
    if (url.pathname === '/ask') return Response.json({ worker: version, object: await safe(() => env.LIVE.getByName(name).who()) });
    if (url.pathname === '/slow') {
      const seconds = Math.min(Number(url.searchParams.get('s') ?? '1'), 600);
      return Response.json({ worker: version, object: await safe(() => env.LIVE.getByName(name).slow(seconds)) });
    }
    return notFound();
  },
};
