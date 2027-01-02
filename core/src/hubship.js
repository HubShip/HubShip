// The one Object that keeps everything: devices, what they sent, what runs by itself, who may come in. The entrance
// (index.js) hands over only requests whose URL was made here.
import { DurableObject } from 'cloudflare:workers';
import { Automations } from './automations.js';
import { random, sha256hex } from './bytes.js';
import { consoleApi } from './console.js';
import { Controls } from './controls.js';
import { Bad, Data } from './data.js';
import { Days } from './days.js';
import { Devices } from './devices.js';
import { Files } from './files.js';
import { Fixes } from './fixes.js';
import { Jobs } from './jobs.js';
import { readMail } from './mail.js';
import { mint, urlOf } from './keys.js';
import { LOGS, Logs } from './logs.js';
import { compare, fetchNews } from './latest.js';
import { Outside } from './outside.js';
import { People } from './people.js';
import { program } from './program.js';
import { Reports } from './reports.js';
import { PACK } from './records.js';
import { shape } from './shape.js';
import { Urls } from './urls.js';
import { VERSION } from './version.js';
const DAY = 86_400_000;

const STEPS = [
  (sql) => {
    for (const t of [
      'setting (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID',
      'url (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, token TEXT, name TEXT, can TEXT, ref INTEGER, created INTEGER NOT NULL) WITHOUT ROWID',
      // What is collected: the kind, the device (0: not known), the time.
      'channel (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, process TEXT)',
      'field (channel INTEGER NOT NULL, name TEXT NOT NULL, label TEXT, unit TEXT, created INTEGER NOT NULL, PRIMARY KEY (channel, name)) WITHOUT ROWID',
      // Devices. guest: it gave no identifier, and is forgotten after a while.
      'device (id INTEGER PRIMARY KEY AUTOINCREMENT, identifier TEXT UNIQUE, name TEXT, guest INTEGER NOT NULL DEFAULT 0, model TEXT, version TEXT, created INTEGER NOT NULL, seen INTEGER, manual TEXT, program TEXT)',
      'tag (device INTEGER NOT NULL, tag TEXT NOT NULL, PRIMARY KEY (device, tag)) WITHOUT ROWID',
      'session (device INTEGER PRIMARY KEY, hash TEXT UNIQUE, expires INTEGER, since INTEGER, settings TEXT NOT NULL, state TEXT, stateAt INTEGER)',
      'command (id INTEGER PRIMARY KEY AUTOINCREMENT, device INTEGER NOT NULL, name TEXT NOT NULL, args TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, result TEXT, done INTEGER, by TEXT)',
      // What runs by itself.
      'automation (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, active INTEGER NOT NULL, def TEXT NOT NULL, next INTEGER, created INTEGER NOT NULL)',
      'waiting (automation INTEGER NOT NULL, device INTEGER NOT NULL, due INTEGER NOT NULL, fired INTEGER NOT NULL, what TEXT, PRIMARY KEY (automation, device)) WITHOUT ROWID',
      'run (id INTEGER PRIMARY KEY AUTOINCREMENT, automation INTEGER NOT NULL, at INTEGER NOT NULL, device INTEGER NOT NULL, what TEXT NOT NULL, detail TEXT NOT NULL)',
      'job (id INTEGER PRIMARY KEY AUTOINCREMENT, due INTEGER NOT NULL, tries INTEGER NOT NULL, what TEXT NOT NULL, def TEXT NOT NULL)',
      'notice (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, say TEXT)',
      'ask (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, by TEXT NOT NULL, what TEXT NOT NULL, body TEXT NOT NULL, why TEXT NOT NULL, state TEXT NOT NULL, who TEXT)',
      'card (id INTEGER PRIMARY KEY AUTOINCREMENT, def TEXT NOT NULL)',
      'file (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL)',
      'part (file INTEGER NOT NULL, n INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (file, n))',
      // People, and what goes out.
      'person (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL, created INTEGER NOT NULL)',
      'passkey (id TEXT PRIMARY KEY, spki BLOB NOT NULL, count INTEGER NOT NULL, created INTEGER NOT NULL, used INTEGER, person INTEGER NOT NULL)',
      'login (hash TEXT PRIMARY KEY, person INTEGER NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL)',
      'challenge (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, expires INTEGER NOT NULL)',
      'invite (hash TEXT PRIMARY KEY, person INTEGER NOT NULL, expires INTEGER NOT NULL)',
      'subscription (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, person INTEGER, created INTEGER NOT NULL)',
      'secret (name TEXT PRIMARY KEY, sealed BLOB NOT NULL, created INTEGER NOT NULL)',
      'host (host TEXT PRIMARY KEY, created INTEGER NOT NULL)',
      'log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT, what TEXT NOT NULL, detail TEXT NOT NULL)',
      'usage (day TEXT NOT NULL, device INTEGER NOT NULL, requests INTEGER NOT NULL, written INTEGER NOT NULL, read INTEGER NOT NULL, PRIMARY KEY (day, device)) WITHOUT ROWID',
    ]) sql.exec(`CREATE TABLE ${t}`);
    sql.exec('CREATE INDEX command_device ON command (device, id)');
    sql.exec('CREATE INDEX run_automation ON run (automation, id)');
  },
  (sql) => { // who is told, and when
    sql.exec('CREATE TABLE destination (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, people TEXT, hours TEXT)');
    for (const c of ['dest TEXT', 'quiet INTEGER']) sql.exec(`ALTER TABLE notice ADD COLUMN ${c}`);
  },
  (sql) => { // ways: browsers, mail, other services. Nobody is told any more without a destination; whoever was, stays so
    for (const c of ['destination ADD COLUMN ways TEXT', 'destination ADD COLUMN own INTEGER', 'notice ADD COLUMN sent TEXT']) sql.exec(`ALTER TABLE ${c}`);
    if (!sql.exec('SELECT 1 FROM subscription LIMIT 1').toArray().length) return;
    const hours = sql.exec("SELECT value FROM setting WHERE key = 'everyone'").toArray()[0]?.value ?? '{}', { id } = sql.exec("INSERT INTO destination (name, hours, own) VALUES ('Everyone', ?, 1) RETURNING id", hours).one();
    for (const a of sql.exec('SELECT id, def FROM automation').toArray()) { const def = JSON.parse(a.def); for (const x of [...def.then, ...(def.back ?? [])]) if (x.do === 'notify') x.to ??= id; sql.exec('UPDATE automation SET def = ? WHERE id = ?', JSON.stringify(def), a.id); }
  },
  (sql) => { sql.exec('ALTER TABLE field ADD COLUMN hidden INTEGER'); }, // not shown on the console; what was kept stays
  (sql) => { // the browsers keep what they have read: which days that are over were touched again. And nothing is counted any more
    sql.exec('CREATE TABLE late (channel INTEGER NOT NULL, day INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (channel, day)) WITHOUT ROWID');
    for (const c of ['clearedTo', 'clearedAt']) sql.exec(`ALTER TABLE channel ADD COLUMN ${c} INTEGER`);
    sql.exec('DELETE FROM usage');
  },
  () => {}, // a form of the records that lasted a day
  (sql) => { // many records in one row (records.js). Those of the forms before are not taken along, and the browsers begin anew
    for (const t of ['record', 'pack']) sql.exec(`DROP TABLE IF EXISTS ${t}`); sql.exec(PACK);
    sql.exec('DELETE FROM late'); sql.exec("DELETE FROM setting WHERE key IN ('epoch', 'gather')");
  },
  (sql) => { // what was put right afterwards, and what was there before (fixes.js)
    sql.exec('CREATE TABLE fix (id INTEGER PRIMARY KEY AUTOINCREMENT, channel INTEGER NOT NULL, at INTEGER NOT NULL, who TEXT, def TEXT NOT NULL, n INTEGER NOT NULL, first INTEGER, last INTEGER, next INTEGER, undone INTEGER, undoneBy TEXT)');
    sql.exec('CREATE TABLE was (fix INTEGER NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (fix, n)) WITHOUT ROWID'); sql.exec('CREATE INDEX fix_channel ON fix (channel, id)');
  },
  (sql) => { sql.exec('ALTER TABLE file ADD COLUMN report INTEGER'); }, // 1: a table that an Automation kept
  (sql) => { for (const c of ['controls', 'panel']) sql.exec(`ALTER TABLE device ADD COLUMN ${c} TEXT`); }, // what can be moved: as the device says it, and as a person wrote it (controls.js)
  () => {}, // a form of the logs that lasted a day
  (sql) => { for (const t of ['logs', 'logdata']) sql.exec(`DROP TABLE IF EXISTS ${t}`); for (const t of LOGS) sql.exec(t); }, // one measurement as one thing (logs.js)
];

