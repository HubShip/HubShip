// Reads the distributor's signed list of releases, to tell the owner what is new. The product only reads and
// shows: it holds no key that could install anything. Installing is the updater's work, on the owner's side,
// and the updater checks the same signature again by itself.
import { unb64u } from './bytes.js';

const parse = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v ?? ''); return m ? m.slice(1).map(Number) : null; };
export const compare = (a, b) => { const x = parse(a), y = parse(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

/** The list, only if one of the trusted keys signed exactly these bytes and it has not expired. */
export async function readList(bytes, signature, keys, now = Date.now()) {
  let signed = false;
  for (const k of keys) {
    try {
      const key = await crypto.subtle.importKey('raw', unb64u(k), { name: 'Ed25519' }, false, ['verify']);
      if (await crypto.subtle.verify({ name: 'Ed25519' }, key, unb64u(signature.trim()), bytes)) { signed = true; break; }
    } catch { /* not a key, or not a signature */ }
  }
  if (!signed) throw new Error('the list of releases is not signed by a trusted key');
  const list = JSON.parse(new TextDecoder().decode(bytes));
  if (!(Date.parse(list.expires) > now)) throw new Error('the list of releases has expired');
  return list;
}

/** What the owner needs to know: fixes that come by themselves, and versions that wait for a yes. */
export function news(list, current) {
  if (!parse(current)) return { fixes: [], waiting: [] };
  const [a, b] = parse(current);
  const newer = list.releases.filter((r) => parse(r.version) && !r.withdrawn && compare(r.version, current) > 0)
    .sort((x, y) => compare(x.version, y.version)).map((r) => ({ version: r.version, kind: r.kind }));
  const sameLine = (r) => { const [x, y] = parse(r.version); return x === a && y === b; };
  return { fixes: newer.filter(sameLine), waiting: newer.filter((r) => !sameLine(r)) };
}

export async function fetchNews(env, current) {
  const base = String(env.RELEASES ?? '').replace(/\/+$/, '');
  const keys = String(env.TRUSTED ?? '').split(',').filter(Boolean);
  if (!base || !keys.length) return { known: false, why: 'not told where releases come from' };
  try {
    const [list, sig] = await Promise.all(['manifest.json', 'manifest.json.sig'].map(async (name) => {
      const r = await fetch(`${base}/${name}`, { redirect: 'manual' }); // a redirect is not followed: it counts as no answer
      if (!r.ok) throw new Error('the release host did not answer');
      return new Uint8Array(await r.arrayBuffer());
    }));
    if (list.length > 1_000_000) throw new Error('the list of releases is too large');
    const read = await readList(list, new TextDecoder().decode(sig), keys);
    return { known: true, issued: read.issued, expires: read.expires, ...news(read, current) };
  } catch (e) { return { known: false, why: e.message }; }
}
