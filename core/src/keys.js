// Every entrance is a URL that begins with a long random part, a token:
//   <kind><22 random characters><22 characters that only this HubShip can work out from them>
// So a made-up URL is turned away at the entrance (index.js), before anything inside is woken. The mark alone lets nobody
// in: what a token opens is looked up inside, and one that was deleted opens nothing.
//   p the console   c connecting   s sending only   d one device   a a program of the owner's own   w a Webhook   f a file
import { b64u, random, same, sha256hex, utf8 } from './bytes.js';
const FORM = /^([pcsdawf])([\w-]{22})([\w-]{22})$/;
let cached = null;
async function mark(secret, text) {
  if (cached?.of !== secret) cached = { of: secret, key: await crypto.subtle.importKey('raw', utf8(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
  return b64u(new Uint8Array(await crypto.subtle.sign('HMAC', cached.key, utf8(text))).subarray(0, 16));
}
export async function mint(secret, kind) {
  const text = kind + random(16), token = text + (await mark(secret, text));
  return { token, hash: await sha256hex(token) };
}
/** { kind, hash } if the token was made here, else null. */
export async function readToken(secret, token) {
  const m = FORM.exec(token ?? '');
  return m && same(await mark(secret, m[1] + m[2]), m[3]) ? { kind: m[1], hash: await sha256hex(token) } : null;
}
