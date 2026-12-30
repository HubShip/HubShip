// Check 37: a Worker that keeps the code it runs inside its own Object, and loads it at run time (Dynamic Workers).
// If this works on the free plan, a place could take in a new version without any key that can replace the Worker.
import { DurableObject } from 'cloudflare:workers';

// The "release": a tiny program with a version in it. In a real design it would be fetched, checked against a
// signature and stored; here the Object only stores which version to make.
const release = (v) => `import { DurableObject } from "cloudflare:workers";
export class App extends DurableObject {
  fetch() { let n = this.ctx.storage.kv.get("n") || 0; this.ctx.storage.kv.put("n", ++n); return Response.json({ version: ${JSON.stringify(v)}, count: n }); }
}
export default { fetch() { return Response.json({ version: ${JSON.stringify(v)} }); } };`;

export class Keeper extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/set') {
      const v = url.searchParams.get('v');
      this.ctx.storage.kv.put('version', v);
      try { this.ctx.facets.abort('app', new Error('new code')); } catch {}
      return Response.json({ set: v });
    }
    const v = this.ctx.storage.kv.get('version') || '1';
    const worker = this.env.LOADER.get(`release-${v}`, async () => ({ compatibilityDate: '2026-12-01', mainModule: 'w.js', modules: { 'w.js': release(v) }, globalOutbound: null }));
    if (url.pathname === '/plain') return worker.getEntrypoint().fetch(request);
    const facet = this.ctx.facets.get('app', async () => ({ class: worker.getDurableObjectClass('App') }));
    return facet.fetch(request);
  }
}

export default {
  async fetch(request, env) {
    if (request.headers.get('Authorization') !== `Bearer ${env.CHECK_KEY}`) return new Response('not found', { status: 404 });
    const url = new URL(request.url);
    if (url.pathname === '/echo') return Response.json({ echo: true, loader: typeof env.LOADER });
    try { return await env.KEEPER.getByName('one').fetch(request); } catch (e) { return Response.json({ error: String(e?.message || e).slice(0, 300) }, { status: 500 }); }
  },
};
