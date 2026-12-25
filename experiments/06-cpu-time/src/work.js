// The pieces of work a request may have to do before it can answer: checking who is asking, preparing a
// notification, reading settings. Each runs a given number of times, so that the processor time of one can be
// read from Cloudflare's own numbers (on the account, a Worker cannot time itself: its clock stands still
// while it computes).
import { authorization, encrypt, newSenderKeys } from '../../04-notify/src/webpush.js';

const text = new TextEncoder();
// A signature made elsewhere with a 2048-bit RSA key. Only the public half is here: making such a key
// inside a Worker would cost more than everything else in this file together.
const RSA = {"message":"a token signed somewhere else","signature":"JEEkF5pWBcT2WVzk3buKX0mIraV3HSCVbF5jLOkcH1GjyyZf-kNOSzAJx-bPJrst255rp9pWS3pim4LqaqWtqsmJEOM0LKF2kkyIgDI0c2e-z0SPPknKvXkULmkRJnkVImHxW1btpyUaKMDWUYum9uXY9ijj2VV26647OSEcAJHSJRv7KMUdW17poLf2wRcxW_EfuN81w3YjVaVsT39_BwMde9c9jQyR3ZwsCRwGH9-7PSrfyzZoOjehL07wWP0vuydKzRFFRNKLx4IE5QYuYpRa6h_MyTR-CldNkIDT7SpVvimDWfaQFgI-fAXSjnVi0a7948tg2WWl_ApskQr7Ew","jwk":{"kty":"RSA","n":"q5NkGnzwup1uqkUTFFNhJ0wD-pr47vMqtbAq74zVzUIDluraCISxISaWdmH_0C_OceuL4fHwK87pmzQxXEvhz4XhKzERSwyQQLiEiwic8ht3ui_TMWX2oGL3CuvHlXKsLu5WEeZCLzvcQWEvqlKTqzIGwMhzbT9mR6Xz7254whoMNmjjBTVDDpEy4IhO7wBquZRPGC909bftpbc1Ui-s5ha5qLXWLMaQ8CPiCpCjYEdjuuwYpq48JoM7dAmuvvn_3uxaDkSGJjx8YtUjUBd8EfFAT9qCClqzl66Jv94XOJMSApmSejVSPGIOfW6JGtYxlB-imNtBqj91NqCOlDOQVw","e":"AQAB","alg":"RS256"}};
// The browser's side of the example in RFC 8291.
const SUBSCRIPTION = { endpoint: 'https://push.example.net/push/abc', keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } };
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

let ready; // keys and signatures, made once and kept while this instance lives
function fixtures() {
  ready ??= (async () => {
    const message = text.encode(JSON.stringify({ owner: 'someone', until: 1798000000, scope: ['read', 'write'] }));
    const hmacKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    const ec = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
    const ed = await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']);
    const settings = { steps: Array.from({ length: 60 }, (_, i) => ({ id: `step-${i}`, kind: ['wait', 'check', 'send', 'branch'][i % 4], after: `${i}s`, to: `thing-${i % 7}`, note: 'x'.repeat(100) })) };
    return {
      message,
      hmacKey, hmacSignature: await crypto.subtle.sign('HMAC', hmacKey, message),
      ecPublic: ec.publicKey, ecSignature: await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ec.privateKey, message),
      edPublic: ed.publicKey, edSignature: await crypto.subtle.sign({ name: 'Ed25519' }, ed.privateKey, message),
      rsaPublic: await crypto.subtle.importKey('jwk', RSA.jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']),
      sender: await newSenderKeys(),
      password: await crypto.subtle.importKey('raw', text.encode('correct horse battery staple'), 'PBKDF2', false, ['deriveBits']),
      block: crypto.getRandomValues(new Uint8Array(65_536)),
      settingsText: JSON.stringify(settings), // about 10 KB
    };
  })();
  return ready;
}

/** What each piece stands for, and one round of it. Each returns true when it did what it should. */
export const OPS = {
  nothing: { for: 'the entrance alone', run: async () => true },
  hmac: { for: 'checking a signed cookie (HMAC-SHA-256)', run: (f) => crypto.subtle.verify('HMAC', f.hmacKey, f.hmacSignature, f.message) },
  ecdsa: { for: 'checking a passkey answer or an ES256 token (ECDSA P-256)', run: (f) => crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, f.ecPublic, f.ecSignature, f.message) },
  ed25519: { for: 'checking an Ed25519 signature', run: (f) => crypto.subtle.verify({ name: 'Ed25519' }, f.edPublic, f.edSignature, f.message) },
  rsa: { for: 'checking a token another service signed (RS256, 2048 bits)', run: (f) => crypto.subtle.verify('RSASSA-PKCS1-v1_5', f.rsaPublic, b64(RSA.signature), text.encode(RSA.message)) },
  webpush: { for: 'preparing one notification (encrypt for one browser, sign as the sender)', run: async (f) => (await encrypt('{"title":"t","body":"b"}', SUBSCRIPTION)).length > 0 && (await authorization(SUBSCRIPTION.endpoint, f.sender, 'mailto:webpush@example.com')).length > 0 },
  pbkdf2: { for: 'checking a password (PBKDF2-SHA-256, 100,000 rounds)', run: async (f) => (await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: f.block.slice(0, 16), iterations: 100_000 }, f.password, 256)).byteLength === 32 },
  sha256: { for: 'hashing 64 KB', run: async (f) => (await crypto.subtle.digest('SHA-256', f.block)).byteLength === 32 },
  json: { for: 'reading and writing 10 KB of settings', run: async (f) => JSON.stringify(JSON.parse(f.settingsText)).length === f.settingsText.length },
};

/** Runs one piece n times. n = 0 only makes the keys, so that their cost is not in the rounds that are measured. */
export async function work(name, n) {
  const op = OPS[name];
  if (!op || !Number.isInteger(n) || n < 0 || n > 100_000) return null;
  const f = await fixtures();
  const started = Date.now();
  let good = 0;
  for (let i = 0; i < n; i++) if (await op.run(f)) good++;
  // "clockMs" is real on this machine. On the account it should stay 0: the clock only moves when the Worker waits.
  return { op: name, n, good, clockMs: Date.now() - started };
}
