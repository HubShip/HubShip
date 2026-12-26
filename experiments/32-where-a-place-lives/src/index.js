// Check 32: where an Object comes to live, with a hint, and within a jurisdiction.
import { DurableObject } from 'cloudflare:workers';

// Cloudflare tells whoever asks it which of its sites took the request. Asked from inside an Object, that is where the Object runs.
const site = async () => { try { const t = await (await fetch('https://www.cloudflare.com/cdn-cgi/trace')).text(); return { colo: /^colo=(.+)$/m.exec(t)?.[1] ?? null, loc: /^loc=(.+)$/m.exec(t)?.[1] ?? null }; } catch (e) { return { failed: e.message }; } };

export class Spot extends DurableObject {
  async where() { const n = (await this.ctx.storage.get('n') ?? 0) + 1; await this.ctx.storage.put('n', n); return { ...(await site()), asked: n }; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), q = url.searchParams;
    if (request.headers.get('Authorization') !== `Bearer ${env.CHECK_KEY}`) return new Response('not found', { status: 404 });
    if (url.pathname !== '/where') return new Response('not found', { status: 404 });
    const out = { entered: request.cf?.colo ?? null };
    try {
      const space = q.get('in') ? env.SPOT.jurisdiction(q.get('in')) : env.SPOT, name = q.get('name');
      const stub = q.get('hint') ? space.get(space.idFromName(name), { locationHint: q.get('hint') }) : space.get(space.idFromName(name));
      out.id = String(space.idFromName(name)).slice(0, 8); Object.assign(out, await stub.where());
    } catch (e) { out.threw = e.message; }
    return Response.json(out);
  },
};
