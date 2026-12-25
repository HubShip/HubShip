// The entrance. It only finds the right object and hands the request over.
// No keys here: this check is about objects, sleep and row counts, not about who may come in.
import { Device, alarms, constructed } from './device.js';
import { Registry } from './registry.js';

export { Device, Registry };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const device = url.pathname.match(/^\/d\/([a-z0-9-]{1,40})(\/desired)?$/);
    if (device) return env.DEVICE.getByName(device[1]).fetch(request);
    // The list comes from the registry alone. No device object wakes up for it.
    if (url.pathname === '/devices') return Response.json(await env.REGISTRY.getByName('all').list());
    // Local only: how many times a Device object was built in this process (first use, or waking from sleep).
    if (url.pathname === '/debug/constructed') return Response.json({ constructed: constructed() });
    // Local only: what each silence alarm saw and decided.
    if (url.pathname === '/debug/alarms') return Response.json(alarms());
    return new Response('not found', { status: 404 });
  },
};
