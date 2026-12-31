// Home: the one Object every installation has. It keeps who may come in (the owner's passkeys and sessions, the people
// the owner let into some places), which places there are, the settings, the Secrets, and a short log of what happened
// to the installation itself. What happens in a place is the place's own (place/place.js); it asks Home for three things
// only: to carry a notice to people's phones, and, because only Home can open a Secret, to call another service and to
// check the signature of one that calls. Once a day Home looks after the installation itself (#look).
// Nothing outside reaches it directly: the entrance (index.js) hands over requests it has already let through.
import { DurableObject } from 'cloudflare:workers';
import { budget } from './budget.js';
import { hex, random, same, sha256hex, utf8 } from './bytes.js';
import { createOptions, getOptions, newChallenge, readNew, readSignIn } from './passkey.js';
import { atLeast, levelOf } from './place/api.js';
import { taken } from './place/flowdef.js';
import { newId, placeOf } from './place/keys.js';
import { compare, fetchNews } from './releases.js';
import { open, seal } from './seal.js';
import { newlyMade, selfMade } from './made.js';
import { schemaOf, shape } from './shape.js';
import { newSenderKeys, send } from './webpush.js';
import { VERSION } from './version.js';

const MINUTE = 60_000, DAY = 86_400_000;
const SESSION_DAYS = 30, INVITE_DAYS = 7;
const TIGHT = 80; // from this much of the free allowance (percent) on, the owner is told
const COOKIE = '__Host-s'; // "__Host-": the browser keeps it only for this exact address, over HTTPS

const STEPS = [
  (sql) => {
    for (const t of [
      // A passkey, a session or a subscription without a person is the owner's.
      'passkeys (id TEXT PRIMARY KEY, spki BLOB NOT NULL, count INTEGER NOT NULL, created INTEGER NOT NULL, used INTEGER, person TEXT)',
      'challenges (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, expires INTEGER NOT NULL)',
      'sessions (hash TEXT PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER NOT NULL, person TEXT)',
      'used_codes (hash TEXT PRIMARY KEY, at INTEGER NOT NULL)',
      'settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      'log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, what TEXT NOT NULL, detail TEXT)',
      // The places. Each is an Object of its own, by this id. "main" is always there.
      'namespaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL)',
      // Whom the owner let in, into which places, and how far: see (look, and be told), use (also a desired State and a
      // Command), edit (also add, change, remove).
      'people (id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL)',
      'members (person TEXT NOT NULL, ns TEXT NOT NULL, can TEXT NOT NULL, PRIMARY KEY (person, ns))',
      'invites (hash TEXT PRIMARY KEY, person TEXT NOT NULL, expires INTEGER NOT NULL)',
      // The browsers that asked to be told, and what is kept for this address alone (never in an export).
      'subscriptions (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created INTEGER NOT NULL, failed INTEGER NOT NULL DEFAULT 0, person TEXT)',
      'kept (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      // Secrets the owner hands over (keys of other services), sealed; and the hosts Workflows may call.
      'secrets (name TEXT PRIMARY KEY, sealed BLOB NOT NULL, created INTEGER NOT NULL)',
      'hosts (host TEXT PRIMARY KEY, created INTEGER NOT NULL)',
    ]) sql.exec(`CREATE TABLE ${t}`);
    sql.exec("INSERT INTO namespaces (id, name, created) VALUES ('main', 'Main', 0)");
  },
  (sql) => { sql.exec('ALTER TABLE people ADD COLUMN until INTEGER'); }, // let in until then (seconds); NULL: no end. A trial: docs/research/use-case-catalog.ja.md
];

// What an export carries. Passkeys and sessions are tied to this address and stay behind; so does anything secret.
// People and what they may reach go along, so that the owner can invite them again at the new address.
const EXPORTED = ['settings', 'log', 'namespaces', 'hosts', 'people', 'members'], FORMAT = 2;
// A subscription names the address to send to. Only the known push services are taken, so that nobody can make
// this place send requests to an address of their choosing.
const PUSH_SERVICES = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];
const NEAR = ['wnam', 'enam', 'sam', 'weur', 'eeur', 'apac', 'oc', 'afr', 'me']; // the parts of the world Cloudflare takes as a wish for where an Object lives
const LABEL = /^[^\u0000-\u001f]{1,60}$/, PLACE = /^(main|[ne][\w-]{11})$/;
const LEVELS = ['see', 'use', 'edit'];
const SETTINGS = { approved: /^\d+\.\d+\.\d+$/, autoSecurity: /^(on|off)$/ };

const answer = (status, body, extra = {}) => ({ status, body, ...extra });
const no = (status, error) => answer(status, { error });
class Unfit extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

