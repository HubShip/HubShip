// Check 37, second part: can a Worker reach Cloudflare's own API (the call an "updater" Worker would make)?
// No real key is used: the calls are expected to be turned down for lack of a valid key, which still shows they arrive.
export default {
  async fetch(request, env) {
    if (request.headers.get('Authorization') !== `Bearer ${env.CHECK_KEY}`) return new Response('not found', { status: 404 });
    const url = new URL(request.url);
    if (url.pathname === '/echo') return Response.json({ echo: true });
    const api = 'https://api.cloudflare.com/client/v4', out = {};
    const tell = async (r) => { let body = null; try { body = await r.json(); } catch {} return { status: r.status, codes: (body?.errors || []).map((e) => e.code), success: body?.success ?? null }; };
    try { out.verify = await tell(await fetch(`${api}/user/tokens/verify`, { headers: { Authorization: 'Bearer not-a-real-key' } })); } catch (e) { out.verify = { error: String(e.message).slice(0, 200) }; }
    try {
      // The same shape as a real upload: settings and one module of about 350 KB, as a multipart form.
      const form = new FormData(), module = `export default { fetch() { return new Response("x"); } };\n// ${'x'.repeat(350_000)}\n`;
      form.set('metadata', new Blob([JSON.stringify({ main_module: 'worker.mjs', compatibility_date: '2026-12-01' })], { type: 'application/json' }));
      form.set('worker.mjs', new Blob([module], { type: 'application/javascript+module' }), 'worker.mjs');
      const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(module)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      out.upload = { ...(await tell(await fetch(`${api}/accounts/${'0'.repeat(32)}/workers/scripts/not-a-real-worker`, { method: 'PUT', headers: { Authorization: 'Bearer not-a-real-key' }, body: form }))), hashed: digest.length === 64, bytes: module.length };
    } catch (e) { out.upload = { error: String(e.message).slice(0, 200) }; }
    return Response.json(out);
  },
  async scheduled() {},
};
