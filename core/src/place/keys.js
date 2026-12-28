// Keys for what may talk to one place from outside: a device (d), many devices with one program that want to join (j),
// a Workflow that something outside may start (f), a program of the owner's own (a). A key is
//   <place>.<id>.<nonce>.<mark>
// The place's name in it leads the entrance to the right Object without asking anyone. The mark is made with a secret
// only this installation holds (MINT_KEY), so a made-up key is turned away before any Object is woken: a stranger who
// floods the address uses up Worker requests, but no Object's allowance. The mark alone lets nobody in: the place
// keeps the hash of the current key, and only that one is taken.
import { b64u, same, sha256hex, utf8 } from '../bytes.js';
const FORM = /^(main|[ne][\w-]{11})\.([djfa][\w-]{11})\.([\w-]{16})\.([\w-]{22})$/;
export const newId = (kind) => kind + b64u(crypto.getRandomValues(new Uint8Array(9))).slice(0, 11);
/** The Object of one place. A trial: one whose name begins with "e" is kept in the European Union, and nowhere else. Such a
 *  one is another Object than the same name without it, so whoever wants a place asks here. */
export const placeOf = (env, ns) => (ns.startsWith('e') ? env.PLACE.jurisdiction('eu') : env.PLACE).getByName(ns);
let cached = null;
async function mark(env, text) {
  if (typeof env.MINT_KEY !== 'string' || env.MINT_KEY.length < 32) throw new Error('this place cannot make keys');
  if (cached?.of !== env.MINT_KEY) cached = { of: env.MINT_KEY, key: await crypto.subtle.importKey('raw', utf8(env.MINT_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
  return b64u(new Uint8Array(await crypto.subtle.sign('HMAC', cached.key, utf8(text))).subarray(0, 16));
}
export async function mint(env, place, id) { const t = `${place}.${id}.${b64u(crypto.getRandomValues(new Uint8Array(12)))}`, key = `${t}.${await mark(env, t)}`; return { key, hash: await sha256hex(key) }; }
/** { place, id, hash } if the key was made here, else null. */
export async function readKey(env, key) {
  const m = FORM.exec(key ?? '');
  return m && same(await mark(env, `${m[1]}.${m[2]}.${m[3]}`), m[4]) ? { place: m[1], id: m[2], hash: await sha256hex(key) } : null;
}