export class Home extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      const changed = await shape(ctx, STEPS);
      if (changed) this.#log('schema', { ...changed, version: VERSION });
      const told = this.#told(), other = told && told.version !== VERSION; // another version ran here before: the owner hears of it in a moment
      if (!told) this.#told({ version: VERSION });
      if (other || (await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + (other ? 10_000 : this.#pause()));
    });
  }

  #log(what, detail) {
    this.sql.exec('INSERT INTO log (at, what, detail) VALUES (?, ?, ?)', Date.now(), what, detail === undefined ? null : JSON.stringify(detail));
    this.sql.exec('DELETE FROM log WHERE id <= (SELECT max(id) FROM log) - 1000');
  }
  #one(query, ...args) { return this.sql.exec(query, ...args).toArray()[0] ?? null; }
  #all(query, ...args) { return this.sql.exec(query, ...args).toArray(); }
  #place(ns) { return placeOf(this.env, ns); }
  // ---- a trial (made.js): an installation that nobody installed. It makes its own keys, and has its own way in ----
  #mine = null;
  #keepMade(m) { this.sql.exec("INSERT INTO kept (key, value) VALUES ('made', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify(m)); this.#mine = null; }
  async #made() {
    if (this.#mine) return this.#mine;
    if (!this.#one("SELECT 1 FROM kept WHERE key = 'made'")) {
      this.sql.exec("INSERT INTO kept (key, value) VALUES ('made', ?) ON CONFLICT (key) DO NOTHING", JSON.stringify(newlyMade()));
      this.#log('made its own keys');
    }
    // RESET, a Secret that only the Cloudflare account can set: back to how it was when first deployed, but for what is in the places.
    const flag = typeof this.env.RESET === 'string' && this.env.RESET ? await sha256hex(this.env.RESET) : null;
    let m = JSON.parse(this.#one("SELECT value FROM kept WHERE key = 'made'").value); // read after the last await: nothing comes between this and the writing
    if (flag && m.reset !== flag) {
      this.#forgetPeople();
      m = { ...m, door: random(), shown: false, reset: flag };
      this.#keepMade(m);
      this.#log('reset from the Cloudflare account');
    }
    return (this.#mine = { ...m, doorHash: await sha256hex(m.door), updaterHash: await sha256hex(m.updater) });
  }
  /** Every passkey, session and account. What is in the places stays. */
  #forgetPeople() {
    for (const table of ['passkeys', 'sessions', 'challenges', 'used_codes', 'invites', 'subscriptions', 'members', 'people']) this.sql.exec(`DELETE FROM ${table}`);
    this.sql.exec("DELETE FROM kept WHERE key = 'accounts'");
  }
  /** Who is who, where the tables do not say it: the name of each manager (by passkey), and which people are viewers. */
  #accounts(now) {
    if (now) this.sql.exec("INSERT INTO kept (key, value) VALUES ('accounts', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify(now));
    return JSON.parse(this.#one("SELECT value FROM kept WHERE key = 'accounts'")?.value ?? '{"managers":{},"viewers":[]}');
  }
  /** What the entrance and the places need of it. */
  async made() {
    if (!selfMade(this.env)) return null;
    const m = await this.#made();
    return { DOOR_HASH: m.doorHash, UPDATER_HASH: m.updaterHash, MINT_KEY: m.mint, made: '1' };
  }
  /** For "/": the door, until the screen has been opened once. */
  async front() {
    if (!selfMade(this.env)) return null;
    const m = await this.#made();
    return m.shown ? null : m.door;
  }
  /** Where Home reads its own two: from the settings of the Worker, or from what it made. */
  async #secrets() {
    if (!selfMade(this.env)) return this.env;
    return { SEAL_KEY: (await this.#made()).seal };
  }
  /**
   * Who asks, through which door. Elsewhere: the session, or nobody. In an installation that made its own keys: the door
   * has to be the one of this moment (wrong: true), and as long as no manager has a passkey, whoever has it is the owner (free).
   */
  async #who(cookie, door) {
    const mine = selfMade(this.env) ? await this.#made() : null;
    if (mine && !same(door ?? '', mine.door)) return { wrong: true };
    const free = Boolean(mine) && !this.#one('SELECT 1 FROM passkeys WHERE person IS NULL LIMIT 1');
    return { mine, free, who: (await this.#session(cookie)) ?? (free ? { hash: 'open', person: null } : null) };
  }
  /** A trial: the names of moments a place may be put back to, kept here (a place that goes back forgets what it was told). The last ten that people kept, and the last five kept by itself (auto). */
  #moments(ns, more) {
    const key = `moments ${ns}`, l = JSON.parse(this.#one('SELECT value FROM settings WHERE key = ?', key)?.value ?? '[]').filter((m) => m.time > Date.now() / 1000 - 30 * 86400);
    if (!more) return l;
    this.sql.exec('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify([...l.filter((m) => Boolean(m.auto) !== Boolean(more.auto)), ...l.filter((m) => Boolean(m.auto) === Boolean(more.auto)).concat(more).slice(more.auto ? -5 : -10)].sort((x, y) => x.time - y.time)));
  }
  /** A trial: a place that went back is put right with the others (Place.rejoin). It starts anew a moment later, so this may take more than one try. */
  async #rejoin(ns, was, by) {
    const names = Object.fromEntries(this.#all('SELECT id, name FROM namespaces').map((n) => [n.id, n.name]));
    for (let i = 0, why; ; i++) { try { return await this.#place(ns).rejoin(was, names, by); } catch (e) { why = e.message; } if (i === 4) return { failed: why }; await new Promise((r) => setTimeout(r, 500 * 2 ** i)); }
  }
  #settings() { return Object.fromEntries(this.#all("SELECT key, value FROM settings WHERE key NOT LIKE 'moments %'").map((r) => [r.key, r.value])); }

  /** For the updater: which version answers, whether it is well, and what the owner allowed. Nothing else. */
  status() {
    const s = this.#settings(), schema = schemaOf(this.sql);
    return { version: VERSION, schema, ok: schema >= STEPS.length, approved: s.approved ?? null, autoSecurity: s.autoSecurity ?? 'on' };
  }

  // ---- looking after the installation itself, once a day ----
  #pause() { return this.env.LOCAL === '1' && this.env.LOOK_SECONDS ? this.env.LOOK_SECONDS * 1000 : DAY; } // a test does not wait a day
  /** What the owner has been told, so that each thing is told once. */
  #told(now) {
    if (now) this.sql.exec("INSERT INTO kept (key, value) VALUES ('told', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify(now));
    const kept = this.#one("SELECT value FROM kept WHERE key = 'told'");
    return kept && JSON.parse(kept.value);
  }
  async alarm() {
    await this.ctx.storage.setAlarm(Date.now() + this.#pause());
    try { await this.#ended(); await this.#look(); } catch (e) { console.error('look', e.message); }
  }
  /** Did the version change, and did it go back? Is there a newer one that waits for a yes? Is the free allowance
   *  running out? (The numbers are the estimate that the screen shows too.) */
  async #look() {
    const had = this.#told() ?? {}, now = { ...had, version: VERSION }, say = [];
    if (had.version && had.version !== VERSION) {
      this.#log('version', { from: had.version, to: VERSION });
      if ([had.version, VERSION].every((v) => /^\d+\.\d+\.\d+$/.test(v)) && compare(VERSION, had.version) < 0) say.push(['back', VERSION, had.version]);
    }
    const newer = (await fetchNews(this.env, VERSION)).waiting?.at(-1)?.version;
    if (newer && newer !== had.newer) { now.newer = newer; if (newer !== this.#settings().approved) say.push(['newer', newer]); }
    const b = await this.#budget(), most = b.percent[b.tightest];
    if (most >= TIGHT && !had.tight) say.push(['tight', Math.round(most)]);
    now.tight = most >= (had.tight ? TIGHT - 10 : TIGHT); // near the line, it is not told again and again
    this.#told(now);
    for (const s of say) { this.#log('told', { say: s }); await this.push({ title: 'HubShip', text: s.join(' '), say: s }); }
  }
  async #budget() {
    const days = [];
    for (const n of this.#names(this.#reach(null))) try { days.push({ id: n.id, name: n.name, ...(await this.#place(n.id).day()) }); } catch (e) { days.push({ id: n.id, name: n.name, error: e.message }); }
    return budget(days);
  }

  // ---- what places ask for ----
  /**
   * A Workflow reaches out: another service, or a program of the owner's own. Only Home does this, because only
   * Home can open a Secret, and it opens one only into a request to a host the owner allowed.
   * Returns { status, kept } (2xx; kept: the parts of the answer that the Workflow asked for), or { final } for an answer
   * that trying again will not change; throws for one that might.
   */
  async call({ url, method = 'POST', headers = {}, body, keep, key }) {
    const to = new URL(url);
    if (!this.#one('SELECT 1 FROM hosts WHERE host = ?', to.host)) return { final: `${to.host} is not an allowed host` };
    if (to.protocol !== 'https:' && !(this.env.LOCAL === '1' && to.hostname === '127.0.0.1')) return { final: 'only https' };
    const missing = [];
    const put = async (text, as = (v) => v) => {
      let out = text;
      for (const m of text.matchAll(/\{\{\s*secret\.([A-Za-z0-9_-]{1,40})\s*\}\}/g)) {
        const row = this.#one('SELECT sealed FROM secrets WHERE name = ?', m[1]);
        const value = row ? await open(await this.#secrets(), row.sealed, m[1]) : null;
        if (value === null) missing.push(m[1]); else out = out.replaceAll(m[0], () => as(value)); // a function: "$&" in a Secret means nothing
      }
      return out;
    };
    // A trial (docs/research/use-case-catalog.ja.md): a Secret may stand in the address, after the host. Many services
    // give an address that is itself the key (an incoming webhook). Where a call goes is never a Secret: the host is
    // the one that was written and allowed, and what is put in cannot change it.
    let goes = to;
    if (url.includes('{{')) {
      try { goes = new URL(await put(url, (v) => encodeURI(v).replace(/[?#]/g, encodeURIComponent))); } catch { return { final: 'with the Secret put in, this is not an address' }; }
      if (goes.origin !== to.origin || goes.username || goes.password) return { final: 'a Secret does not say where a call goes' };
    }
    const sent = new Headers();
    for (const [k, v] of Object.entries(headers)) sent.set(k, await put(v));
    const text = body === undefined || body === null ? undefined : typeof body === 'string' ? await put(body) : await put(JSON.stringify(body), (v) => JSON.stringify(v).slice(1, -1)); // inside JSON, written as JSON
    if (missing.length) return { final: `no such Secret: ${missing.join(', ')}` };
    if (text !== undefined && typeof body !== 'string' && !sent.has('Content-Type')) sent.set('Content-Type', 'application/json');
    sent.set('Idempotency-Key', key); // the same Step tried twice says so, and the other side can count it once
    const r = await fetch(goes, { method, headers: sent, body: method === 'GET' ? undefined : text, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (r.ok && keep) return { status: r.status, kept: taken(await firstOf(r.body, 200_000), keep) };
    await r.body?.cancel();
    if (r.ok) return { status: r.status };
    if (r.status >= 500 || r.status === 429 || r.status === 408) throw new Error(`${to.host} answered ${r.status}`);
    return { final: `${to.host} answered ${r.status}` };
  }

  /** Was this really sent by the service that knows the Secret? said: what it put into its header; more than one while
   *  it changes its Secret. whsec: the Secret is written as whsec_<base64>, and the key is the bytes in it. */
  async signed({ secret, text, said, prefix = '', as = 'hex', whsec }) {
    const row = this.#one('SELECT sealed FROM secrets WHERE name = ?', secret), key = row && await open(await this.#secrets(), row.sealed, secret);
    if (!key) return false;
    let bytes = utf8(key);
    if (whsec) try { bytes = Uint8Array.from(atob(key.replace(/^whsec_/, '')), (c) => c.charCodeAt(0)); } catch { return false; }
    if (!bytes.length) return false;
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), utf8(text)));
    return said.some((s) => (as === 'base64' ? same(s, prefix + btoa(String.fromCharCode(...mac))) : same(s.toLowerCase(), prefix.toLowerCase() + hex(mac))));
  }

  /** The key pair that proves to the push services who sends. Made on first use; it never leaves this Object.
   *  If it is lost (a new place, an import), every browser has to subscribe again. */
  async #sender() {
    const kept = this.#one("SELECT value FROM kept WHERE key = 'push'");
    if (kept) return JSON.parse(kept.value);
    const made = await newSenderKeys();
    this.sql.exec("INSERT INTO kept (key, value) VALUES ('push', ?)", JSON.stringify(made));
    return made;
  }
  /** A place tells its people something: every browser of the owner's, and of those who were let into it. It is kept
   *  in the place already; this only carries it. The push services do so without being able to read it.
   *  say: one of the hub's own sentences; the browser puts it into its own language (HUB in screen/says.js). */
  async push({ ns = null, title, text, say, only, to, asks }) { // to (a trial): of the people of this place, only these (their ids, or "owner")
    // only: to the browsers of this one person (null: the owner), whatever the place
    const message = { title: String(title ?? '').slice(0, 60), body: String(text).slice(0, 300), ns, ...(say ? { say } : {}), ...(asks ? { asks } : {}) };
    const rows = only !== undefined ? this.sql.exec('SELECT endpoint, p256dh, auth FROM subscriptions WHERE person IS ?', only).toArray()
      : to !== undefined ? this.sql.exec('SELECT endpoint, p256dh, auth FROM subscriptions WHERE (person IS NULL AND ?) OR person IN (SELECT m.person FROM members m JOIN people p ON p.id = m.person WHERE m.ns = ? AND (p.until IS NULL OR p.until > ?) AND m.person IN (SELECT value FROM json_each(?)))', to.includes('owner') ? 1 : 0, ns ?? '', Math.floor(Date.now() / 1000), JSON.stringify(to)).toArray()
      : this.sql.exec('SELECT endpoint, p256dh, auth FROM subscriptions WHERE person IS NULL OR person IN (SELECT m.person FROM members m JOIN people p ON p.id = m.person WHERE m.ns = ? AND (p.until IS NULL OR p.until > ?))', ns ?? '', Math.floor(Date.now() / 1000)).toArray();
    if (!rows.length) return [];
    const sender = await this.#sender(), subject = this.#settings().address ?? 'https://localhost';
    const results = [];
    for (const row of rows) {
      let status;
      try { status = (await send({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, message, sender, subject, { urgency: 'high' })).status; } catch (e) { status = `failed: ${e.message}`; }
      // 404 and 410: the browser no longer wants it. Anything else that keeps failing is dropped after a while.
      if (status === 404 || status === 410) this.sql.exec('DELETE FROM subscriptions WHERE endpoint = ?', row.endpoint);
      else if (status !== 201 && status !== 200) this.sql.exec('UPDATE subscriptions SET failed = failed + 1 WHERE endpoint = ?', row.endpoint);
      results.push({ service: new URL(row.endpoint).host, status });
    }
    this.sql.exec('DELETE FROM subscriptions WHERE failed >= 20');
    return results;
  }

  // ---- who may come in ----

  async #challenge(kind) {
    const now = Date.now();
    this.sql.exec('DELETE FROM challenges WHERE expires < ?', now);
    // Asking is free for anyone who knows the door; keep only the newest few so that asking cannot fill the store.
    this.sql.exec('DELETE FROM challenges WHERE hash NOT IN (SELECT hash FROM challenges ORDER BY expires DESC LIMIT 15)');
    const challenge = newChallenge();
    this.sql.exec('INSERT INTO challenges (hash, kind, expires) VALUES (?, ?, ?)', await sha256hex(challenge), kind, now + 5 * MINUTE);
    return challenge;
  }
  /** A challenge is good once. */
  async #spend(challenge, kind) {
    const hash = await sha256hex(challenge);
    const row = this.#one('DELETE FROM challenges WHERE hash = ? AND kind = ? RETURNING expires', hash, kind);
    return Boolean(row) && row.expires > Date.now();
  }

  async #session(cookie) {
    const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]{20,})`).exec(cookie ?? '')?.[1];
    if (!token) return null;
    const hash = await sha256hex(token);
    const row = this.#one('SELECT expires, person FROM sessions WHERE hash = ?', hash);
    return row && row.expires > Date.now() ? { hash, person: row.person ?? null } : null;
  }

  /**
   * The set-up code lets someone add a passkey without being signed in. It is given at install, works until a
   * passkey has been made with it, and never again. Whoever can set secrets on the Cloudflare account can give
   * a new one: that is the only way back in when every passkey is lost.
   */
  async #codeOpens(code) {
    const want = (await this.#secrets()).SETUP_HASH;
    if (!want || typeof code !== 'string' || code.length < 20) return null;
    const hash = await sha256hex(code);
    if (!same(hash, want)) return null;
    return this.#one('SELECT 1 FROM used_codes WHERE hash = ?', hash) ? null : hash;
  }

  /** An invitation lets one person make their first passkey. It is good once, and for a week. */
  async #inviteOpens(code) {
    if (typeof code !== 'string' || code.length < 20) return null;
    const hash = await sha256hex(code);
    const row = this.#one('SELECT person, expires FROM invites WHERE hash = ?', hash);
    return row && row.expires > Date.now() ? { hash, person: row.person } : null;
  }
  async #invite(person) {
    const code = random(32);
    this.sql.exec('DELETE FROM invites WHERE person = ? OR expires < ?', person, Date.now());
    this.sql.exec('INSERT INTO invites (hash, person, expires) VALUES (?, ?, ?)', await sha256hex(code), person, Date.now() + INVITE_DAYS * DAY);
    return code;
  }

  /** The places someone may reach, and how far. The owner reaches all. */
  #reach(person) {
    if (person === null) return new Map(this.#all('SELECT id FROM namespaces').map((n) => [n.id, 'owner']));
    if (this.#accounts().viewers.includes(person)) return new Map(this.#all('SELECT id FROM namespaces').map((n) => [n.id, 'see'])); // a trial (made.js): a viewer looks at every place
    // A trial: someone let in until a day is, after it, as someone let into nothing. What they were let into is kept,
    // so that a later day brings all of it back.
    const until = this.#one('SELECT until FROM people WHERE id = ?', person)?.until;
    if (until && until <= Date.now() / 1000) return new Map();
    return new Map(this.#all('SELECT ns, can FROM members WHERE person = ?', person).map((m) => [m.ns, m.can]));
  }
  /** Their day has passed: a page of theirs that is still open hears nothing more. Looked at once a day; what they ask for is refused from the very second on. */
  async #ended() {
    for (const p of this.#all('SELECT id FROM people WHERE until IS NOT NULL AND until <= ?', Math.floor(Date.now() / 1000))) await Promise.all(this.#all('SELECT ns FROM members WHERE person = ?', p.id).map((m) => this.#place(m.ns).leave(p.id).catch(() => {})));
  }
  #names(reach) { return this.#all('SELECT id, name, created FROM namespaces ORDER BY created, name').filter((n) => reach.has(n.id)).map((n) => ({ ...n, can: reach.get(n.id) })); }

  /** A page wants to hear at once what happens in a place. Returns who it is, or null. */
  async live({ cookie, origin, requestOrigin, ns, door }) {
    if (requestOrigin !== origin) return null;
    const { who } = await this.#who(cookie, door);
    return who && this.#reach(who.person).has(ns) ? who.person ?? 'owner' : null;
  }

  // ---- the screen's requests ----

  /** One request from the owner's screen. Returns { status, body, cookie?, download? }. */
  async screen({ method, path, body, query, cookie, origin, host, requestOrigin, door }) {
    try {
      // A page on another site must not be able to make the owner's browser act here.
      if (method !== 'GET' && requestOrigin !== origin) return no(403, 'from another site');
      // Who asks: nobody (session null), the owner (person null), or someone the owner invited. An invited person
      // reaches the places they were invited to, and nothing else.
      const { wrong, mine, free, who } = await this.#who(cookie, door);
      if (wrong) return no(404, 'no such thing');
      const session = who?.hash ?? null, person = who?.person ?? null;
      const route = `${method} ${path}`;
      const where = { origin, host };

      if (route === 'GET state') {
        const first = Boolean(mine) && !mine.shown; // the screen is opened for the first time: from now on "/" is not there
        if (first) this.#keepMade({ ...mine, doorHash: undefined, updaterHash: undefined, shown: true });
        const base = { version: VERSION, signedIn: Boolean(session), hasPasskey: Boolean(this.#one('SELECT 1 FROM passkeys LIMIT 1')), ...(mine ? { made: true, open: free, ...(first ? { first } : {}) } : {}) };
        if (!session) return answer(200, base);
        const names = this.#accounts();
        const namespaces = this.#names(this.#reach(person)), passkeys = this.#all('SELECT id, created, used FROM passkeys WHERE person IS ? ORDER BY created', person).map((k) => (mine && !person ? { ...k, name: names.managers[k.id] ?? null } : k));
        if (person) return answer(200, { ...base, guest: true, ...(names.viewers.includes(person) ? { viewer: true } : {}), ...this.#one('SELECT name, until FROM people WHERE id = ?', person), namespaces, passkeys });
        return answer(200, { ...base, schema: schemaOf(this.sql), settings: { approved: null, autoSecurity: 'on', ...this.#settings(), address: undefined }, namespaces, passkeys, log: this.#all('SELECT at, what, detail FROM log ORDER BY id DESC LIMIT 30') });
      }

      if (route === 'POST signin/start') return answer(200, getOptions(host, await this.#challenge('get')));
      if (route === 'POST signin/finish') {
        const key = this.#one('SELECT spki, count, person FROM passkeys WHERE id = ?', String(body?.id ?? ''));
        if (!key) return no(401, 'not let in');
        let read;
        try { read = await readSignIn(body, new Uint8Array(key.spki), where); } catch { return no(401, 'not let in'); }
        if (!(await this.#spend(read.challenge, 'get'))) return no(401, 'not let in');
        // A counter that goes backwards means the key was copied. Keys that sync between devices always say 0.
        if ((read.count || key.count) && read.count <= key.count) { this.#log('signin refused', { why: 'counter' }); return no(401, 'not let in'); }
        const token = random(32), now = Date.now();
        this.sql.exec('DELETE FROM sessions WHERE expires < ?', now);
        this.sql.exec('INSERT INTO sessions (hash, created, expires, person) VALUES (?, ?, ?, ?)', await sha256hex(token), now, now + SESSION_DAYS * DAY, key.person ?? null);
        this.sql.exec('UPDATE passkeys SET count = ?, used = ? WHERE id = ?', read.count, now, body.id);
        this.#log('signin');
        return answer(200, { ok: true }, { cookie: `${COOKIE}=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; Secure; HttpOnly; SameSite=Strict` });
      }

      if (route === 'POST passkey/start' || route === 'POST passkey/finish') {
        const code = session ? null : await this.#codeOpens(body?.code);
        const invite = session || code ? null : await this.#inviteOpens(body?.code);
        if (!session && !code && !invite) return no(401, 'not let in');
        const asManager = invite?.person.startsWith('@') ? invite.person.slice(1) : null; // a trial (made.js): invited as a manager, under this name
        const whose = session ? person : invite && !asManager ? invite.person : null; // the new passkey is this person's (null: the owner's)
        const called = mine && whose === null ? asManager ?? (LABEL.test(body?.name ?? '') ? body.name : null) : null;
        if (mine && whose === null && route === 'POST passkey/finish' && !called) return no(400, 'a manager needs a name');
        if (route === 'POST passkey/start') {
          const have = this.sql.exec('SELECT id FROM passkeys WHERE person IS ?', whose).toArray().map((r) => r.id);
          return answer(200, createOptions(host, await this.#challenge('create'), have));
        }
        let made;
        try { made = await readNew(body, where); } catch (e) { return no(400, e.message); }
        if (!(await this.#spend(made.challenge, 'create'))) return no(400, 'too late, or asked twice');
        if (this.#one('SELECT 1 FROM passkeys WHERE id = ?', made.id)) return no(409, 'this passkey is already here');
        this.ctx.storage.transactionSync(() => {
          this.sql.exec('INSERT INTO passkeys (id, spki, count, created, person) VALUES (?, ?, 0, ?, ?)', made.id, made.spki, Date.now(), whose);
          if (code) this.sql.exec('INSERT INTO used_codes (hash, at) VALUES (?, ?)', code, Date.now());
          if (invite) this.sql.exec('DELETE FROM invites WHERE hash = ?', invite.hash);
          if (called) { const a = this.#accounts(); this.#accounts({ ...a, managers: { ...a.managers, [made.id]: called } }); }
          this.#log('passkey added', { by: code ? 'set-up code' : invite ? 'invitation' : whose ? 'invited person' : 'owner', ...(whose ? { person: whose } : {}), ...(called ? { name: called } : {}) });
        });
        if (free) { // the first manager: from this moment everyone signs in, and this browser is in already
          const token = random(32), now = Date.now();
          this.sql.exec('INSERT INTO sessions (hash, created, expires, person) VALUES (?, ?, ?, NULL)', await sha256hex(token), now, now + SESSION_DAYS * DAY);
          this.sql.exec('UPDATE passkeys SET used = ? WHERE id = ?', now, made.id);
          return answer(200, { ok: true }, { cookie: `${COOKIE}=${token}; Path=/; Max-Age=${SESSION_DAYS * 86400}; Secure; HttpOnly; SameSite=Strict` });
        }
        return answer(200, { ok: true });
      }

      if (!session) return no(401, 'not let in');

      if (route === 'POST signout') {
        this.sql.exec('DELETE FROM sessions WHERE hash = ?', session);
        return answer(200, { ok: true }, { cookie: `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict` });
      }
      if (route === 'POST passkey/remove') {
        if (this.#one('SELECT count(*) AS n FROM passkeys WHERE person IS ?', person).n < 2) return no(409, 'the last passkey stays');
        const gone = this.#one('DELETE FROM passkeys WHERE id = ? AND person IS ? RETURNING id', String(body?.id ?? ''), person);
        if (!gone) return no(404, 'no such passkey');
        this.sql.exec('DELETE FROM sessions WHERE hash != ? AND person IS ?', session, person); // whoever held that key is out
        if (mine && !person) { const a = this.#accounts(), { [gone.id]: _, ...rest } = a.managers; this.#accounts({ ...a, managers: rest }); }
        this.#log('passkey removed');
        return answer(200, { ok: true });
      }
      const reach = this.#reach(person), [top, ns, ...inside] = path.split('/');
      if (route === 'GET namespaces') return answer(200, { namespaces: await this.#overview(reach) });
      // A trial: one value, place by place (shops side by side). Each place someone may reach is asked: one request to
      // each, so a look at 20 places is 20 requests of the day. One that cannot answer does not hide the others.
      if (route === 'GET across') {
        const places = await Promise.all(this.#names(reach).map(async (n) => { try { const r = await this.#place(n.id).api({ id: person ?? 'owner', kind: person ? 'person' : 'owner' }, 'GET', 'across', null, query ?? {}); return r.status === 200 ? { id: n.id, name: n.name, ...r.body } : { status: r.status, ...r.body }; } catch (e) { return { id: n.id, name: n.name, error: e.message }; } }));
        const bad = places.find((x) => x.status); return bad ? no(bad.status, bad.error) : answer(200, { places });
      }
      if (top === 'namespaces' && ns !== undefined) return await this.#inPlace(method, ns, inside, body, query ?? {}, person, reach);
      if (person) {
        // Everything else is the owner's, but for the notices to their own browser. It answers as if it were not
        // there: they cannot see that there is more.
        if (top !== 'push') return no(404, 'no such thing');
      }
      if (mine && (path === 'accounts' || path.startsWith('accounts/') || path === 'door' || path === 'auth/off')) return await this.#way(route, body, free);
      if (route === 'POST namespaces') {
        if (!LABEL.test(body?.name ?? '')) return no(400, 'a Namespace needs a name');
        if (this.#one('SELECT count(*) AS n FROM namespaces').n >= 50) return no(409, 'too many Namespaces');
        // A trial: a place may be asked to live near some part of the world. An Object comes to live near whoever
        // reaches it first, and stays; so the wish goes along with the very first call, and with no later one. It is a
        // wish: Cloudflare puts it as near as it has room (check 32: asked for South America, it came to North America).
        if (body.near !== undefined && !NEAR.includes(body.near)) return no(400, `near is one of ${NEAR.join(', ')}`);
        // Another trial: "within": "eu" is no wish but a bound. The place is made, runs and is kept in the European Union.
        if (body.within !== undefined && (body.within !== 'eu' || body.near !== undefined)) return no(400, 'within is "eu", and then without near');
        const id = newId(body.within ? 'e' : 'n');
        if (body.within) try { await this.#place(id).api({ id: 'owner', kind: 'owner' }, 'GET', '', null, {}); } catch (e) { return no(501, e.message); }
        this.sql.exec('INSERT INTO namespaces (id, name, created) VALUES (?, ?, ?)', id, body.name, Date.now());
        if (body.near !== undefined) await this.env.PLACE.get(this.env.PLACE.idFromName(id), { locationHint: body.near }).api({ id: 'owner', kind: 'owner' }, 'POST', 'settings', { near: body.near });
        if (body.zone !== undefined) await this.#place(id).api({ id: 'owner', kind: 'owner' }, 'POST', 'settings', { zone: body.zone });
        this.#log('namespace added', { id });
        return answer(200, { id });
      }
      if (path === 'people' || path.startsWith('people/')) return await this.#people(method, path.split('/').slice(1), body);
      if (route === 'POST settings') {
        for (const [key, value] of Object.entries(body ?? {})) {
          if (!SETTINGS[key]) return no(400, `no such setting: ${key}`);
          if (value === null) { this.sql.exec('DELETE FROM settings WHERE key = ?', key); continue; }
          if (typeof value !== 'string' || !SETTINGS[key].test(value)) return no(400, `not a value for ${key}`);
          this.sql.exec('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
        }
        this.#log('settings', body);
        return answer(200, { ok: true });
      }
      if (route === 'GET updates') return answer(200, await fetchNews(this.env, VERSION));
      if (route === 'GET export') return answer(200, null, { download: this.#export() });
      if (route === 'POST import') return await this.#import(body);
      if (route === 'GET budget') return answer(200, await this.#budget());
      if (route === 'GET secrets') return answer(200, { secrets: this.sql.exec('SELECT name, created FROM secrets ORDER BY name').toArray(), hosts: this.sql.exec('SELECT host, created FROM hosts ORDER BY host').toArray() });
      if (route === 'POST secrets') {
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(body?.name ?? '') || typeof body.value !== 'string' || !body.value || body.value.length > 2000) return no(400, 'a Secret has a short name and a value');
        const sealed = await seal(await this.#secrets(), body.value, body.name);
        if (!sealed) return no(500, 'this place cannot keep Secrets');
        this.sql.exec('INSERT INTO secrets (name, sealed, created) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET sealed = excluded.sealed, created = excluded.created', body.name, sealed, Date.now());
        this.#log('secret kept', { name: body.name });
        return answer(200, { ok: true }); // a Secret goes in and is used; it is never shown again
      }
      if (route === 'POST secrets/remove') { this.sql.exec('DELETE FROM secrets WHERE name = ?', String(body?.name ?? '')); return answer(200, { ok: true }); }
      if (route === 'POST hosts') {
        const host = String(body?.host ?? '').toLowerCase();
        // A name, not a number: an address written as numbers could point anywhere.
        if (!/^(?=.{4,200}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(:\d{2,5})?$/.test(host) && !(this.env.LOCAL === '1' && /^127\.0\.0\.1:\d+$/.test(host))) return no(400, 'a host is a name like api.example.com');
        if (host === new URL(origin).host) return no(400, 'not this place itself');
        this.sql.exec('INSERT OR IGNORE INTO hosts (host, created) VALUES (?, ?)', host, Date.now());
        this.#log('host allowed', { host });
        return answer(200, { ok: true });
      }
      if (route === 'POST hosts/remove') { this.sql.exec('DELETE FROM hosts WHERE host = ?', String(body?.host ?? '')); return answer(200, { ok: true }); }
      if (route === 'GET push') return answer(200, { key: (await this.#sender()).publicKey, browsers: this.#one('SELECT count(*) AS n FROM subscriptions WHERE person IS ?', person).n });
      if (route === 'POST push/subscribe') {
        let url;
        try { url = new URL(body?.endpoint); } catch { return no(400, 'not an address'); }
        const local = this.env.LOCAL === '1' && url.hostname === '127.0.0.1'; // a stand-in push service, when working on the product
        if (!local && !(url.protocol === 'https:' && PUSH_SERVICES.some((p) => p.test(url.hostname)))) return no(400, 'not a known push service');
        if (typeof body.keys?.p256dh !== 'string' || typeof body.keys?.auth !== 'string' || body.endpoint.length > 1000) return no(400, 'keys are missing');
        if (this.#one('SELECT count(*) AS n FROM subscriptions').n >= 20) return no(409, 'too many browsers');
        this.sql.exec('INSERT INTO subscriptions (endpoint, p256dh, auth, created, person) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, person = excluded.person, failed = 0', body.endpoint, body.keys.p256dh, body.keys.auth, Date.now(), person);
        // The push services want to know who sends: this place's own address, which the browser just used.
        this.sql.exec("INSERT INTO settings (key, value) VALUES ('address', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", origin.replace(/^http:/, 'https:'));
        return answer(200, { ok: true });
      }
      if (route === 'POST push/unsubscribe') { this.sql.exec('DELETE FROM subscriptions WHERE endpoint = ? AND person IS ?', String(body?.endpoint ?? ''), person); return answer(200, { ok: true }); }
      if (route === 'POST push/test') return answer(200, { pushed: await this.push({ title: 'test', text: String(body?.text ?? 'test').slice(0, 100), only: person }) }); // to whoever asks, and nobody else
      return no(404, 'no such thing');
    } catch (e) {
      console.error('screen', path, e.message);
      return no(500, 'something went wrong here');
    }
  }

  // ---- the places ----

  /** Every place someone may reach, with the little that a list shows. One that cannot answer does not hide the others. */
  async #overview(reach) {
    const who = { id: 'owner', kind: 'owner' };
    return Promise.all(this.#names(reach).map(async (n) => { try { return { ...n, ...(await this.#place(n.id).api(who, 'GET', '')).body, id: n.id, name: n.name }; } catch (e) { return { ...n, error: e.message }; } }));
  }
  async #inPlace(method, ns, inside, body, query, person, reach) {
    const can = PLACE.test(ns) ? reach.get(ns) : undefined, rest = inside.join('/'), route = `${method} ${rest}`;
    if (!can) return no(404, 'no such Namespace'); // not theirs: the same as not there
    // Whether they may do it is asked before whether it is there, so a refusal tells nothing about what exists.
    if (can !== 'owner') {
      if (['POST ', 'GET export', 'POST remove', 'GET moment', 'GET moments', 'POST moments', 'POST back'].includes(route)) return no(403, 'only the owner does this');
      if (!atLeast(can, levelOf(method, rest))) return no(403, levelOf(method, rest) === 'owner' ? 'only the owner does this' : can === 'use' ? 'you may use what is here, not change it' : 'you may only look');
    }
    const place = this.#place(ns);
    if (route === 'POST ') {
      if (!LABEL.test(body?.name ?? '')) return no(400, 'not a name');
      this.sql.exec('UPDATE namespaces SET name = ? WHERE id = ?', body.name, ns);
      return answer(200, { ok: true });
    }
    if (route === 'GET export') return answer(200, null, { download: this.#export(ns) });
    // A trial (check 30): a place as it was at a moment before. Cloudflare keeps thirty days of every Object, so this
    // needs no export taken beforehand. All that came into the place since is gone; what is kept here (its name, who
    // may reach it) is not touched. The answer names the moment just before, so that going back can itself be undone:
    // it is written here, since the place forgets that it was ever asked.
    if (route === 'GET moment') { const ago = Number(query.ago); try { return answer(200, { moment: await place.moment(Number.isInteger(ago) && ago >= 1 && ago <= 30 * 86400 ? ago : undefined), time: Math.floor(Date.now() / 1000) }); } catch (e) { return no(501, e.message); } }
    if (route === 'GET moments') return answer(200, { moments: this.#moments(ns).reverse() });
    if (route === 'POST moments') { // keeps the name of now, with a word on why
      if (!LABEL.test(body?.why ?? '')) return no(400, 'not a name');
      try { this.#moments(ns, { moment: await place.moment(), time: Math.floor(Date.now() / 1000), why: body.why }); } catch (e) { return no(501, e.message); }
      return answer(200, { ok: true });
    }
    if (route === 'POST back') {
      const ago = body?.ago, moment = body?.moment;
      if (!(moment === undefined ? Number.isInteger(ago) && ago >= 1 && ago <= 30 * 86400 : typeof moment === 'string' && /^[0-9a-f-]{20,200}$/.test(moment))) return no(400, 'back: ago (seconds, up to thirty days), or moment (a name that "moment" gave)');
      let undo, was; try { was = await place.standing(); undo = await place.back(moment ?? null, ago ?? null); } catch (e) { return no(/not implement/i.test(e.message) ? 501 : 409, e.message); }
      try { await place.end(); } catch { /* it ends here: that is how it goes back */ }
      if (typeof undo === 'string') this.#moments(ns, { moment: undo, time: Math.floor(Date.now() / 1000), undo: true });
      const moved = await this.#rejoin(ns, was, person ?? 'owner');
      this.#log('place put back', { id: ns, ...(moment === undefined ? { ago } : {}), undo, moved });
      return answer(200, { undo, moved });
    }
    if (inside.length === 3 && inside[0] === 'devices' && inside[2] === 'move' && method === 'POST') { // to another place, with the key it has: it has to be theirs to change, too
      const to = String(body?.to ?? ''), id = inside[1], by = person ?? 'owner', named = (n) => this.#one('SELECT name FROM namespaces WHERE id = ?', n)?.name;
      if (to === ns || !reach.has(to) || !atLeast(reach.get(to), 'edit')) return no(404, 'no such Namespace');
      const d = await place.packed(id);
      if (!d) return no(404, 'no such device');
      if (d.stays) return no(409, 'a relay and those behind it stay together');
      let there; try { there = await this.#place(to).arrive(d, by, named(ns)); } catch (e) { return no(409, e.message); }
      await place.leftFor(id, to, there, named(to), by);
      return answer(200, { ns: to, id: there });
    }
    if (route === 'POST remove') { // everything in it goes with it
      if (ns === 'main') return no(409, 'the first Namespace stays');
      await place.empty({ gone: true });
      for (const [table, key] of [['members', 'ns'], ['namespaces', 'id']]) this.sql.exec(`DELETE FROM ${table} WHERE ${key} = ?`, ns);
      this.sql.exec('DELETE FROM settings WHERE key = ?', `moments ${ns}`);
      this.#log('namespace removed', { id: ns });
      return answer(200, { ok: true });
    }
    const csv = /^datasets\/([\w-]+)\/csv$/.exec(rest);
    if (csv && method === 'GET') { const download = await place.csv(csv[1], query); return download ? answer(200, null, { download, type: 'text/csv; charset=utf-8', file: 'values.csv' }) : no(404, 'no such Dataset, or no such value'); }
    const kept = /^files\/(x[0-9a-f]{32})$/.exec(rest);
    if (kept && method === 'GET') { const f = await place.file(null, null, kept[1], 0); return f ? answer(200, null, { download: f.body, type: 'application/octet-stream', file: f.name }) : no(404, 'no such file'); }
    const owner = can === 'owner', flows = owner && ['flows', 'asks'].includes(inside[0]) && method === 'POST';
    const who = { id: person ?? 'owner', kind: owner ? 'owner' : 'person', ...(flows ? { hosts: this.#all('SELECT host FROM hosts').map((h) => h.host), secrets: this.#all('SELECT name FROM secrets').map((x) => x.name) } : {}) };
    // A trial: before something is taken away, the name of that moment is kept by itself. Where there are no moments, it goes on without.
    const cut = method === 'POST' && /^(devices|datasets|flows)\/[\w-]+\/(remove|forget)$/.exec(rest), moment = cut ? await place.moment().catch(() => null) : null, done = await place.api(who, method, rest, body, query);
    if (moment && done.status === 200) this.#moments(ns, { moment, time: Math.floor(Date.now() / 1000), auto: cut[2] === 'forget' ? 'values' : cut[1] });
    return done;
  }

  // ---- everything out, and back in ----
  // One JSON value a line. The first line says what this is; what each place says ends with how many rows it was; the
  // last line says how many places. It flows through: neither way does all of it lie in memory at once.

  /** Everything, or one Namespace (only): the same kind of file. */
  #export(only = null) {
    const spaces = this.#all('SELECT id, name FROM namespaces ORDER BY created').filter((n) => !only || n.id === only);
    this.#log('export', only ? { ns: only } : undefined);
    const self = this, line = (x) => utf8(JSON.stringify(x) + '\n');
    const parts = (async function* () {
      yield line({ export: FORMAT, version: VERSION, schema: schemaOf(self.sql), at: new Date().toISOString(), ...(only ? { only: spaces[0].name } : {}) });
      if (!only) for (const table of EXPORTED) for (const row of self.#all(`SELECT * FROM ${table}`)) if (table !== 'settings' || row.key !== 'address') yield line({ object: 'home', table, row }); // the address belongs to this place
      for (const { id } of spaces) yield* await self.#place(id).exportStream();
      yield line({ end: true, places: spaces.length });
    })();
    return new ReadableStream({ type: 'bytes', async pull(c) { const { done, value } = await parts.next(); if (done) { c.close(); c.byobRequest?.respond(0); } else c.enqueue(value); }, async cancel() { await parts.return(); } });
  }

  /** Everything goes into a newly installed place only: two histories are never mixed. One Namespace comes in as a new
   *  one, at any time. Devices come back without their keys (those belonged to the old address). If anything is wrong,
   *  what had been brought in goes again. */
  async #import(stream) {
    if (!(stream instanceof ReadableStream)) return no(400, 'not an export');
    let head = null, end = null, now = null, rows = 0; const home = [], made = [];
    const fits = (l) => l.row && typeof l.row === 'object' && !Array.isArray(l.row) && Object.keys(l.row).every((k) => /^[a-z_]+$/.test(k));
    const hand = async () => { if (now?.batch.length) { await this.#place(now.id).importPage(now.batch); now.batch = []; now.size = 0; } };
    try {
      for await (const text of linesOf(stream)) {
        let l; try { l = JSON.parse(text); } catch { throw new Unfit('a line cannot be read'); }
        if (!head) {
          if (l.export !== FORMAT) throw new Unfit('not an export this version can read');
          if (l.schema > STEPS.length) throw new Unfit(`it was written by a newer version (${l.version}): update first`, 409);
          if (!l.only && !(await this.#isNew())) throw new Unfit('this place already has data: import only into a newly installed one', 409);
          head = l; continue;
        }
        if (end) throw new Unfit('something follows its end');
        if (l.end && l.object === undefined) { end = l; continue; }
        if (l.object === 'home') { if (head.only || !EXPORTED.includes(l.table) || !fits(l)) throw new Unfit('it holds something this version does not know'); home.push(l); rows++; continue; }
        const id = /^place:(.*)$/.exec(l.object ?? '')?.[1];
        if (!PLACE.test(id ?? '')) throw new Unfit('it holds something this version does not know');
        if (l.table === undefined && !l.end) {
          if (now || (head.only && made.length)) throw new Unfit('its places are not in order');
          now = { from: id, id: head.only ? newId(id.startsWith('e') ? 'e' : 'n') : id, rows: 0, batch: [], size: 0 };
          made.push(now.id); await this.#place(now.id).importBegin(l.schema); continue;
        }
        if (now?.from !== id) throw new Unfit('its places are not in order');
        if (l.end) { await hand(); if (l.rows !== now.rows) throw new Unfit('rows are missing'); await this.#place(now.id).importEnd(); now = null; continue; }
        if (!fits(l)) throw new Unfit('it holds something this version does not know');
        now.batch.push(l); now.rows++; rows++; now.size += text.length;
        if (now.batch.length >= 500 || now.size > 1_000_000) await hand();
      }
      if (!head) throw new Unfit('not an export');
      if (!end || now || end.places !== made.length) throw new Unfit('it is cut short');
      this.ctx.storage.transactionSync(() => {
        if (head.only) this.sql.exec('INSERT INTO namespaces (id, name, created) VALUES (?, ?, ?)', made[0], String(head.only).slice(0, 60), Date.now());
        else this.sql.exec('DELETE FROM log');
        for (const { table, row } of home) { const keys = Object.keys(row); this.sql.exec(`INSERT OR REPLACE INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...Object.values(row)); }
        if (made.some((id) => !this.#one('SELECT 1 FROM namespaces WHERE id = ?', id))) throw new Unfit('it holds a place that it does not list');
        this.#log('import', { from: head.version, written: head.at, rows });
      });
      return answer(200, { ok: true, rows, places: made });
    } catch (e) {
      for (const id of made) try { await this.#place(id).empty({ gone: id !== 'main' }); } catch { /* there was nothing yet */ }
      if (!(e instanceof Unfit)) console.error('import', e.message);
      return no(e.status ?? 400, `the export does not fit: ${e.message}`);
    }
  }
  async #isNew() { return !this.#one("SELECT 1 FROM settings WHERE key != 'address' LIMIT 1") && this.#one('SELECT count(*) AS n FROM namespaces').n === 1 && !this.#one('SELECT 1 FROM people LIMIT 1') && (await this.#place('main').isEmpty()); }

  // ---- a trial (made.js): the way in, where the product made its own keys. Managers and viewers, the door, and going back to no signing in ----

  async #way(route, body, free) {
    const acc = this.#accounts(), lastOf = (person) => this.#one('SELECT max(used) AS used, count(*) AS n FROM passkeys WHERE person = ?', person);
    if (route === 'GET accounts') {
      return answer(200, { open: free,
        managers: this.#all('SELECT id, created, used FROM passkeys WHERE person IS NULL ORDER BY created').map((k) => ({ ...k, name: acc.managers[k.id] ?? null })),
        waiting: this.#all("SELECT person, expires FROM invites WHERE person LIKE '@%' AND expires > ? ORDER BY expires", Date.now()).map((i) => ({ name: i.person.slice(1), expires: i.expires })),
        viewers: this.#all('SELECT id, name, created FROM people ORDER BY created').filter((p) => acc.viewers.includes(p.id)).map((p) => ({ ...p, used: lastOf(p.id).used, passkeys: lastOf(p.id).n, invited: Boolean(this.#one('SELECT 1 FROM invites WHERE person = ? AND expires > ?', p.id, Date.now())) })) });
    }
    if (route === 'POST accounts') {
      if (free) return no(409, 'make your own passkey first: then people can be added');
      if (!LABEL.test(body?.name ?? '') || !['manager', 'viewer'].includes(body.role)) return no(400, 'a person needs a name, and a role: manager, viewer');
      if (this.#one('SELECT count(*) AS n FROM people').n + this.#one("SELECT count(*) AS n FROM invites WHERE person LIKE '@%'").n >= 50) return no(409, 'too many people');
      if (body.role === 'manager') { this.#log('manager invited', { name: body.name }); return answer(200, { code: await this.#invite('@' + body.name) }); }
      const made = newId('p');
      this.sql.exec('INSERT INTO people (id, name, created, until) VALUES (?, ?, ?, NULL)', made, body.name, Date.now());
      this.#accounts({ ...acc, viewers: [...acc.viewers, made] });
      this.#log('viewer invited', { id: made });
      return answer(200, { id: made, code: await this.#invite(made) });
    }
    if (route === 'POST accounts/invite' || route === 'POST accounts/remove') {
      const id = String(body?.id ?? '');
      if (!acc.viewers.includes(id)) return no(404, 'no such viewer'); // a manager is a passkey: passkey/remove
      if (route === 'POST accounts/invite') return answer(200, { id, code: await this.#invite(id) });
      const out = await this.#people('POST', [id, 'remove'], {});
      this.#accounts({ ...acc, viewers: acc.viewers.filter((v) => v !== id) });
      return out;
    }
    if (route === 'POST door') { // a new address for the screen: the old one is not there any more
      const m = await this.#made(), door = random();
      this.#keepMade({ ...m, doorHash: undefined, updaterHash: undefined, door });
      this.#log('the address of the screen was made anew');
      return answer(200, { door }, { anew: true });
    }
    if (route === 'POST auth/off') { // back to no signing in: whoever has the address is the owner again
      if (free) return no(409, 'nobody signs in here as it is');
      this.#forgetPeople();
      this.#log('signing in was turned off');
      return answer(200, { ok: true }, { cookie: `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict` });
    }
    return no(404, 'no such thing');
  }

  // ---- the people the owner lets in ----

  async #people(method, [id, what], body) {
    const route = `${method} ${id ? (what ?? '.') : ''}`;
    const reachOk = (r) => r !== null && typeof r === 'object' && !Array.isArray(r) && Object.entries(r).every(([ns, can]) => LEVELS.includes(can) && this.#one('SELECT 1 FROM namespaces WHERE id = ?', ns));
    const untilOk = (u) => u === undefined || u === null || (Number.isInteger(u) && u > Date.now() / 1000 && u < 1e11); // seconds, and still to come
    const letIn = (person, reach) => { this.sql.exec('DELETE FROM members WHERE person = ?', person); for (const [ns, can] of Object.entries(reach)) this.sql.exec('INSERT INTO members (person, ns, can) VALUES (?, ?, ?)', person, ns, can); };
    // What a page of theirs still hears has to end too, in every place they leave.
    const leave = (person, places) => Promise.all(places.map((ns) => this.#place(ns).leave(person)));
    if (route === 'GET ') {
      return answer(200, { people: this.#all('SELECT id, name, created, until FROM people ORDER BY created').map(({ until, ...p }) => ({ ...p, ...(until ? { until, ended: until <= Date.now() / 1000 } : {}), reach: Object.fromEntries(this.#all('SELECT ns, can FROM members WHERE person = ?', p.id).map((m) => [m.ns, m.can])),
        passkeys: this.#one('SELECT count(*) AS n FROM passkeys WHERE person = ?', p.id).n, invited: Boolean(this.#one('SELECT 1 FROM invites WHERE person = ? AND expires > ?', p.id, Date.now())) })) });
    }
    if (route === 'POST ') {
      if (selfMade(this.env) && !this.#one('SELECT 1 FROM passkeys WHERE person IS NULL LIMIT 1')) return no(409, 'make your own passkey first: then people can be added');
      if (!LABEL.test(body?.name ?? '') || !reachOk(body.reach)) return no(400, `a person needs a name, and which Namespaces they reach: ${LEVELS.join(', ')}`);
      if (!untilOk(body.until)) return no(400, 'until: a time still to come, in seconds');
      if (this.#one('SELECT count(*) AS n FROM people').n >= 50) return no(409, 'too many people');
      const made = newId('p');
      this.sql.exec('INSERT INTO people (id, name, created, until) VALUES (?, ?, ?, ?)', made, body.name, Date.now(), body.until ?? null);
      letIn(made, body.reach);
      this.#log('person invited', { id: made });
      return answer(200, { id: made, code: await this.#invite(made) }); // the code is shown once; only its hash is kept
    }
    if (!this.#one('SELECT 1 FROM people WHERE id = ?', id ?? '')) return no(404, 'no such person');
    if (route === 'POST .') {
      if (body?.name !== undefined && !LABEL.test(body.name)) return no(400, 'not a name');
      if (body?.reach !== undefined && !reachOk(body.reach)) return no(400, `which Namespaces they reach: ${LEVELS.join(', ')}`);
      if (!untilOk(body?.until)) return no(400, 'until: a time still to come, in seconds');
      if (body?.until !== undefined) this.sql.exec('UPDATE people SET until = ? WHERE id = ?', body.until, id); // null: no end
      if (body?.name !== undefined) this.sql.exec('UPDATE people SET name = ? WHERE id = ?', body.name, id);
      if (body?.reach !== undefined) { const had = [...this.#reach(id).keys()]; letIn(id, body.reach); await leave(id, had.filter((ns) => !(ns in body.reach))); } // it holds from their next request on
      return answer(200, { ok: true });
    }
    if (route === 'POST invite') return answer(200, { id, code: await this.#invite(id) });
    if (route === 'POST remove') {
      const had = [...this.#reach(id).keys()];
      for (const table of ['passkeys', 'sessions', 'subscriptions', 'members', 'invites']) this.sql.exec(`DELETE FROM ${table} WHERE person = ?`, id);
      this.sql.exec('DELETE FROM people WHERE id = ?', id);
      this.#log('person removed', { id });
      await leave(id, had);
      return answer(200, { ok: true });
    }
    return no(404, 'no such thing');
  }
}

/** JSON from outside, if it is JSON and not longer than this; else null. */
async function firstOf(stream, most) {
  let text = '';
  if (stream) for await (const part of stream.pipeThrough(new TextDecoderStream())) { text += part; if (text.length > most) return null; }
  try { return JSON.parse(text); } catch { return null; }
}
async function* linesOf(stream) {
  let rest = '';
  for await (const part of stream.pipeThrough(new TextDecoderStream())) { const l = (rest + part).split('\n'); rest = l.pop(); for (const x of l) if (x) yield x; }
  if (rest.trim()) yield rest;
}
