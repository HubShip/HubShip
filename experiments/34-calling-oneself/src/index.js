// Check 34: can a Worker call its own address? A Workflow in one place that calls the door of a Workflow in another
// place would do exactly that (Home fetches an address that is HubShip's own).
import { DurableObject } from 'cloudflare:workers';

const say = async (url, key) => { try { const r = await fetch(url, { headers: { Authorization: `Bearer ${key}` } }), text = await r.text(); return { status: r.status, body: text.slice(0, 60) }; } catch (e) { return { threw: String(e.message).slice(0, 120) }; } };
export class Caller extends DurableObject { call(url, key) { return say(url, key); } }
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.headers.get('Authorization') !== `Bearer ${env.CHECK_KEY}`) return new Response('not found\n', { status: 404 });
    if (url.pathname === '/echo') return Response.json({ echo: true });
    if (url.pathname === '/self') return Response.json({ fromWorker: await say(`${url.origin}/echo`, env.CHECK_KEY), fromObject: await env.CALLER.getByName('one').call(`${url.origin}/echo`, env.CHECK_KEY), outside: await say('https://example.com/', 'x').then((r) => r.status ?? r.threw) });
    return new Response('not found\n', { status: 404 });
  },
};
