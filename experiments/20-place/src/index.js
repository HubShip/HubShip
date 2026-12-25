// The entrance. /<device key> by WebSocket or POST; /<join key> by POST; /o/<owner key>/… for the owner (a stand-in
// for the real screen and its passkey: this check is about what lies behind it).
import { hash, read } from './keys.js';
import { Place } from './place.js';
import { PAGE } from './page.js';
export { Place };
const nothing = () => new Response('not found\n', { status: 404 });
export default {
  async fetch(request, env) {
    const url = new URL(request.url), [, first, second, what] = url.pathname.split('/'), place = env.PLACE.getByName('main'), ws = request.headers.get('Upgrade') === 'websocket';
    if (first === 'o' && second && second === env.OWNER) {
      if (ws) return place.fetch(request);
      if (what === 'do' && request.method === 'POST') { const { call, ...a } = await request.json(); return Response.json(await place.owner(call, a)); }
      return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    const id = await read(env.SECRET, first);
    if (!id) return nothing();
    if (id[0] === 'j') { if (request.method !== 'POST') return nothing(); const r = await place.join(id, await request.json()); return r ? Response.json(r) : nothing(); }
    const key = await hash(first);
    if (ws) return place.fetch(new Request('https://place/', { headers: { Upgrade: 'websocket', 'X-Device': id, 'X-Key': key } }));
    if (request.method !== 'POST') return nothing();
    const r = await place.post(id, key, await request.json());
    return r ? Response.json(r) : nothing();
  },
};
