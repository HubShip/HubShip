// Keys carry a mark that only this place can make, so a made-up one is turned away before anything is woken.
// d… a device's own key; j… a key to join with, for many devices with the same program.
const enc = new TextEncoder();
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
async function mark(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(text))).slice(0, 22);
}
export const hash = async (key) => b64(await crypto.subtle.digest('SHA-256', enc.encode(key)));
export const newId = (kind) => kind + random(12);
export async function mint(secret, id) { const t = `${id}.${random(12)}`; return `${t}.${await mark(secret, t)}`; }
export async function read(secret, key) {
  const m = /^([dj][\w-]{16})\.([\w-]{16})\.([\w-]{22})$/.exec(key ?? '');
  return m && (await mark(secret, `${m[1]}.${m[2]}`)) === m[3] ? m[1] : null;
}
