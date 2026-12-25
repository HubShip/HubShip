// The entrance for what a phone sends. Behind a key: as "Authorization: Bearer <key>" (an automation can set
// headers), or as the password of HTTP Basic authentication (what OwnTracks offers).
// Without the key the answer is "not found", and nothing is touched.
import { Phone } from './phone.js';
import { fromAutomation, fromOwnTracks } from './senders.js';

export { Phone };

const MAX_BYTES = 16_384; // a message from a phone is a few hundred bytes
const notFound = () => new Response('not found', { status: 404 });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function hasKey(request, env) {
  if (!env.CHECK_KEY) return false; // no key set: closed to everyone
  const header = request.headers.get('Authorization') ?? '';
  let given = /^Bearer (.+)$/.exec(header)?.[1] ?? '';
  const basic = /^Basic ([A-Za-z0-9+/=]+)$/.exec(header)?.[1];
  if (basic) { try { given = atob(basic).split(':').slice(1).join(':'); } catch { /* not base64 */ } }
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY));
}

async function bodyOf(request) {
  const text = await request.text();
  if (text.length > MAX_BYTES) return { tooBig: true };
  if (text.trim() === '') return { value: null };
  try { return { value: JSON.parse(text) }; } catch { return { broken: true }; }
}

export default {
  async fetch(request, env) {
    if (!(await hasKey(request, env))) return notFound();
    const { pathname } = new URL(request.url);
    const phone = env.PHONE.getByName('phone');
    if (request.method === 'GET' && pathname === '/events') return Response.json(await phone.list());
    if (request.method !== 'POST') return notFound();
    if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BYTES) return new Response('too big', { status: 413 });
    const body = await bodyOf(request);
    if (body.tooBig) return new Response('too big', { status: 413 });

    if (pathname === '/in/owntracks') {
      // The app takes any 2xx as "delivered" and expects a JSON array back. It gets that even for what this
      // check cannot use, so that the phone does not keep sending the same message.
      const read = body.broken ? { events: [], note: 'not JSON' } : fromOwnTracks(body.value);
      await phone.take(read);
      return Response.json([]);
    }
    if (pathname === '/in/automation') {
      const read = body.broken ? { events: [], note: 'refused' } : fromAutomation(body.value, Date.now());
      const { taken } = await phone.take(read);
      return Response.json({ ok: taken.length > 0, taken }, { status: taken.length ? 200 : 400 });
    }
    return notFound();
  },
};
