// The owner's side: installs the product on the owner's own Cloudflare account, keeps it up to date, removes it.
// This file, update.mjs, trusted.json and the .site/ folder it makes are all an owner has: no source of the
// product. It needs Node and a wrangler that is logged in (or CLOUDFLARE_API_TOKEN in a build).
//
//   node site.mjs install    a new place under a random name; prints the link that makes the first passkey
//   node site.mjs update     installs what the signed list and the owner's choices allow; rolls back if it is not well
//   node site.mjs code       a new set-up code, for when every passkey is lost
//   node site.mjs remove     takes the place down
//
// .site/ holds the name, the address and the keys of this place. It is the owner's secret: keep it, do not share it.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compare, update } from './update.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const WRANGLER = process.env.SITE_WRANGLER ?? 'wrangler@4.177.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = () => randomBytes(32).toString('base64url');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const say = (...a) => console.log(...a);

/**
 * Is the new release well? ask() gives { status, body } from the updater's door, or null when nothing answered.
 * - It answers with its own number and says it is well: yes.
 * - Nothing answers, or the release before still answers: Cloudflare is still putting it in place. Keep asking.
 * - The new release itself answers that it is not well, or with an error, or with its own "not found", several times
 *   in a row: waiting will not mend it. Say no at once, so that a broken release is seen as briefly as possible.
 *   (An address that says the day's allowance is used up is not broken.)
 *
 * good: how many times in a row it has to answer well. Right after the very first deploy, answers still come from
 * machines that do not have the place yet, also after others answered well: there, once is not enough.
 */
export async function watch(ask, version, { tries = 50, bad = 5, wait = 3000, good = 1 } = {}) {
  let unwell = 0, well = 0;
  for (let i = 0; i < tries; i++) {
    const a = await ask();
    if (a?.body?.version === version && a.body.ok === true) {
      if (++well >= good) return { well: true, asked: i + 1 };
      await sleep(Math.min(wait, 1000));
      continue;
    }
    well = 0;
    // The product answers every failure of its own like a path that does not exist: 404 and the words
    // "not found". This door exists in every release, so those words here mean the new release failed.
    // Cloudflare's own "nothing here yet" (a page, right after a first deploy) is not that: keep asking.
    const own404 = a?.status === 404 && a.text === 'not found\n';
    const itself = Boolean(a) && ((a.body?.version === version && a.body.ok !== true) || own404 || (a.status >= 500 && a.body?.error !== 'quota'));
    unwell = itself ? unwell + 1 : 0;
    if (unwell >= bad) return { well: false, asked: i + 1, why: 'the new release answers, and is not well' };
    await sleep(wait);
  }
  return { well: false, asked: tries, why: 'the new release did not answer' };
}

/**
 * Which release ran at one place in Cloudflare's list of what ran (ran: version ids, oldest first; notes: what is
 * written on each version). A release carries its number as a tag. A changed secret (a new set-up code) makes a
 * version of Cloudflare's own, with the same code and without that tag: its release is the one that ran just before
 * that version first ran (check 29). Anything else without a tag is not known, and null.
 */
export function releaseAt(ran, notes, i) {
  for (let hops = 0; i >= 0 && hops <= ran.length; hops++) {
    const note = notes.get(ran[i]);
    if (note?.['workers/tag']) return note['workers/tag'];
    if (note?.['workers/triggered_by'] !== 'secret') return null;
    i = ran.indexOf(ran[i]) - 1;
  }
  return null;
}

