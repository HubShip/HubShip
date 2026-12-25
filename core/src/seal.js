// Secrets the owner hands over (a key of another service) are kept sealed: AES-GCM under a key that is not in
// the store but in the settings of the Worker (SEAL_KEY, made at install). Reading the store alone gives nothing;
// neither does reading the settings alone. A sealed Secret is tied to its name, so one cannot be passed off as another.
import { unb64u, utf8 } from './bytes.js';

async function key(env) {
  if (typeof env.SEAL_KEY !== 'string' || env.SEAL_KEY.length < 43) return null;
  return crypto.subtle.importKey('raw', unb64u(env.SEAL_KEY).subarray(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(env, value, name) {
  const k = await key(env);
  if (!k) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(name) }, k, utf8(value)));
  const out = new Uint8Array(12 + sealed.length);
  out.set(iv); out.set(sealed, 12);
  return out;
}

/** The Secret, or null if it cannot be opened (another place's key, a changed name, damaged bytes). */
export async function open(env, sealed, name) {
  const k = await key(env);
  if (!k) return null;
  const bytes = new Uint8Array(sealed);
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: utf8(name) }, k, bytes.subarray(12))); } catch { return null; }
}
