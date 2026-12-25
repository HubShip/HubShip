// Check 28: two ways to make looking at values cost fewer counts than one request for each stretch of time.
//   1. One answer that carries several stretches (today, yesterday, seven days).
//   2. Asking over the connection that is open anyway: a message in counts as 1/20 of a request, a message out as nothing.
// The Object and its values are the ones of check 25; only these two doors are added.
import base, { Place as Base } from '../../25-standard/src/index.js';

const names = (n = 10) => Array.from({ length: n }, (_, i) => `s${i}`);
export class Place extends Base {
  /** Several stretches in one go: [{ kind, from, hours }]. */
  several(parts) {
    let rowsRead = 0;
    const texts = parts.map((p) => { const r = this.read(p.kind, names(), p.from, p.hours); rowsRead += r.rowsRead; return r.text; });
    return { rowsRead, text: `{"parts":[${texts.join(',')}]}` };
  }
  /** A screen asks over its open connection: {"ask":[…]}. The answer goes back the same way. */
  webSocketMessage(ws, message) {
    if (this.ctx.getTags(ws).includes('viewer')) {
      let m = null; try { m = JSON.parse(message); } catch { /* not a question */ }
      if (Array.isArray(m?.ask)) { const r = this.several(m.ask); ws.send(`{"rowsRead":${r.rowsRead},"answer":${r.text}}`); }
      return;
    }
    return super.webSocketMessage(ws, message);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/d/several') return base.fetch(request, env);
    const key = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? url.searchParams.get('key');
    if (!env.CHECK_KEY || key !== env.CHECK_KEY) return new Response('not found', { status: 404 });
    const r = await env.PLACE.get(env.PLACE.idFromName('home')).several(JSON.parse(url.searchParams.get('parts')));
    return new Response(r.text, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=60', 'X-Rows-Read': String(r.rowsRead) } });
  },
};
