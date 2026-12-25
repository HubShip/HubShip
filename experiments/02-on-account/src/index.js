// The entrance for the check that runs on a real account: the same objects as check 01, behind a key.
// Every request must carry the key. Without it the answer is "not found" and no object is touched,
// so a stranger who finds the address costs one worker request and nothing more.
import { Device } from '../../01-device-object/src/device.js';
import { Registry } from '../../01-device-object/src/registry.js';

export { Device, Registry };

const notFound = () => new Response('not found', { status: 404 });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function hasKey(request, env) {
  if (!env.CHECK_KEY) return false; // no key set: closed to everyone
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
  // Compared as digests of equal length, so the time taken says nothing about the key.
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY));
}

export default {
  async fetch(request, env) {
    if (!(await hasKey(request, env))) return notFound();
    const url = new URL(request.url);
    const device = url.pathname.match(/^\/d\/([a-z0-9-]{1,40})(\/desired)?$/);
    if (device) return env.DEVICE.getByName(device[1]).fetch(request);
    if (url.pathname === '/devices') return Response.json(await env.REGISTRY.getByName('all').list());
    return notFound();
  },
};