export function site(dir = join(here, '.site'), trustedFile = join(here, 'trusted.json')) {
  const stateFile = join(dir, 'state.json'), dist = join(dir, 'dist');
  const load = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null);
  const save = (state) => { mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(stateFile, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 }); };
  const trusted = JSON.parse(readFileSync(trustedFile, 'utf8'));
  const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
  const wrangler = (...args) => execFileSync('npx', ['--yes', WRANGLER, ...args], { cwd: dist, encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });
  const named = (state) => ['--config', 'wrangler.json', '--name', state.name];
  const json = (...args) => JSON.parse(wrangler(...args, '--json'));

  /** Cloudflare's own record: what ran here, oldest first, and what is written on each version. */
  function record(state) {
    const notes = new Map(json('versions', 'list', ...named(state)).map((v) => [v.id, v.annotations ?? {}]));
    const ran = json('deployments', 'list', ...named(state)).sort((a, b) => Date.parse(a.created_on) - Date.parse(b.created_on)).map((d) => d.versions?.[0]?.version_id);
    return { ran, notes };
  }
  /** Which release runs, asked from Cloudflare's own record and not from the product: a broken-into product can lie. */
  function installed(state) {
    try {
      const { ran, notes } = record(state);
      return { versionId: ran.at(-1) ?? null, tag: releaseAt(ran, notes, ran.length - 1) };
    } catch { return { versionId: null, tag: null }; }
  }
  /** Releases that were deployed here and then taken back: in Cloudflare's list, one followed by an older one. */
  function rolledBack(state) {
    try {
      const { ran, notes } = record(state);
      const tags = ran.map((_, i) => releaseAt(ran, notes, i)).filter((t) => /^\d+\.\d+\.\d+$/.test(t ?? ''));
      const failed = new Set();
      for (let i = 1; i < tags.length; i++) if (compare(tags[i], tags[i - 1]) < 0) failed.add(tags[i - 1]);
      return [...failed];
    } catch { return []; }
  }
  /** What the owner chose on the screen. A lie here can only pick among signed releases newer than the one running. */
  async function wishes(state) {
    try { const r = await fetch(`${state.address}/${state.updater}`); return r.ok ? await r.json() : {}; } catch { return {}; }
  }
  async function healthy(state, version, first = false) {
    const ask = async () => { try { const r = await fetch(`${state.address}/${state.updater}`); const text = await r.text(); let body = null; try { body = JSON.parse(text); } catch { /* not JSON */ } return { status: r.status, body, text }; } catch { return null; } };
    return (await watch(ask, version, { tries: Number(process.env.SITE_TRIES ?? 50), ...(first ? { good: 8, bad: Infinity } : {}) })).well;
  }

  async function run(state, { first = false } = {}) {
    const before = first ? { versionId: null, tag: null } : installed(state);
    if (!first && !before.tag) throw new Error('cannot read from Cloudflare which release is installed: nothing is changed');
    const wish = first ? {} : await wishes(state);
    const approved = wish.approved && before.tag && compare(wish.approved, before.tag) > 0 ? wish.approved : undefined;
    if (!first && !approved && wish.autoSecurity === 'off') return { installed: null, why: 'automatic fixes are switched off, and no newer version is approved' };
    return update({
      trusted, current: before.tag, approved, failedHere: first ? [] : rolledBack(state),
      write: async (files) => {
        rmSync(dist, { recursive: true, force: true });
        mkdirSync(dist, { recursive: true });
        for (const f of files) writeFileSync(join(dist, f.path), f.bytes);
      },
      deploy: async (version) => {
        const extra = first ? ['--secrets-file', join(dir, 'secrets.json')] : [];
        // The product is told where releases come from, so that it can show the owner what is new. It cannot install any.
        const told = ['--var', `RELEASES:${trusted.releases}`, '--var', `TRUSTED:${trusted.keys.join(',')}`];
        const out = wrangler('deploy', ...named(state), '--tag', version, '--message', `release ${version}`, ...told, ...extra);
        const address = out.match(/https:\/\/[A-Za-z0-9.-]+\.workers\.dev/)?.[0];
        if (address && address !== state.address) { state.address = address; save(state); }
        if (!state.address) throw new Error('deployed, but wrangler did not say at which address');
      },
      healthy: (version) => healthy(state, version, first),
      rollBack: async () => { if (before.versionId) wrangler('rollback', before.versionId, ...named(state), '--yes', '--message', 'the new release did not answer'); },
    });
  }

  return {
    load,
    async install() {
      if (load()) throw new Error('.site/ already holds a place: update it, or remove it first');
      // The name is random too: with a default name, the address could be guessed from the account's name.
      const state = { name: `w-${randomBytes(10).toString('hex')}`, door: key(), updater: key(), address: null };
      const code = key();
      save(state);
      writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ DOOR_HASH: hash(state.door), UPDATER_HASH: hash(state.updater), SETUP_HASH: hash(code), MINT_KEY: key(), SEAL_KEY: key() }) + '\n', { mode: 0o600 });
      let outcome;
      try { outcome = await run(state, { first: true }); } finally { rmSync(join(dir, 'secrets.json'), { force: true }); }
      return { ...outcome, link: `${state.address}/${state.door}/#setup=${code}` };
    },
    update: async () => { const state = load(); if (!state) throw new Error('nothing is installed from here'); return run(state); },
    /** The way back in when every passkey is lost. Only someone who can set secrets on the account can do this. */
    async code() {
      const state = load();
      if (!state) throw new Error('nothing is installed from here');
      const code = key();
      execFileSync('npx', ['--yes', WRANGLER, 'secret', 'put', 'SETUP_HASH', ...named(state)], { cwd: dist, env, input: hash(code), stdio: ['pipe', 'pipe', 'pipe'] });
      return { link: `${state.address}/${state.door}/#setup=${code}` };
    },
    async remove() {
      const state = load();
      if (!state) throw new Error('nothing is installed from here');
      wrangler('delete', ...named(state));
      rmSync(dir, { recursive: true, force: true });
      return { removed: state.name };
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const command = process.argv[2];
  const s = site();
  if (!['install', 'update', 'code', 'remove'].includes(command)) { console.error('usage: site.mjs install | update | code | remove'); process.exit(2); }
  try {
    const out = await s[command]();
    if (out.link) { say('Open this link once, on the device that will hold your passkey. It is a key: do not share it.'); say(out.link); }
    const { link, ...rest } = out;
    say(JSON.stringify(rest));
    if (rest.rolledBackTo !== undefined) process.exitCode = 1;
  } catch (e) {
    console.error(String(e.stderr || e.message).split('\n').filter(Boolean).slice(0, 3).join('\n'));
    process.exitCode = 1;
  }
}
