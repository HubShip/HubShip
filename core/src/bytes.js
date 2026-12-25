// Small helpers for bytes. Nothing from outside the platform is used anywhere in the product.
const text = new TextEncoder();

export const utf8 = (s) => text.encode(s);
export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s) => {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('not base64url');
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
};
export const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? utf8(data) : data));
export const sha256hex = async (data) => hex(await sha256(data));
export const random = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));

/** Compares two strings without telling, through the time it takes, where they differ. */
export function same(a, b) {
  const x = utf8(String(a ?? '')), y = utf8(String(b ?? ''));
  if (x.length !== y.length) return false;
  return crypto.subtle.timingSafeEqual(x, y);
}
