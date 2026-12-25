// The entrance: behind a key, like check 02. /cpu/<piece>?n=10 does the work in the Worker,
// /object/cpu/<piece>?n=10 does the same inside a Durable Object, which has its own allowance.
import { DurableObject } from 'cloudflare:workers';
import { OPS, work } from './work.js';

export class Bench extends DurableObject {
  run(name, n) { return work(name, n); }
}

const notFound = () => new Response('not found', { status: 404 });
const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function hasKey(request, env) {
  if (!env.CHECK_KEY) return false; // no key set: closed to everyone
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY));
}

export default {
  async fetch(request, env) {
    if (!(await hasKey(request, env))) return notFound();
    const url = new URL(request.url);
    const m = /^\/(object\/)?cpu\/([a-z0-9]+)$/.exec(url.pathname);
    if (!m) return url.pathname === '/pieces' ? Response.json(Object.fromEntries(Object.entries(OPS).map(([k, v]) => [k, v.for]))) : notFound();
    const n = Number(url.searchParams.get('n') ?? '1');
    const result = m[1] ? await env.BENCH.getByName('bench').run(m[2], n) : await work(m[2], n);
    return result ? Response.json({ where: m[1] ? 'object' : 'worker', ...result }) : notFound();
  },
};
