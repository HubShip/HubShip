// The distributor's side: makes the signed list of releases. The private key stays on the distributor's own
// machine; it is never given to an automatic job, and never put in a repository.
//
//   node release/sign.mjs keygen <private key file>              prints the public key to hand out
//   node release/sign.mjs sign <releases folder> <private key file> [days the list stays valid]
//
// <releases folder> holds releases.json (version, kind, from, withdrawn) and one folder of files per version.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function newKeys() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }), publicKey: publicKey.export({ format: 'jwk' }).x };
}

export const publicOf = (privatePem) => createPublicKey(createPrivateKey(privatePem)).export({ format: 'jwk' }).x;

/** Writes manifest.json and manifest.json.sig into the folder. The signature covers the exact bytes of the list. */
export function signReleases(folder, privatePem, { now = Date.now(), days = 30 } = {}) {
  const releases = JSON.parse(readFileSync(join(folder, 'releases.json'), 'utf8')).map((r) => ({
    ...r,
    files: readdirSync(join(folder, r.version)).sort().map((path) => {
      const bytes = readFileSync(join(folder, r.version, path));
      return { path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    }),
  }));
  const manifest = Buffer.from(JSON.stringify({
    issued: new Date(now).toISOString(),
    expires: new Date(now + days * 86_400_000).toISOString(), // after this, an updater must not trust the list
    releases,
  }, null, 2) + '\n');
  writeFileSync(join(folder, 'manifest.json'), manifest);
  writeFileSync(join(folder, 'manifest.json.sig'), sign(null, manifest, createPrivateKey(privatePem)).toString('base64url') + '\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [command, a, b, days] = process.argv.slice(2);
  if (command === 'keygen' && a) {
    const keys = newKeys();
    writeFileSync(a, keys.privatePem, { mode: 0o600, flag: 'wx' }); // refuses to overwrite a key
    console.log(keys.publicKey);
  } else if (command === 'sign' && a && b) {
    signReleases(a, readFileSync(b, 'utf8'), { days: Number(days ?? 30) });
  } else {
    console.error('usage: sign.mjs keygen <private key file> | sign <releases folder> <private key file> [days]');
    process.exit(2);
  }
}
