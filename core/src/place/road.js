// The roads from outside into a place: /<key>. What the key opens is in the key: one device, joining, one Workflow;
// and /<key>/<path> for a program of the owner's own.
// Whatever is wrong, the answer is the same as for a path that does not exist, and nothing is woken for a made-up key.
import { FILE, HANDED } from './files.js';
import { NAME } from './values.js';
import { placeOf, readKey } from './keys.js';
const LARGEST = { d: 16_000, j: 1000, f: 64_000 };
const said = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...(body.retry ? { 'Retry-After': String(body.retry) } : {}) } });

/** A device that was moved to another place keeps its address. The place it names says where it is now. */
async function follow(env, { place, id }, ask) {
  for (let i = 0; i < 5; i++) { const r = await ask(placeOf(env, place), id); if (!r?.moved) return r; ({ ns: place, id } = r.moved); }
  return null;
}

export async function road(request, env, key, nothing) {
  const k = await readKey(env, key), most = LARGEST[k?.id[0]];
  if (!most) return nothing();
  const place = placeOf(env, k.place), device = k.id[0] === 'd';
  if (device && request.headers.get('Upgrade') === 'websocket') {
    const r = await follow(env, k, async (p, id) => { const x = await p.fetch(new Request('https://place/', { headers: { Upgrade: 'websocket', 'X-Id': id, 'X-Hash': k.hash } })), moved = x.headers.get('X-Moved'); return moved ? { moved: JSON.parse(moved) } : x; });
    return r?.status === 101 ? r : nothing();
  }
  if (request.method !== 'POST') return nothing();
  const text = await request.text();
  if (text.length > most) return nothing();
  if (k.id[0] === 'f') { const heard = await place.hook(k.id, k.hash, text, Object.fromEntries(request.headers)); return heard ? said(heard === true ? { ok: true } : heard) : nothing(); } // it is told "it arrived", whatever it brings
  let body = null;
  try { body = JSON.parse(text); } catch { return said({ error: 'not JSON' }, 400); }
  const answer = k.id[0] === 'j' ? await place.join(k.id, k.hash, body ?? {}) : await follow(env, k, (p, id) => p.post(id, k.hash, body));
  return answer ? said(answer, answer.error === 'too many' ? 429 : 200) : nothing();
}

/** A program of the owner's own, somewhere else. It may run in a browser on another site, so any site may read the
 *  answer: there is no cookie here to protect, only the key in the address. */
const OPEN = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
export async function program(request, env, key, path, query, nothing) {
  const k = await readKey(env, key);
  if (k?.id[0] === 'j') return await named(request, env, k, path, nothing);
  if (k?.id[0] === 'd' && request.method === 'GET' && FILE.test(path)) return await file(request, env, k, path, nothing);
  if (k?.id[0] === 'd' && request.method === 'POST' && path === 'file') { // a device hands in a small file, as it is: /<key>/file?name=door
    const name = query.name ?? 'file';
    if (!NAME.test(name) || !(Number(request.headers.get('Content-Length') ?? NaN) <= HANDED)) return nothing();
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > HANDED) return nothing();
    const answer = await follow(env, k, (p, id) => p.put(id, k.hash, name, bytes));
    return answer ? said(answer, answer.error === 'too many' ? 429 : answer.error ? 409 : 200) : nothing();
  }
  if (k?.id[0] !== 'a') return nothing();
  // A trial (docs/research/methods-by-function.ja.md, chapter 18): a page the people brought themselves, shown with what
  // this app URL may do and nothing more: /<app URL>/page/<file>. The browser is told to keep it apart from every
  // other page of this address (sandbox, without "allow-same-origin"): no cookies, no storage, an origin of its own.
  if (request.method === 'GET' && /^page\/x[0-9a-f]{32}$/.test(path)) {
    const place = placeOf(env, k.place), ok = await place.app(k.id, k.hash, 'GET', '', null, {}), f = ok?.status === 200 && await place.file(null, null, path.slice(5), 0);
    if (!f || f.size > 300_000) return nothing();
    return new Response(f.body.pipeThrough(new FixedLengthStream(f.size)), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
  }
  if (path === 'live') { const r = request.headers.get('Upgrade') === 'websocket' && await placeOf(env, k.place).fetch(new Request('https://place/', { headers: { Upgrade: 'websocket', 'X-App': k.id, 'X-Hash': k.hash } })); return r?.status === 101 ? r : nothing(); } // a trial
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...OPEN, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, MCP-Protocol-Version, Mcp-Method, Mcp-Name', 'Access-Control-Max-Age': '86400' } });
  const ai = path === 'mcp', h = (n) => request.headers.get(n);
  if (ai && request.method !== 'POST') return new Response(null, { status: 405, headers: { ...OPEN, Allow: 'POST' } }); // nothing is sent unasked, and there is no session to end
  if (!['GET', 'POST'].includes(request.method)) return nothing();
  let body = null;
  if (request.method === 'POST') {
    const text = await request.text();
    if (text.length > (ai ? 64_000 : 8000)) return nothing();
    try { body = text ? JSON.parse(text) : {}; } catch { return Response.json({ error: 'not JSON' }, { status: 400, headers: OPEN }); }
  }
  const out = await placeOf(env, k.place).app(k.id, k.hash, request.method, path, body, query, ai ? { version: h('MCP-Protocol-Version'), method: h('Mcp-Method'), name: h('Mcp-Name') } : undefined);
  if (out?.body === null) return new Response(null, { status: out.status, headers: OPEN });
  return out ? Response.json(out.body, { status: out.status, headers: { ...OPEN, ...(out.body.retry ? { 'Retry-After': String(out.body.retry) } : {}) } }) : nothing();
}

/** A trial: a device that has no URL of its own. It says its name after a URL that many share: /<shared URL>/<name>,
 *  by a visit now and then or by a connection that stays open. The place knows whether that URL takes names. */
async function named(request, env, k, path, nothing) {
  let name = null;
  try { name = decodeURIComponent(path); } catch { return nothing(); }
  if (!name.trim() || name.length > 60 || name.includes('/')) return nothing();
  const place = placeOf(env, k.place);
  if (request.headers.get('Upgrade') === 'websocket') { const r = await place.fetch(new Request('https://place/', { headers: { Upgrade: 'websocket', 'X-Entry': k.id, 'X-Name': encodeURIComponent(name), 'X-Hash': k.hash } })); return r?.status === 101 ? r : nothing(); }
  if (request.method !== 'POST') return nothing();
  const text = await request.text();
  if (text.length > LARGEST.d) return nothing();
  let body = null;
  try { body = JSON.parse(text); } catch { return said({ error: 'not JSON' }, 400); }
  const answer = await place.postNamed(k.id, k.hash, name, body);
  return answer ? said(answer, answer.error === 'too many' ? 429 : 200) : nothing();
}

/** A file, for a device: /<key>/<file>, all of it or from a byte on (Range). A page that shows it may be anywhere; but
 *  whatever is in it, it is never taken for a page of this address. */
async function file(request, env, k, name, nothing) {
  const from = Number(/^bytes=(\d{1,9})-$/.exec(request.headers.get('Range') ?? '')?.[1] ?? 0), f = await follow(env, k, (p, id) => p.file(id, k.hash, name, from));
  if (!f) return nothing();
  return new Response(f.body.pipeThrough(new FixedLengthStream(f.size - from)), { status: from ? 206 : 200, headers: { ...OPEN, 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment', 'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Content-Type-Options': 'nosniff', ...(from ? { 'Content-Range': `bytes ${from}-${f.size - 1}/${f.size}` } : {}) } });
}