export class HubShip extends DurableObject {
  #settings = new Map(); #alarm = null;
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    for (const [k, C] of Object.entries({ data: Data, devices: Devices, automations: Automations, outside: Outside, people: People, files: Files, urls: Urls, jobs: Jobs, days: Days, fixes: Fixes, reports: Reports, controls: Controls, logs: Logs })) this[k] = new C(this);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking this
    ctx.blockConcurrencyWhile(async () => {
      await shape(ctx, STEPS); this.#alarm = await ctx.storage.getAlarm();
      await this.made();
      if (this.#alarm === null) this.arm(Date.now() + DAY);
    });
  }
  all(query, ...args) { return this.sql.exec(query, ...args).toArray(); }
  one(query, ...args) { return this.all(query, ...args)[0]; }
  run(query, ...args) { this.all(query, ...args); }
  setting(key, other) { if (!this.#settings.has(key)) { const r = this.one('SELECT value FROM setting WHERE key = ?', key); this.#settings.set(key, r ? JSON.parse(r.value) : undefined); } return this.#settings.get(key) ?? other; }
  set(key, value) { this.run('INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value)); this.#settings.set(key, value); }
  forget() { this.#settings.clear(); this.data.forget(); this.days.forget(); this.devices.forget(); this.automations.forget(); }
  get zone() { return this.setting('zone', 'UTC'); }
  log(who, what, detail) { this.run('INSERT INTO log (at, who, what, detail) VALUES (?, ?, ?, ?)', Date.now(), who ?? null, what, JSON.stringify(detail)); }
  arm(at) { if (Number.isFinite(at) && (this.#alarm === null || at < this.#alarm)) { this.#alarm = Math.max(at, Date.now()); this.ctx.storage.setAlarm(this.#alarm); } }

  // ---- what it makes for itself when it is used for the first time ----
  /** Its own secrets and the first URLs. RESET, which only the Cloudflare account can set, brings back the first state: a new console URL, and nobody signs in. */
  async made() {
    let m = this.setting('made');
    if (!m) {
      const first = { mark: random(), seal: random(), door: null, shown: false, reset: null }, door = await mint(first.mark, 'p');
      if (!(m = this.setting('made'))) { this.set('made', m = { ...first, door: door.token, doorHash: door.hash }); await this.urls.make('s'); await this.urls.make('c'); }
    }
    const flag = typeof this.env.RESET === 'string' && this.env.RESET ? await sha256hex(this.env.RESET) : null;
    if (flag && m.reset !== flag) { const door = await mint(m.mark, 'p'); this.set('made', m = { ...m, door: door.token, doorHash: door.hash, shown: false, reset: flag }); this.people.clear(); this.log(null, 'reset', {}); }
    return m;
  }
  async mark() { return (this.setting('made') ?? (await this.made())).mark; }
  async isDoor(hash) { return (await this.made()).doorHash === hash; }
  /** For CONSOLE_PATH alone: where the console is, until it has been opened once. */
  async front() { const m = await this.made(); return m.shown ? null : '/' + urlOf(this.env, m.door); }
  /** How this one looks: its name, the colour at the top, and which pictures the owner gave (a number that changes with the picture). */
  get look() { const { name = 'HubShip', band = 'sun', icon = 0, photo = 0 } = this.setting('look') ?? {}; return { name, band, icon, photo }; }
  /** Changes the look. A picture comes as { type, data: base64 }, made small by the browser; null is ours again. */
  dress(x) {
    const now = this.look, no = (why) => { throw new Bad(why); };
    if (x.name !== undefined) now.name = String(x.name ?? '').trim() || 'HubShip';
    if (x.band !== undefined) { if (!['sun', 'sky', 'leaf', 'rose', 'night'].includes(x.band)) no('no such colour'); now.band = x.band; }
    for (const k of ['icon', 'photo']) if (x[k] !== undefined) {
      if (x[k] === null) { now[k] = 0; this.set(k, null); continue; }
      const { type, data } = x[k]; if (!['image/png', 'image/jpeg', 'image/webp'].includes(type) || typeof data !== 'string' || !/^[A-Za-z0-9+/]+=*$/.test(data)) no('a picture is PNG, JPEG or WebP');
      this.set(k, { type, data }); now[k] = Date.now();
    }
    this.set('look', now);
  }
  /** Name and pictures for the browser. The URL has to be that of the console; the banner is only for those who are let in. */
  async face(hash, what, cookie) {
    if (!(await this.isDoor(hash)) || (what === 'photo' && !(await this.people.who({ headers: new Headers({ Cookie: cookie }) })))) return null;
    const x = this.look, p = x[what] ? this.setting(what) : null; return { name: x.name, own: Boolean(x.icon), ...(p ?? {}) };
  }
  /** After going back to an earlier moment: what the browsers hold does not count any more. */
  async anew() { this.days.renew(); this.closeScreens(); }
  async newDoor(by) { const m = await this.made(), door = await mint(m.mark, 'p'); this.set('made', { ...m, door: door.token, doorHash: door.hash, shown: true }); this.closeScreens(); this.log(by, 'new console URL', {}); return urlOf(this.env, door.token); }

  // ---- requests ----
  async fetch(request) {
    const url = new URL(request.url), [, , token, ...rest] = url.pathname.split('/').map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
    try {
      const hash = await sha256hex(token), kind = token[0], no = () => { throw new Bad('not found', 404); };
      if (kind === 'p') { if (!(await this.isDoor(hash))) no(); return await consoleApi(this, request, url, rest.slice(1)); }
      const upgrade = request.headers.get('Upgrade') === 'websocket';
      if (kind === 'd') {
        const device = this.devices.owner(hash); if (!device) no();
        if (upgrade) return rest.length ? no() : this.#line(device);
        if (request.method === 'GET') return rest.length ? no() : Response.json(this.devices.handed(device));
        if (rest[0] === 'logs' && rest.length > 1 && rest.length < 4) return await this.#log(request, url, this.#keeps(device), rest[1], rest[2], device);
        const body = await json(request); if (rest.length > 1) no();
        const more = rest[0] ? this.data.take(rest[0], this.#keeps(device), body) : (this.devices.told(device, body), {});
        if (rest[0]) this.devices.heard(device, Date.now(), Date.now());
        return Response.json({ ...this.devices.handed(device), ...more });
      }
      if (kind === 'f' && request.method === 'GET') { const u = this.urls.find(hash, 'f'); return u ? this.files.serve(u.ref) : no(); }
      const u = this.urls.find(hash, kind); if (!u) no();
      if (kind === 'a') return await program(this, u, request, url, rest, request.method === 'POST' ? await json(request) : null);
      if (request.method !== 'POST') no();
      if (kind === 's') { if (rest[0] === 'logs' && rest.length > 1 && rest.length < 4) return await this.#log(request, url, 0, rest[1], rest[2]); if (rest.length !== 1 || !rest[0]) no(); return Response.json(this.data.take(rest[0], 0, await json(request))); }
      if (kind === 'c') { if (rest.length) no(); return Response.json(await this.devices.connect(url.origin, await json(request), url)); }
      if (kind === 'w') { const text = await request.text(); let data; try { data = JSON.parse(text); } catch { data = /^[^=&\s]+=/.test(text) ? Object.fromEntries(new URLSearchParams(text)) : text ? { text } : {}; } this.automations.webhook(u.ref, data); return Response.json({ ok: true }); }
      return no();
    } catch (e) {
      if (!e.status) { console.error('inside', e.stack ?? e.message); throw e; }
      return Response.json({ error: e.message }, { status: e.status });
    }
  }
  /** Logs over HTTP: POST …/logs/<category> begins one, POST …/logs/<category>/<id> adds to it. JSON says more than the data; anything else is the data. ?n= numbers the pieces. */
  async #log(request, url, n, category, id, device) {
    const bytes = await request.arrayBuffer(), type = request.headers.get('Content-Type') ?? '', q = url.searchParams.get('n'); let x;
    if (type.startsWith('application/octet-stream')) x = { data: bytes }; else { const text = new TextDecoder().decode(bytes); if (text.trimStart().startsWith('{')) { try { x = JSON.parse(text); } catch { throw new Bad('not JSON'); } } else x = { data: text }; }
    if (device) this.devices.heard(device, Date.now(), 0);
    try { return Response.json(this.ctx.storage.transactionSync(() => { const { data, end } = x, into = id ?? `l${this.logs.begin(n, category, x)}`; return this.logs.said(n, into, id ? x : { data, end }, { category, piece: q === null ? null : Number(q) }); })); }
    catch (e) { if (e.status === 413 && id) this.logs.end(Number(id.slice(1))); throw e; } // full: that is its end, too
  }
  /** A mail came. False when nobody here is waiting for it. */
  async mail(to, bytes) {
    return this.automations.mail(to, readMail(new Uint8Array(bytes)));
  }
  /** Records of a device that gave no identifier belong to no device. */
  #keeps(n) { return this.one('SELECT guest FROM device WHERE id = ?', n)?.guest ? 0 : n; }

  // ---- lines that stay open ----
  #line(n) {
    const { 0: theirs, 1: ours } = new WebSocketPair();
    for (const ws of this.devices.lines(n)) ws.close(4000, 'another line was opened');
    this.ctx.acceptWebSocket(ours, [`d${n}`]); ours.serializeAttachment({ device: n });
    ours.send(JSON.stringify(this.devices.handed(n)));
    this.devices.heard(n, Date.now(), 0); this.tell({ device: this.devices.id(n) });
    return new Response(null, { status: 101, webSocket: theirs });
  }
  /** A page of the console that stays open hears at once what changes. */
  screen(who) {
    const { 0: theirs, 1: ours } = new WebSocketPair();
    this.ctx.acceptWebSocket(ours, ['screen']); ours.serializeAttachment({ person: who.id, role: who.role });
    ours.send(JSON.stringify({ at: this.days.listened() }));
    return new Response(null, { status: 101, webSocket: theirs });
  }
  tell(what) {
    if (what.channels || what.devices || what.device) this.days.changed();
    const screens = this.ctx.getWebSockets('screen'); if (!screens.length) return; const text = JSON.stringify(what); let less; // who sees the dashboard only hears of what is on it
    for (const ws of screens) {
      if (ws.readyState !== WebSocket.READY_STATE_OPEN) continue; const admin = ws.deserializeAttachment()?.role === 'admin';
      if (!admin && less === undefined) { const on = new Set(what.records || what.again ? this.days.cards().map((c) => c.channel) : []), records = (what.records ?? []).map((r) => this.days.seen(r)).filter(Boolean), again = (what.again ?? []).filter((x) => on.has(x.channel)); less = records.length || again.length ? JSON.stringify({ at: what.at, again, records }) : (what.device || what.devices || what.going) && this.days.moving(what) ? JSON.stringify({ cards: true }) : null; }
      if (admin || less) try { ws.send(admin ? text : less); } catch { /* it is going */ }
    }
  }
  /** person: only the pages of this one (null: those of nobody in particular); left out: all. */
  closeScreens(person) { for (const ws of this.ctx.getWebSockets('screen')) if (person === undefined || (ws.deserializeAttachment()?.person ?? null) === person) try { ws.close(4003, 'not let in any more'); } catch { /* gone */ } }

  async webSocketMessage(ws, raw) {
    const mine = ws.deserializeAttachment() ?? {}, { device } = mine; if (!device) return;
    let m = null; const say = (x) => { try { ws.send(JSON.stringify(x)); } catch { /* gone */ } };
    try {
      if (typeof raw !== 'string') { // numbers as they are, for the log that this line began last
        const id = mine.logs?.at(-1); if (!id) throw new Bad('begin a log first'); const r = this.logs.said(this.#keeps(device), `l${id}`, { data: raw }, { line: mine.logs }); this.devices.heard(device, Date.now(), 0); return say(r);
      }
      if (raw === 'ping') return ws.send('pong');
      try { m = JSON.parse(raw); } catch { throw new Bad('not JSON'); }
      if (m === null || typeof m !== 'object' || Array.isArray(m)) throw new Bad('not an object');
      let more = {};
      if (m.channel !== undefined) { if (!Array.isArray(m.records)) throw new Bad('records: a list'); more = this.data.take(m.channel, this.#keeps(device), m.records); }
      if (m.log !== undefined) {
        const keeps = this.#keeps(device); let { log: id, ...x } = m;
        if (typeof id !== 'string') { const n = this.logs.begin(keeps, id?.category, id, true); ws.serializeAttachment({ ...mine, logs: mine.logs = [...(mine.logs ?? []), n] }); x = { data: id.data }; id = `l${n}`; }
        more = this.logs.said(keeps, id, x, { line: mine.logs }); if (x.end) ws.serializeAttachment({ ...mine, logs: mine.logs.filter((n) => `l${n}` !== id) });
      }
      if (m.done || m.change || m.state || m.controls) this.devices.told(device, m); else this.devices.heard(device, Date.now(), Date.now());
      if (m.n !== undefined) say({ n: m.n, status: 200, ...more });
    } catch (e) {
      if (!e.status) console.error('line', e.stack);
      say({ ...(m?.n !== undefined ? { n: m.n } : {}), status: e.status ?? 500, error: e.status ? e.message : 'something went wrong here' });
    }
  }
  async webSocketClose(ws) { const { device: d, logs } = ws.deserializeAttachment() ?? {}; for (const n of logs ?? []) this.logs.end(n); if (d) this.tell({ device: this.devices.id(d) }); }
  async webSocketError(ws) { return this.webSocketClose(ws); }

  // ---- by the clock ----
  async alarm() {
    this.#alarm = null; const now = Date.now(); let again = now + DAY;
    try { again = Math.min(again, this.automations.tick(now), this.devices.tidy(now), await this.jobs.work()); await this.#daily(now); } catch (e) { console.error('alarm', e.stack); again = Math.min(again, now + 60_000); }
    this.arm(Math.max(again, Date.now() + 1000));
  }
  /** Once a day: has the version changed, is there a newer one? */
  async #daily(now) {
    const told = this.setting('told', {}); if (told.version === VERSION && now - (told.looked ?? 0) < DAY - 60_000) return;
    if (told.version && told.version !== VERSION) this.log(null, 'version', { from: told.version, to: VERSION });
    this.set('told', { ...told, version: VERSION, looked: now });
    const newer = (await fetchNews(this.env, VERSION)).waiting?.at(-1)?.version;
    if (newer && newer !== told.newer && compare(newer, VERSION) > 0) { this.set('told', { ...this.setting('told'), newer }); this.outside.notify({ say: ['newer', newer] }); }
  }

  // ---- back to an earlier moment (Cloudflare keeps thirty days) ----
  async back(at) {
    const now = Date.now(); if (!(at < now && at > now - 30 * DAY)) throw new Bad('up to 30 days back');
    let to; try { to = await this.ctx.storage.getBookmarkForTime(at); } catch (e) { throw new Bad(`this cannot be done here: ${e.message}`, 501); }
    const undo = await this.ctx.storage.onNextSessionRestoreBookmark(to);
    this.ctx.waitUntil(new Promise((r) => setTimeout(r, 200)).then(() => this.ctx.abort('back to an earlier moment')));
    return { ok: true, undo };
  }
}
async function json(request) { const text = await request.text(); try { return JSON.parse(text); } catch { throw new Bad('not JSON'); } }
