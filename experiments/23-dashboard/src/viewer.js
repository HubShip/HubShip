// Check 23, the second place: a worker of its own for looking, next to the one that holds the values.
// It reaches them in two ways: through the other worker's entrance, and straight to the other worker's Object.
const notFound = () => new Response('not found', { status: 404 });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

export default {
  async fetch(request, env) {
    const url = new URL(request.url), given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
    if (!env.CHECK_KEY || !crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY))) return notFound();
    const id = url.searchParams.get('id') ?? 'x', say = (x) => Response.json(x, { headers: { 'Cache-Control': 'no-store' } });
    try {
      if (url.pathname === '/via-entrance') { const r = await env.HUB.fetch(new Request(`https://hub/kept?id=${id}`, { headers: { Authorization: `Bearer ${env.CHECK_KEY}` } })); return say({ status: r.status, bytes: (await r.arrayBuffer()).byteLength }); }
      if (url.pathname === '/via-object') { const k = await env.BOARD.getByName('main').kept(id); return say({ found: Boolean(k), bytes: k?.body?.length ?? 0 }); }
    } catch (e) { return say({ failed: String(e.message).slice(0, 200) }); }
    return notFound();
  },
};
