// The owner's side of an update. This file, the settings next to it and nothing else live in the owner's
// repository: no source of the product. It runs where the deploy credentials are (a build), not in the product.
//
// It takes the signed list of releases from the distributor, checks the signature against the keys in
// trusted.json, chooses a version by fixed rules, checks every file against the list, and only then deploys.
// Whoever asks for an update (the product itself, with nothing but a "start" button) cannot choose what is
// installed: only versions in a list signed by a trusted key, and never an older one.
import { createHash, createPublicKey, verify } from 'node:crypto';

const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v ?? '');
  if (!m) throw new Error(`not a version: ${v}`);
  return m.slice(1).map(Number);
};
export const compare = (a, b) => { const x = parse(a), y = parse(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
const sameLine = (a, b) => { const x = parse(a), y = parse(b); return x[0] === y[0] && x[1] === y[1]; };

/** Returns the list only if one of the trusted keys signed exactly these bytes, and it has not expired. */
export function readManifest(bytes, signature, trustedKeys, now = Date.now()) {
  const signed = trustedKeys.some((x) => {
    try { return verify(null, bytes, createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' }), Buffer.from(signature.trim(), 'base64url')); } catch { return false; }
  });
  if (!signed) throw new Error('the list of releases is not signed by a trusted key');
  const manifest = JSON.parse(bytes);
  if (!(Date.parse(manifest.expires) > now)) throw new Error(`the list of releases expired at ${manifest.expires}`);
  return manifest;
}

/**
 * Chooses what to install.
 * - Nothing installed yet (current is null): the newest release, or the approved one.
 * - Nothing approved: only fixes on the line the owner already runs (same first two numbers).
 * - The owner approved a version: go towards it, never past it, and never down.
 * - A release says from which version it can be reached ("from"), so that data can be carried over step by step.
 * - A release that was deployed here before and taken back (failedHere) is not tried again: without this, every
 *   run would install the same broken release and roll it back, until the distributor withdraws it.
 */
export function choose(manifest, { current, approved, failedHere = [] }) {
  const releases = manifest.releases.filter((r) => !r.withdrawn).sort((a, b) => compare(a.version, b.version));
  if (approved && failedHere.includes(approved)) throw new Error(`${approved} was rolled back here before: it is not installed again`);
  if (current === null) {
    const first = approved ? releases.find((r) => r.version === approved) : releases.at(-1);
    if (!first) throw new Error(approved ? `${approved} is not in the list of releases` : 'the list of releases is empty');
    return { target: first, more: false };
  }
  if (approved) {
    if (!releases.some((r) => r.version === approved)) throw new Error(`${approved} is not in the list of releases`);
    if (compare(approved, current) < 0) throw new Error(`${approved} is older than ${current}: going down is not an update`);
  }
  const reachable = releases.filter((r) => compare(r.version, current) > 0 && compare(r.from ?? '0.0.0', current) <= 0);
  const wanted = reachable.filter((r) => (approved ? compare(r.version, approved) <= 0 : sameLine(r.version, current)));
  const target = wanted.filter((r) => !failedHere.includes(r.version)).at(-1) ?? null;
  const held = wanted.filter((r) => failedHere.includes(r.version)).map((r) => r.version);
  return { target, more: Boolean(approved && target && target.version !== approved), held };
}

/** Downloads the files of one release. Any file that differs from the signed list stops everything. */
export async function download(base, release, fetchFile = fetch) {
  const files = [];
  for (const f of release.files) {
    if (!/^[\w.-]+$/.test(f.path) || f.path.startsWith('.')) throw new Error(`refusing the file name ${f.path}`);
    const answer = await fetchFile(`${base}/${release.version}/${f.path}`);
    if (!answer.ok) throw new Error(`${f.path}: the release host answered ${answer.status}`);
    const bytes = Buffer.from(await answer.arrayBuffer());
    if (bytes.length !== f.bytes || createHash('sha256').update(bytes).digest('hex') !== f.sha256) throw new Error(`${f.path} is not the file that was signed`);
    files.push({ path: f.path, bytes });
  }
  return files;
}

/**
 * One whole update. "deploy", "healthy" and "rollBack" are given from outside, so that the same steps run in
 * a build (with wrangler) and in the check (with stand-ins).
 */
export async function update({ trusted, current, approved, failedHere = [], now = Date.now(), fetchFile = fetch, write, deploy, healthy, rollBack }) {
  const base = trusted.releases.replace(/\/+$/, '');
  const [list, signature] = await Promise.all(['manifest.json', 'manifest.json.sig'].map(async (name) => {
    const answer = await fetchFile(`${base}/${name}`);
    if (!answer.ok) throw new Error(`${name}: the release host answered ${answer.status}`);
    return Buffer.from(await answer.arrayBuffer());
  }));
  const manifest = readManifest(list, signature.toString(), trusted.keys, now);
  const { target, more, held = [] } = choose(manifest, { current, approved, failedHere });
  if (!target) return { installed: null, why: held.length ? `${held.join(', ')} was rolled back here before: waiting for a newer release` : 'nothing newer that may be installed' };
  const files = await download(base, target, fetchFile); // every file is checked before any is written
  await write(files);
  await deploy(target.version);
  if (!(await healthy(target.version))) {
    await rollBack(current);
    return { installed: null, rolledBackTo: current, why: `${target.version} did not answer as it should after the deploy` };
  }
  return { installed: target.version, kind: target.kind, more };
}
