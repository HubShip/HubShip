// A program of your own, somewhere else, that an Automation calls (the action "call"). Here it is a small Worker; anything that
// answers HTTPS will do. It shows the three things such a program has to get right:
//
//   1. It lets in only the Automation: a secret that both sides know (Authorization: Bearer …).
//   2. The same call may arrive twice (the answer got lost, and it was tried again): it acts once.
//   3. How it answers decides what happens next: 2xx is done; 5xx, 429 and 408 are tried again; the rest is final.
//
// What it does with the call is the part to replace: it reads the devices with an API key (HUBSHIP), and writes a line.
import { DurableObject } from 'cloudflare:workers';

const DAY = 86_400_000;

/** Remembers which calls were already done, for a day. */
export class Once extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS done (key TEXT PRIMARY KEY, at INTEGER NOT NULL)');
  }
  /** True the first time a key is seen. */
  first(key) {
    this.ctx.storage.sql.exec('DELETE FROM done WHERE at < ?', Date.now() - DAY);
    return this.ctx.storage.sql.exec('INSERT OR IGNORE INTO done (key, at) VALUES (?, ?) RETURNING key', key, Date.now()).toArray().length > 0;
  }
  /** It did not work after all: the next try may do it. */
  forget(key) { this.ctx.storage.sql.exec('DELETE FROM done WHERE key = ?', key); }
}

async function same(a, b) {
  const hash = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = [await hash(a), await hash(b)];
  return crypto.subtle.timingSafeEqual(x, y);
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST' || !env.TOKEN || !(await same(request.headers.get('Authorization') ?? '', `Bearer ${env.TOKEN}`))) return new Response('not found\n', { status: 404 });
    const key = request.headers.get('Idempotency-Key');
    if (!key) return Response.json({ error: 'which call?' }, { status: 400 });
    const what = await request.json().catch(() => null);
    const once = env.ONCE.getByName('once');
    if (!(await once.first(key))) return Response.json({ ok: true, again: true });
    try {
      // ---- replace from here ----
      const devices = env.HUBSHIP ? (await (await fetch(`${env.HUBSHIP}/devices`)).json()).devices : [];
      console.log('called with', JSON.stringify(what), 'and these are the devices:', devices.map((d) => `${d.name ?? d.identifier ?? d.id} ${d.connected ? 'connected' : d.seen}`).join(', ') || 'none');
      // ---- to here ----
      return Response.json({ ok: true });
    } catch (e) {
      await once.forget(key);
      return Response.json({ error: e.message }, { status: 500 }); // it will be tried again
    }
  },
};
