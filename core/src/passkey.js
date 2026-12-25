// Checks what a passkey (WebAuthn) hands back. The owner has no password: nothing here can be guessed, and a
// look-alike page on another address gets nothing it can use, because the browser signs the address it is on.
//
// Only ES256 (P-256) keys, no attestation. The browser gives the new public key in a ready form
// (getPublicKey()), so no CBOR is read here.
import { b64u, sha256, unb64u } from './bytes.js';

const P256 = { name: 'ECDSA', namedCurve: 'P-256' };
const UP = 0x01, UV = 0x04, AT = 0x40;

/** What the browser signed over: the kind of ceremony, our challenge, and the address it saw. */
function readClient(clientDataJSON, type, origin) {
  let c;
  try { c = JSON.parse(new TextDecoder().decode(clientDataJSON)); } catch { throw new Error('unreadable client data'); }
  if (c.type !== type) throw new Error('wrong kind of ceremony');
  if (c.origin !== origin) throw new Error('made for another address');
  if (c.crossOrigin === true) throw new Error('made inside another site');
  if (typeof c.challenge !== 'string') throw new Error('no challenge');
  return c.challenge;
}

/** The fixed part of the authenticator's data. With a new key (AT), the key's id follows. */
async function readAuthenticator(data, host, wantId) {
  if (data.length < 37) throw new Error('authenticator data too short');
  if (b64u(data.subarray(0, 32)) !== b64u(await sha256(host))) throw new Error('made for another site');
  const flags = data[32];
  if (!(flags & UP) || !(flags & UV)) throw new Error('the person was not checked');
  const out = { count: new DataView(data.buffer, data.byteOffset + 33, 4).getUint32(0) };
  if (wantId) {
    if (!(flags & AT) || data.length < 55) throw new Error('no new key in the answer');
    const n = (data[53] << 8) | data[54];
    if (n < 1 || n > 1023 || data.length < 55 + n) throw new Error('bad key id');
    out.id = b64u(data.subarray(55, 55 + n));
  }
  return out;
}

/** An ECDSA signature arrives as DER; WebCrypto wants the two numbers side by side, 32 bytes each. */
function rawSignature(der) {
  const fail = () => { throw new Error('bad signature form'); };
  let p = 0;
  if (der[p++] !== 0x30) fail();
  if (der[p] & 0x80) p += 1 + (der[p] & 0x7f); else p += 1;
  const out = new Uint8Array(64);
  for (const at of [0, 32]) {
    if (der[p++] !== 0x02) fail();
    const n = der[p++];
    if (n === undefined || n > 33 || p + n > der.length) fail();
    let v = der.subarray(p, p + n);
    p += n;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1);
    if (v.length > 32) fail();
    out.set(v, at + 32 - v.length);
  }
  return out;
}

export const newChallenge = () => b64u(crypto.getRandomValues(new Uint8Array(32)));

/** What the page passes to navigator.credentials.create(). */
export const createOptions = (host, challenge, exclude = []) => ({
  rp: { id: host, name: host },
  user: { id: b64u(crypto.getRandomValues(new Uint8Array(16))), name: 'owner', displayName: 'owner' },
  challenge,
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
  authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  excludeCredentials: exclude.map((id) => ({ type: 'public-key', id })),
  attestation: 'none',
  timeout: 300_000,
});

/** What the page passes to navigator.credentials.get(). */
export const getOptions = (host, challenge) => ({ rpId: host, challenge, userVerification: 'required', timeout: 300_000 });

/**
 * A new passkey. Returns { challenge, id, spki } for the caller to match the challenge and keep the key.
 * answer: { clientDataJSON, authenticatorData, publicKey }, each base64url.
 */
export async function readNew(answer, { origin, host }) {
  const challenge = readClient(unb64u(answer.clientDataJSON), 'webauthn.create', origin);
  const { id } = await readAuthenticator(unb64u(answer.authenticatorData), host, true);
  const spki = unb64u(answer.publicKey);
  try { await crypto.subtle.importKey('spki', spki, P256, false, ['verify']); } catch { throw new Error('not a P-256 key'); }
  return { challenge, id, spki };
}

/**
 * A sign-in. Returns { challenge, count } if the signature is by the kept key.
 * answer: { clientDataJSON, authenticatorData, signature }, each base64url.
 */
export async function readSignIn(answer, spki, { origin, host }) {
  const client = unb64u(answer.clientDataJSON), auth = unb64u(answer.authenticatorData);
  const challenge = readClient(client, 'webauthn.get', origin);
  const { count } = await readAuthenticator(auth, host, false);
  const signed = new Uint8Array(auth.length + 32);
  signed.set(auth);
  signed.set(await sha256(client), auth.length);
  const key = await crypto.subtle.importKey('spki', spki, P256, false, ['verify']);
  if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, rawSignature(unb64u(answer.signature)), signed))) throw new Error('the signature does not match');
  return { challenge, count };
}
