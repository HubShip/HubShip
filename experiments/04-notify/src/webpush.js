// Web Push from a Worker, using only the Web Crypto that Workers, Node and browsers share. No library.
// Two standards: RFC 8291 says how a message is encrypted for one browser, and RFC 8292 (VAPID) how the sender
// proves who it is. The push services (Google, Mozilla, Apple) carry the message without being able to read it.

const text = new TextEncoder();

// A push service must take 4096 bytes. 86 go to the header in front and 17 to the end mark and the seal.
export const MAX_TEXT_BYTES = 4096 - 86 - 17;

export const b64u = {
  encode: (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  decode: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
};

export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function hkdf(salt, secret, info, bits) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bits));
}

/** The two keys every message needs, from what both sides know (RFC 8291, section 3.4). */
export async function messageKeys(shared, auth, salt, browserPublic, senderPublic) {
  const secret = await hkdf(auth, shared, concat(text.encode('WebPush: info\0'), browserPublic, senderPublic), 256);
  return {
    key: await crypto.subtle.importKey('raw', await hkdf(salt, secret, text.encode('Content-Encoding: aes128gcm\0'), 128), 'AES-GCM', false, ['encrypt', 'decrypt']),
    nonce: await hkdf(salt, secret, text.encode('Content-Encoding: nonce\0'), 96),
  };
}

/** Encrypts one message for one subscription. "fixed" pins the random parts, for the test against the standard's example. */
export async function encrypt(plaintext, subscription, fixed = {}) {
  const body = text.encode(plaintext);
  if (body.length > MAX_TEXT_BYTES) throw new Error(`the message is ${body.length} bytes, and at most ${MAX_TEXT_BYTES} fit`);
  const browserPublic = b64u.decode(subscription.keys.p256dh);
  const auth = b64u.decode(subscription.keys.auth);
  const salt = fixed.salt ?? crypto.getRandomValues(new Uint8Array(16));
  // A key pair made for this one message.
  const own = fixed.keys ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', own.publicKey));
  const theirs = await crypto.subtle.importKey('raw', browserPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, own.privateKey, 256));
  const { key, nonce } = await messageKeys(shared, auth, salt, browserPublic, senderPublic);
  // One record: the text, then the byte 2 that marks the last record.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(body, Uint8Array.of(2))));
  // In front: the salt, the record size (4096), and this message's public key with its length.
  return concat(salt, Uint8Array.of(0, 0, 16, 0), Uint8Array.of(senderPublic.length), senderPublic, sealed);
}

/** Makes the sender's lasting key pair. The public half goes to browsers when they subscribe. */
export async function newSenderKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return {
    privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
    publicKey: b64u.encode(await crypto.subtle.exportKey('raw', pair.publicKey)),
  };
}

/** The Authorization header: a short signed note saying who sends, to which push service, until when (RFC 8292). */
export async function authorization(endpoint, sender, subject, now = Date.now()) {
  const key = await crypto.subtle.importKey('jwk', sender.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o) => b64u.encode(text.encode(JSON.stringify(o)));
  const signed = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(signed));
  return `vapid t=${signed}.${b64u.encode(signature)}, k=${sender.publicKey}`;
}

/** Sends one message to one subscription. The answer's status says what the push service did with it. */
export async function send(subscription, message, sender, subject, { ttl = 3600, urgency = 'normal' } = {}) {
  return fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await authorization(subscription.endpoint, sender, subject),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttl), // how long the push service keeps it for a device that is off
      Urgency: urgency,
    },
    body: await encrypt(JSON.stringify(message), subscription),
  });
}

/** The example in RFC 8291 (section 5 and appendix A). The same input must give exactly the same bytes. */
export async function standardExample() {
  const example = {
    plaintext: 'When I grow up, I want to be a watermelon',
    senderPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    senderPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    browserPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    salt: 'DGv6ra1nlYgDCS1FRnbzlw',
    expected: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  };
  const raw = b64u.decode(example.senderPublic);
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const jwk = { kty: 'EC', crv: 'P-256', d: example.senderPrivate, x: b64u.encode(raw.slice(1, 33)), y: b64u.encode(raw.slice(33, 65)) };
  const keys = {
    privateKey: await crypto.subtle.importKey('jwk', jwk, curve, false, ['deriveBits']),
    publicKey: await crypto.subtle.importKey('raw', raw, curve, true, []),
  };
  const body = await encrypt(example.plaintext, { keys: { p256dh: example.browserPublic, auth: example.auth } }, { salt: b64u.decode(example.salt), keys });
  return b64u.encode(body) === example.expected;
}
