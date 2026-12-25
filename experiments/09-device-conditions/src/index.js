// Check 09: what a small device meets at a workers.dev address, seen from the Worker's side.
// /seen tells how the request arrived. /strict does the same but refuses anything that did not come over TLS.
const notFound = () => new Response('not found', { status: 404 });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function hasKey(request, env) {
  if (!env.CHECK_KEY) return false; // no key set: closed to everyone
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Refused before the key is even looked at: a key sent in the clear is already lost, but it is not confirmed.
    if (url.pathname === '/strict' && url.protocol !== 'https:') return new Response('use https', { status: 426, headers: { Upgrade: 'TLS/1.2, HTTP/1.1', Connection: 'Upgrade' } });
    if (!(await hasKey(request, env))) return notFound();
    if (url.pathname !== '/seen' && url.pathname !== '/strict') return notFound();
    const body = request.body ? await request.arrayBuffer() : null;
    return Response.json({
      protocol: url.protocol,
      forwardedProto: request.headers.get('X-Forwarded-Proto'),
      tlsVersion: request.cf?.tlsVersion ?? null,
      tlsCipher: request.cf?.tlsCipher ?? null,
      httpProtocol: request.cf?.httpProtocol ?? null,
      method: request.method,
      bodyBytes: body ? body.byteLength : 0,
      transferEncoding: request.headers.get('Transfer-Encoding'),
      headers: [...request.headers.keys()].sort(),
    });
  },
};
