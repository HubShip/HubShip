// Place: one Object for one place (a Namespace): a home, a field, a shop. It holds all of it: the devices and their
// connections, the Datasets, what everyone should be like, the Commands, the Workflows, the boards, what happened, and
// one clock. Devices, values and Workflows always talk to each other; here that is only arithmetic. Checks 14, 19 and
// 20 compared this with an Object for each device.
//
// The Object sleeps whenever nothing happens, and then its memory is gone. Now and then it is torn down as it stands,
// and then its connections are gone too. So everything is kept in one of three places:
//   memory       only what wake() can make again from the other two
//   attachment   what a connection holds: free to change, there after a sleep, gone with the connection
//   rows         counted, and there for good: written when something changes, not when a value comes
// The messages between a device and this Object are described in docs/spec.ja.md, chapter 4.
import { marks } from './signed.js';
import { DurableObject } from 'cloudflare:workers';
import { random, same as sameText, utf8 } from '../bytes.js';
import { readPhone } from '../phone.js';
import { inValue, outRow, schemaOf, shape } from '../shape.js';
import { Boards } from './boards.js';
import { Files, LAST, MOST } from './files.js';
import { FRESH, Flows } from './flows.js';
import { brief, nextTime, plain, taken, WORD } from './flowdef.js';
import { Guards } from './guards.js';
import { mint, newId, placeOf } from './keys.js';
import { whole } from '../made.js';
import { mcp } from './agent.js';
import { api, asked, atLeast, levelOf } from './api.js';
import { Rollouts } from './rollouts.js';
import { Controls, controlsOk } from './controls.js';
import { byPerson, HANDS_OFF, meant, Said, same } from './said.js';
import { Usage } from './usage.js';
import { DAY, HOUR, NAME, Values } from './values.js';

const STEPS = [
  (sql) => {
    for (const t of [
      'about (key TEXT PRIMARY KEY, value TEXT)',
      // seen: when it last spoke. NULL while it is connected: then the connection knows. got: its row numbers, up to where they are kept here.
      'device (id TEXT PRIMARY KEY, name TEXT, key TEXT, chip TEXT, tags TEXT, dataset TEXT, routes TEXT, via TEXT, silence INTEGER, created REAL, waiting INTEGER, online INTEGER, seen REAL, got TEXT, state TEXT)',
      'joining (id TEXT PRIMARY KEY, key TEXT, left INTEGER, until REAL, ask INTEGER, tags TEXT, silence INTEGER, created REAL)',
      'said (scope TEXT, key TEXT, value TEXT, ord INTEGER, at REAL, by TEXT, depth INTEGER, PRIMARY KEY (scope, key))',
      'command (id INTEGER PRIMARY KEY, scope TEXT, name TEXT, args TEXT, created REAL, expires REAL, for_ TEXT, by TEXT, depth INTEGER)',
      'did (command INTEGER, device TEXT, at REAL, result TEXT, PRIMARY KEY (command, device))',
      'dataset (id TEXT PRIMARY KEY, name TEXT, created REAL, days INTEGER)',
      'hours (dataset TEXT, name TEXT, h INTEGER, src TEXT, n INTEGER, lo REAL, hi REAL, sum REAL, pts BLOB, PRIMARY KEY (dataset, name, h, src))',
      'flow (id TEXT PRIMARY KEY, name TEXT, def TEXT, enabled INTEGER, hook TEXT, next REAL, created REAL)',
      'hooks (flow TEXT PRIMARY KEY, day INTEGER, n INTEGER)',
      'judge (flow TEXT, subject TEXT, state TEXT, PRIMARY KEY (flow, subject))',
      'run (flow TEXT, id TEXT, subject TEXT, started REAL, cause TEXT, device TEXT, data TEXT, depth INTEGER, pos TEXT, status TEXT, due REAL, tries INTEGER, PRIMARY KEY (flow, id))',
      'trace (flow TEXT, run TEXT, n INTEGER, at REAL, step TEXT, what TEXT, PRIMARY KEY (flow, run, n))',
      'board (id TEXT PRIMARY KEY, name TEXT, def TEXT, created REAL)',
      // kind: 'device' said it itself, a 'person' did it, or the 'place' noticed it. A device may choose any word.
      'event (id INTEGER PRIMARY KEY, at REAL, kind TEXT, device TEXT, type TEXT, data TEXT, by TEXT, key TEXT UNIQUE)',
      'notice (id INTEGER PRIMARY KEY, at REAL, flow TEXT, name TEXT, text TEXT, pushed TEXT)',
      'app (id TEXT PRIMARY KEY, name TEXT, key TEXT, can TEXT, per_day INTEGER, day INTEGER, used INTEGER, created REAL, last REAL)',
    ]) sql.exec(`CREATE TABLE ${t}`);
  },
  (sql) => {
    sql.exec('CREATE TABLE guard (scope TEXT, name TEXT, PRIMARY KEY (scope, name))'); // what only a person may do
    sql.exec('ALTER TABLE run ADD COLUMN answer TEXT'); // what was kept of the answer of the last call
    sql.exec('CREATE TABLE file (id TEXT PRIMARY KEY, name TEXT, size INTEGER, created REAL)');
    sql.exec('CREATE TABLE part (file TEXT, n INTEGER, data BLOB, PRIMARY KEY (file, n))');
    sql.exec('CREATE TABLE rollout (id TEXT PRIMARY KEY, scope TEXT, key TEXT, value TEXT, keep INTEGER, by TEXT, stage INTEGER, told TEXT, since REAL, sure REAL)');
    sql.exec('CREATE TABLE moved (id TEXT PRIMARY KEY, key TEXT, ns TEXT, device TEXT, name TEXT, at REAL)'); // devices that went to another place with the key they have
    sql.exec('ALTER TABLE device ADD COLUMN used TEXT'); // of the day's allowance (usage.js)
    sql.exec('ALTER TABLE app ADD COLUMN ai INTEGER'); // 1: it speaks MCP, and may ask (agent.js)
    sql.exec('CREATE TABLE ask (id INTEGER PRIMARY KEY, at REAL, by TEXT, path TEXT, body TEXT, why TEXT, state TEXT, done REAL, who TEXT, answer TEXT)');
  },
  (sql) => { sql.exec('ALTER TABLE file ADD COLUMN src TEXT'); }, // the device that handed the file in itself (a trial: docs/research/use-case-catalog.ja.md)
  (sql) => {
    sql.exec('ALTER TABLE flow ADD COLUMN before TEXT'); // a Workflow's settings as they were before the last change (a trial: the same page)
    sql.exec('ALTER TABLE dataset ADD COLUMN shown TEXT'); // how its values are shown: a label and a unit for a name (a trial)
  },
  (sql) => { // a trial: more ways in for devices (docs/research/entry-variations.ja.md)
    sql.exec('ALTER TABLE joining ADD COLUMN mode TEXT'); // NULL: each device is given a URL of its own. 'name': a device says only a name, and goes on speaking through the shared URL
    sql.exec('ALTER TABLE joining ADD COLUMN again INTEGER'); // 1: a device that is listed already is given a new URL by itself
    sql.exec('ALTER TABLE device ADD COLUMN entry TEXT'); // the shared URL it speaks through, if it has none of its own. "chip" is then the name it says
  },
  (sql) => { // a trial: what can be operated, in one form (controls.js)
    sql.exec('ALTER TABLE device ADD COLUMN can TEXT'); // what the device itself says it can do, as it said last
    sql.exec('CREATE TABLE control (scope TEXT PRIMARY KEY, defs TEXT)'); // what people wrote, for one device, a group or all
  },
];
const EXPORTED = ['about', 'device', 'guard', 'control', 'said', 'command', 'did', 'dataset', 'hours', 'flow', 'judge', 'run', 'trace', 'board', 'event', 'notice', 'app', 'file', 'part'], HERE = ['id', 'tidy', 'used', 'used told']; // about this very Object
const TIED = { device: ['key', 'used', 'entry'], flow: ['hook'], app: ['key'] }; // keys belong to the old address and stay behind
const MAX_MESSAGE = 16_000, HOLD_MAX = 240, MESSAGES = 100, SPAN = 10; // so many messages in so many seconds, and a device is cut off
const SWAPS = 3, SWAP_SPAN = 1800; // taken over so often in so many seconds: two devices have the same key
const EVENT_DAYS = 90, NOTICES = 200, HOOKS = 500; // so many calls a day for one Workflow
const FOR_APPS = /^(|devices(\/[\w-]+)?|desired|commands(\/\d+)?|progress|datasets(\/[\w-]+\/points)?|boards)$/; // what a program may look at: not the Workflows, not who did what
const BY_APPS = /^(desired(\/unsay)?|commands)$/; // and what it may do: not start a Workflow, nor stop what spreads little by little

export class Place extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql; this.written = 0; this.read = 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking the Object
    this.values = new Values(this); this.said = new Said(this); this.guards = new Guards(this); this.flows = new Flows(this); this.boards = new Boards(this); this.files = new Files(this); this.rollouts = new Rollouts(this); this.usage = new Usage(this); this.controls = new Controls(this);
    ctx.blockConcurrencyWhile(async () => { await shape(ctx, STEPS); this.alarmAt = await ctx.storage.getAlarm(); this.wake(); });
  }
  get id() { return this.about('id'); }
  now() { return Date.now() / 1000; }
  run(q, ...a) { const c = this.sql.exec(q, ...a), rows = c.toArray(); this.written += c.rowsWritten; this.read += c.rowsRead; return rows; }
  about(key, value) { if (value === undefined) return this.settings.get(key) ?? null; this.settings.set(key, String(value)); this.run('INSERT INTO about (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, String(value)); } // counted as one row, not two (check 30)
  get zone() { return this.about('zone') ?? 'UTC'; }
  /** Where the place lies: [north, east] in degrees, or null. Only the sun asks for it. */
  get spot() { const s = this.about('spot'); return s ? s.split(',').map(Number) : null; }

  /** Everything in memory, made again from rows and attachments. */
  wake() {
    this.settings = new Map(this.run('SELECT * FROM about').map((r) => [r.key, r.value]));
    if (this.ctx.id.name && this.about('id') !== this.ctx.id.name) this.about('id', this.ctx.id.name); // an alarm wakes it without its name
    this.calls = new Map();
    this.devices = new Map(this.run('SELECT * FROM device').map((d) => [d.id, { ...d, tags: JSON.parse(d.tags), routes: JSON.parse(d.routes), got: JSON.parse(d.got), state: JSON.parse(d.state), used: JSON.parse(d.used), can: JSON.parse(d.can ?? 'null') }]));
    this.apps = new Map(this.run('SELECT * FROM app').map((a) => [a.id, a]));
    this.links = new Map();
    this.values.load(); this.guards.load(); this.said.load(); this.flows.load(); this.boards.load(); this.files.load(); this.rollouts.load(); this.usage.load(); this.controls.load();
    for (const ws of this.ctx.getWebSockets('device')) {
      const a = ws.deserializeAttachment();
      if (!a || a.old || !this.devices.has(a.id)) continue;
      this.links.set(a.id, { ws, a }); this.devices.get(a.id).used = a.used ?? null;
      for (const [k, p] of Object.entries(a.last)) this.values.remember(...k.split(' '), a.id, p);
    }
    // Online, no time in the row, and no connection: the Object was torn down as it stood, and the time went with the
    // connection. Nobody is silent yet; they have from now on to come back.
    for (const d of this.devices.values()) if (d.online === 1 && d.seen === null && !this.links.has(d.id)) this.set(d, { seen: this.now() });
  }
  /** Changes a device, in memory and in its row. */
  set(d, more) {
    Object.assign(d, more);
    const text = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
    this.run(`UPDATE device SET ${Object.keys(more).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...Object.values(more).map(text), d.id);
  }
  event(d, type, data, { by = null, key = null, at = this.now(), kind = by && byPerson(by) ? 'person' : 'place' } = {}) {
    return this.run('INSERT OR IGNORE INTO event (at, kind, device, type, data, by, key) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id', at, kind, d?.id ?? null, type, data === undefined ? null : JSON.stringify(data), by, key)[0]?.id ?? null;
  }

  // ---- who, where, how long ----
  members(to) { return to === undefined ? [] : [...this.devices.values()].filter((d) => !d.waiting && meant(to, d)); }
  /** The Dataset a value of this device goes to: its own, unless told otherwise. */
  where(d, name) { return d.routes?.[name] ?? d.dataset; }
  every(d) { return this.said.of(d, 'every')?.value ?? 60; }
  /** How long a device may be silent: what was set, or five times its pace, and ten minutes at least. */
  silence(d) { if (typeof d === 'string') d = this.devices.get(d); return d ? d.silence ?? Math.max(600, 5 * this.every(d)) : 600; }
  seen(d) { return this.links.get(d.id)?.a.seen ?? d.seen; }

  // ---- what goes to devices ----
  send(id, message) { const l = this.links.get(id); if (!l) return false; try { l.ws.send(JSON.stringify(message)); return true; } catch { return false; } }
  /** "every" is part of what a device should be like, but it is the library that follows it: so it stands by itself. */
  wanted(d) { const { every = 60, ...desired } = this.said.desired(d); return { every, desired }; }
  desire({ to, set, keep, person }, by, depth = 0, last = false) { // last: the last round of what is given out little by little
    if (!last) this.rollouts.overruled(to, Object.keys(set));
    const all = this.members(to), { left, guarded, changes } = this.said.set({ to, set, keep, person }, by, this.now(), depth);
    if (byPerson(by)) this.event(null, 'desired', { to, set }, { by });
    return { of: all.length, now: all.filter((d) => this.send(d.id, this.wanted(d))).length, left, guarded: [...new Set(guarded)], changes: changes.slice(0, 50) };
  }
  /** One instruction, for now. It always has an end: delivered late is worse than not delivered. Whom it is for is
   *  settled at this moment: who joins later does not get it. */
  command({ to, name, args = null, ttl = 60, person = false }, by, depth = 0) {
    const now = this.now(), left = [], guarded = [];
    const all = this.members(to).filter((d) => { if (this.guards.forbids(d, name, by)) { guarded.push(d.name); return false; } const hand = !byPerson(by) && !person && this.byHand(d, now); if (hand) left.push(d.name); return !hand; });
    const id = (this.run('SELECT max(id) AS n FROM command')[0].n ?? 0) + 1, expires = now + ttl;
    this.run('INSERT INTO command (id, scope, name, args, created, expires, for_, by, depth) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, JSON.stringify(to), name, JSON.stringify(args), now, expires, JSON.stringify(all.map((d) => d.id)), by, depth);
    return { id, of: all.length, now: all.filter((d) => this.send(d.id, { commands: [{ id, name, args, expires }] })).length, left, guarded };
  }
  /** Has a person just acted on this device? Then Workflows wait. */
  byHand(d, now) {
    return this.said.list.some((s) => byPerson(s.by) && now - s.at < HANDS_OFF && meant(s.to, d))
      || this.run('SELECT for_, by FROM command WHERE created > ?', now - HANDS_OFF).some((c) => byPerson(c.by) && JSON.parse(c.for_).includes(d.id));
  }
  /** All that waits for a device: what a visit takes along, and what is said first on a new connection. */
  waiting(d) {
    const commands = this.run('SELECT id, name, args, expires, for_ FROM command WHERE expires > ? AND id NOT IN (SELECT command FROM did WHERE device = ?) ORDER BY id LIMIT 20', this.now(), d.id).filter((c) => JSON.parse(c.for_).includes(d.id)).map(({ for_, args, ...c }) => ({ ...c, args: JSON.parse(args) }));
    const show = this.boards.for(d);
    return { time: Math.floor(this.now()), ...this.wanted(d), ...(commands.length ? { commands } : {}), ...(show ? { show } : {}) };
  }
  /** Tells the people of this place. It is kept here first; whether it reached a phone is written down when it is known. */
  notify(f, text, say, to, later, asks) { // say: one of the hub's own sentences (Home.push). to (a trial): only to the phones of these people; in the place, everyone who may look still sees it. asks (a trial): the run that waits for a yes or a no; the phone can say it in the notice
    const [{ id }] = this.run('INSERT INTO notice (at, flow, name, text) VALUES (?, ?, ?, ?) RETURNING id', this.now(), f.id, f.def.name, text.slice(0, 300));
    this.run('DELETE FROM notice WHERE id <= ?', id - NOTICES);
    this.toScreens({ notice: { at: this.now(), flow: f.id, name: f.def.name, text } });
    this.usage.add({ o: 1 });
    if (later) { // a trial: not to the phones now. It waits for that time of day, and goes with the others that wait for it (#later)
      const due = nextTime({ at: later }, this.zone, this.now()), first = Number(this.about('later') || 0);
      this.run('UPDATE notice SET pushed = ? WHERE id = ?', JSON.stringify({ later: due, ...(to ? { to } : {}) }), id); if (!first || due < first) this.about('later', due);
      return;
    }
    this.ctx.waitUntil((async () => {
      let pushed; try { pushed = await this.env.HOME.getByName('home').push({ ns: this.id, title: f.def.name, text, ...(say ? { say } : {}), ...(to ? { to } : {}), ...(asks ? { asks: `${f.id} ${asks}` } : {}) }); } catch (e) { pushed = `failed: ${e.message}`; }
      this.run('UPDATE notice SET pushed = ? WHERE id = ?', JSON.stringify(pushed ?? null), id);
    })());
  }
  /** A trial: the notices that waited for a time of day go to the phones, as one for each set of people. */
  #later(now) {
    const waiting = this.run("SELECT id, text, pushed FROM notice WHERE pushed LIKE '{\"later\":%' ORDER BY id").map((n) => ({ ...n, ...JSON.parse(n.pushed) })), due = waiting.filter((n) => n.later <= now), rest = waiting.filter((n) => n.later > now);
    this.about('later', rest.length ? Math.min(...rest.map((n) => n.later)) : 0);
    for (const [key, l] of Map.groupBy(due, (n) => JSON.stringify(n.to ?? null))) {
      const to = JSON.parse(key), text = (l.length > 1 ? `(${l.length}) ` : '') + l.map((n) => n.text).join(' / ');
      for (const n of l) this.run('UPDATE notice SET pushed = NULL WHERE id = ?', n.id);
      this.ctx.waitUntil((async () => {
        let pushed; try { pushed = await this.env.HOME.getByName('home').push({ ns: this.id, title: 'HubShip', text: text.slice(0, 300), ...(to ? { to } : {}) }); } catch (e) { pushed = `failed: ${e.message}`; }
        for (const n of l) this.run('UPDATE notice SET pushed = ? WHERE id = ?', JSON.stringify(pushed ?? null), n.id);
      })());
    }
  }
  /** Someone no longer reaches this place: their open pages hear nothing more. */
  leave(person) { for (const ws of this.ctx.getWebSockets(`of ${person}`)) { ws.send('{"bye":true}'); ws.close(4003, 'no longer yours'); } } // said first: what lies between may hold a closing back
  /** What an app's key listens with ends, with the key. */
  leaveApp(id) { for (const ws of this.ctx.getWebSockets(`app ${id}`)) ws.close(4001, 'the key has changed'); }
  flushAll() { for (const { a, ws } of this.links.values()) if (a.held) { this.flush(a); ws.serializeAttachment(a); } }
  /** To the pages that are open; and (a trial) to the programs that listen: those hear of devices and values, and of nothing that is between people. */
  toScreens(message) {
    if (message.device) for (const ws of this.ctx.getWebSockets('app')) try { ws.send(JSON.stringify(message)); } catch { /* closing */ } for (const ws of this.ctx.getWebSockets('screen')) try { ws.send(JSON.stringify(message)); } catch { /* closing */ }
  }

  // ---- the devices' side ----
  #is(d, hash) { return Boolean(d?.key) && !d.waiting && sameText(d.key, hash); }
  /** The road that stays open. The entrance has checked that the key was made here; this checks that it is the current one. */
  async fetch(request) {
    const [client, server] = Object.values(new WebSocketPair());
    if (request.headers.get('X-Screen')) { this.ctx.acceptWebSocket(server, ['screen', `of ${request.headers.get('X-Screen')}`]); return new Response(null, { status: 101, webSocket: client }); }
    if (request.headers.get('X-App')) { // a trial: a program of the owner's own hears at once what changes, instead of asking again and again
      const id = request.headers.get('X-App'), a = this.apps.get(id);
      if (!a?.key || a.ai === 1 || !sameText(a.key, request.headers.get('X-Hash')) || this.ctx.getWebSockets('app').length >= 20) return new Response('not found\n', { status: 404 });
      this.usage.add({ w: 1, o: 1 }); this.ctx.acceptWebSocket(server, ['app', `app ${id}`]); return new Response(null, { status: 101, webSocket: client });
    }
    const entry = request.headers.get('X-Entry'), d = entry ? this.#named(entry, request.headers.get('X-Hash'), decodeURIComponent(request.headers.get('X-Name') ?? '')) : this.devices.get(request.headers.get('X-Id')), gone = d || entry ? null : this.movedTo(request.headers.get('X-Id'), request.headers.get('X-Hash'));
    if (gone) return new Response(null, { status: 404, headers: { 'X-Moved': JSON.stringify(gone) } }); // the entrance goes on there
    if (entry ? !d || d.waiting : !this.#is(d, request.headers.get('X-Hash'))) { if (entry) await this.after(); return new Response('not found\n', { status: 404 }); }
    if (this.#over(d)) { await this.after(); return new Response('not found\n', { status: 404 }); } // a trial: its day is used up, and connecting again would write a row each time
    const old = this.links.get(d.id); // one connection for a device: the newest. What the old one still held is written now
    if (old) { this.flush(old.a); old.a.old = true; old.ws.serializeAttachment(old.a); old.ws.close(4000, 'connected again'); }
    const now = this.now(), a = { id: d.id, seen: now, buf: {}, last: {}, held: 0, got: d.got, n: 0, since: now, ...(old ? { swaps: this.#swapped(d, old.a.swaps) } : {}) };
    this.ctx.acceptWebSocket(server, ['device']);
    this.links.set(d.id, { ws: server, a });
    this.#heard(d, a, now);
    this.set(d, { seen: null, used: this.usage.of(d, { w: 1, o: 1 }, true) }); a.used = d.used; // from here on, the connection knows
    server.serializeAttachment(a);
    server.send(JSON.stringify(this.waiting(d)));
    await this.after();
    return new Response(null, { status: 101, webSocket: client });
  }
  /** A connection was taken over by a new one with the same key. Now and then that is a device that came back before
   *  its old line was known to be dead. Again and again in a short while, it is two devices with one key, each cutting
   *  the other off: the people are told, once an hour. The count goes from each connection to the one that takes its
   *  place (had: what the old one held), so it outlives a sleep and costs no row. */
  #swapped(d, had) {
    const now = this.now(), s = had && now - had.since <= SWAP_SPAN ? { since: had.since, n: had.n + 1 } : { since: now, n: 1 };
    if (s.n >= SWAPS) this.event(d, 'same key twice', { times: s.n, within: Math.round(now - s.since) }, { key: `${d.id} twice ${Math.floor(now / HOUR)}` });
    return s;
  }
  /** A page that is open asks for values over its connection. Nothing else can be asked this way, and nothing changed. */
  async #screenAsks(ws, text) {
    const tags = this.ctx.getTags(ws), person = tags.find((x) => x.startsWith('of '))?.slice(3);
    if (!tags.includes('screen') || !person || typeof text !== 'string' || text.length > 8000) return;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!plain(m) || !Number.isInteger(m.id)) return;
    try { ws.send(JSON.stringify(await asked(this, { id: person, kind: 'person' }, m))); } catch (e) { try { ws.send(JSON.stringify({ id: m.id, error: e.message })); } catch { /* closing */ } }
  }
  async webSocketMessage(ws, text) {
    const { id, old } = ws.deserializeAttachment() ?? {}, l = this.links.get(id), d = this.devices.get(id);
    if (id === undefined) { await this.#screenAsks(ws, text); return; } // a screen listens, and may ask to see values
    if (old) return; // what was still on its way when a connection was closed costs nothing
    if (l?.ws !== ws || !d) { ws.close(4000, 'old'); return; }
    if (typeof text !== 'string' || text.length > MAX_MESSAGE) { ws.close(1009, 'too large'); return; }
    // One that has gone wild must not take the others with it.
    const now = this.now(), a = l.a;
    if (now - a.since > SPAN) { a.since = now; a.n = 0; }
    let message; try { message = JSON.parse(text); } catch { message = null; }
    a.n += plain(message?.want) ? 0.1 : 1; // a file is many questions, one right after the other
    if (a.n > MESSAGES) { this.event(d, 'cut off', undefined, { key: `${d.id} cut off ${Math.floor(now / HOUR)}` }); this.cut(d, 4008, 'too many'); return; } // told once an hour: it may come back and go on
    if (message === null) { ws.send('{"error":"not JSON"}'); return; }
    if (this.#over(d, a.used)) { this.cut(d, 4008, 'day used up'); await this.after(); return; } // a trial
    const answer = this.#take(d, message, a, now);
    a.used = this.usage.of(d, { m: 1 });
    if (this.links.get(id)?.ws === ws) ws.serializeAttachment(a);
    ws.send(JSON.stringify(answer));
    if (plain(message.want)) for (const part of this.files.parts(message.want)) ws.send(JSON.stringify({ part }));
    await this.after();
  }
  /** A file, from a byte on: for a device that visits, or (id null) for people, whom Home has checked. Null: not found. */
  file(id, hash, name, from) {
    const moved = id === null || this.devices.has(id) ? null : this.movedTo(id, hash); if (moved) return { moved };
    const f = this.files.all.get(name);
    if (!f || !(from < f.size) || (id !== null && (!this.#is(this.devices.get(id), hash) || !this.#calm(id)))) return null;
    return { name: f.name, size: f.size, body: this.files.stream(name, from) };
  }
  /** A device hands in a small file: a picture it took. It is kept like the files people put here. The device's State
   *  names the newest one under the name the device gave ({ door: "x…" }), and an Event says that it came, so a
   *  Workflow can tell. Of each name of each device the last few stay; one that is in use is not taken away. */
  async put(id, hash, name, bytes) {
    const d = this.devices.get(id), moved = d ? null : this.movedTo(id, hash);
    if (moved) return { moved };
    if (!this.#is(d, hash)) return null;
    if (!this.#calm(id)) return { error: 'too many', retry: 60 };
    const mine = [...this.files.all.values()].filter((f) => f.src === d.id && f.name === name);
    for (const f of mine.slice(0, Math.max(0, mine.length - (LAST - 1)))) if (!this.files.uses(f.id).length) this.files.remove(f.id);
    if (this.files.all.size >= MOST) return { error: 'no room for more files' };
    const f = await this.files.add(name, bytes, d.id), answer = this.visit(d, { state: { [name]: f.id }, events: [{ type: 'file', data: { name, file: f.id, size: f.size } }] });
    await this.after();
    return { ...answer, file: f.id };
  }
  /** The road of a visit now and then. */
  async post(id, hash, message) {
    const d = this.devices.get(id), moved = d ? null : this.movedTo(id, hash);
    if (moved) return { moved };
    if (!this.#is(d, hash)) return null;
    if (!this.#calm(id)) return { error: 'too many', retry: 60 };
    const answer = this.#over(d) ?? this.visit(d, message);
    await this.after();
    return answer;
  }
  /** A trial: a device without a URL of its own. It speaks through one that many share, and says only a name:
   *  /<shared URL>/<name>. A name that is new is listed by that alone, as long as the shared URL has room. Whoever holds
   *  the shared URL can speak as any of its names: that is what the people chose with it. */
  #named(id, hash, name) {
    const j = this.run('SELECT * FROM joining WHERE id = ?', id)[0];
    if (!j || j.mode !== 'name' || !sameText(j.key, hash) || (j.until !== null && j.until < this.now()) || !name.trim() || name.length > 60) return null;
    const all = [...this.devices.values()], d = all.find((x) => x.entry === id && x.chip === name);
    if (d) return d;
    const old = all.find((x) => x.chip === name && !x.key && !x.via && !x.entry); // it came with the place from another address
    if (old) { this.set(old, { entry: id }); this.event(old, 'joined again'); return old; }
    if (j.left < 1 || this.devices.size >= 500) return null;
    this.run('UPDATE joining SET left = left - 1 WHERE id = ?', id);
    const made = this.#insert({ name, chip: name, tags: JSON.parse(j.tags), silence: j.silence, waiting: j.ask, entry: id });
    this.event(made, 'joined');
    return made;
  }
  async postNamed(entry, hash, name, message) {
    const d = this.#named(entry, hash, name);
    if (!d) return null;
    const answer = d.waiting ? { wait: 60 } : this.#calm(d.id) ? this.#over(d) ?? this.visit(d, message) : { error: 'too many', retry: 60 };
    await this.after();
    return answer;
  }
  /** One that is connected too goes on with the numbers its connection holds. Also what a person tries out on the screen. */
  visit(d, message) {
    const l = this.links.get(d.id), out = this.#take(d, l && plain(message) ? { ...message, full: true } : message, l?.a ?? null, this.now());
    if (l) { this.flush(l.a); l.ws.serializeAttachment(l.a); }
    return { ...out, ...this.waiting(d) };
  }
  /** A trial (docs/research/methods-by-function.ja.md, chapter 18): not more than so many messages a day from one
   *  device, if the people set such a number for this place. Whoever holds a URL that leaked could otherwise write
   *  away the rows of the day, for every place of the account. Turned away without a row; the people are told once. */
  #over(d, used = d.used) {
    const most = Number(this.about('cap') ?? 0), day = this.usage.today;
    if (!most || used?.day !== day || (used.w ?? 0) + (used.m ?? 0) < most) return null;
    this.event(d, 'day used up', { most }, { key: `${d.id} day ${day}` });
    return { error: 'too many', retry: Math.ceil((day + 1) * DAY - this.now()) };
  }
  /** Not more than so many in so many seconds, whoever it is. Kept in memory: whoever calls that often keeps it awake. */
  #calm(id) { const now = this.now(), c = this.calls.get(id) ?? { since: now, n: 0 }; if (now - c.since > SPAN) { c.since = now; c.n = 0; } c.n++; this.calls.set(id, c); return c.n <= MESSAGES; }
  /** A Workflow's own address: something outside says "it happened". Whoever knows it can say only that. Where the
   *  sender signs what it sends, that is checked too, by Home: only Home can open the Secret. */
  async hook(id, hash, text, headers) {
    this.usage.add({ w: 1, o: 1 });
    const f = this.flows.all.get(id), w = f?.def.when, now = this.now();
    if (!f?.hook || !sameText(f.hook, hash)) return false;
    if (!f.enabled || w.hook === undefined || !this.#calm(id)) return true;
    const day = Math.floor(now / DAY), [c] = this.run('INSERT INTO hooks (flow, day, n) VALUES (?, ?, 1) ON CONFLICT (flow) DO UPDATE SET n = CASE day WHEN excluded.day THEN n + 1 ELSE 1 END, day = excluded.day RETURNING n', id, day);
    if (c.n > HOOKS) { if (c.n === HOOKS + 1) this.event(null, 'too many calls', { name: f.def.name }); return true; }
    const mark = w.signed && marks(w.signed, headers, text, now);
    if (w.signed) {
      const ok = mark && await this.env.HOME.getByName('home').signed({ secret: w.signed.secret, text: mark.text, said: mark.said, prefix: mark.prefix, as: mark.as, whsec: mark.whsec });
      if (!ok) { this.event(null, 'not signed', { name: f.def.name }, { key: `${id} not signed ${day}` }); return true; } // told once a day; outside, it looks as if all were well
      if (this.flows.all.get(id) !== f) return true; // changed meanwhile
    }
    let body = null; try { body = JSON.parse(text); } catch { /* it is told that it happened, whatever came */ }
    if (w.signed?.by === 'slack' && body?.type === 'url_verification') return { challenge: String(body.challenge).slice(0, 200) }; // it asks once whether this address is the one
    const own = mark?.id ? mark.id(body) : body?.id;
    // Each is told once: by the id it brings, or, signed, by its signature. The same one played again starts nothing.
    if (w.hook === true) this.flows.hook(f, { id: ['string', 'number'].includes(typeof own) ? String(own).slice(0, 80) : mark ? `signed ${mark.said[0].slice(0, 100)}` : random(9), data: w.take ? taken(body, w.take) : plain(body) ? brief(body) : null, at: now });
    else for (const e of readPhone(w.hook, body, now)) if ((w.place ?? e.place) === e.place && (w.event ?? e.type) === e.type) this.flows.hook(f, { id: e.id, data: { event: e.type, place: e.place }, at: e.at });
    await this.after();
    return true;
  }
  /** A device without a key of its own, with a key to join. What it says about itself is only what it says, so an
   *  entry that is here already is never given away: the people are told, and give it a new key if it is right. */
  async join(id, hash, { chip, name }) {
    const j = this.run('SELECT * FROM joining WHERE id = ?', id)[0], now = this.now();
    if (!j || j.mode === 'name' || !sameText(j.key, hash) || (j.until !== null && j.until < now) || typeof chip !== 'string' || !chip || chip.length > 40) return null;
    const known = [...this.devices.values()].find((d) => d.chip === chip && !d.entry);
    if (known?.key && !known.via && j.again) { // a trial: the people chose that such a one comes back by itself. Its old URL ends; it stays the same entry, and takes no room
      if (!this.#calm(`back ${known.id}`)) return { error: 'too many', retry: 60 };
      const key = await this.mint(known.id);
      this.cut(known, 4001, 'key changed'); this.set(known, { key: key.hash, got: null }); this.event(known, 'came back', undefined, { key: `${known.id} back ${Math.floor(now / DAY)}` });
      await this.after();
      return { key: key.key, ...(known.waiting ? { wait: 60 } : {}) };
    }
    if (known && (known.key || known.via)) { this.event(known, 'asks to come back', undefined, { key: `${known.id} asks ${Math.floor(now / DAY)}` }); return { wait: 600 }; }
    if (j.left < 1) return null;
    this.run('UPDATE joining SET left = left - 1 WHERE id = ?', id);
    if (known) { // nobody has a key for it: this place was brought here from another address, and now its devices come after it
      const key = await this.mint(known.id);
      this.set(known, { key: key.hash, waiting: j.ask }); this.event(known, 'joined again');
      return { key: key.key, ...(j.ask ? { wait: 60 } : {}) };
    }
    const made = await this.add({ name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : `${chip.slice(-6)}`, chip, tags: JSON.parse(j.tags), silence: j.silence, waiting: j.ask });
    this.event(this.devices.get(made.id), 'joined');
    await this.after();
    return { key: made.key, ...(j.ask ? { wait: 60 } : {}) };
  }

  #heard(d, a, now) {
    if (a) a.seen = now;
    if (d.online === 1) return;
    const back = d.online === 0; // null: it has never spoken yet
    this.set(d, { online: 1, seen: now });
    this.event(d, back ? 'back' : 'first heard', undefined, { at: now });
    this.toScreens({ device: d.id, online: true });
    if (back) this.flows.silent(d, false);
  }

  /** One message, by either road, or handed over by a relay. a: what the connection holds (null: there is none).
   *  Everything in it is done at once, and what it changes is written together. */
  #take(d, m, a, now) {
    if (!plain(m)) return { error: 'not a message' };
    const before = a ? a.seen : d.seen;
    this.#heard(d, a, now);
    // Which Commands this message answers: what it tells was caused by them, as deep in the chain as they were.
    this.answering = (Array.isArray(m.done) ? m.done : []).map((c) => (plain(c) ? c.id : c)).filter(Number.isInteger).slice(0, 20);
    if (plain(m.state)) {
      const was = d.state ?? {}, is = Object.fromEntries(Object.entries({ ...was, ...m.state }).filter(([, v]) => v !== null));
      if (!same(was, is) && JSON.stringify(is).length <= 4000) { this.set(d, { state: is }); this.event(d, 'state', m.state, { at: now }); this.toScreens({ device: d.id, state: is }); this.flows.state(d, was, now); }
    }
    if (Array.isArray(m.can)) { const can = controlsOk(m.can); if (can && !same(d.can, can)) { this.set(d, { can }); this.toScreens({ device: d.id, can }); } } // a trial (controls.js): what it can do now
    for (const c of (Array.isArray(m.done) ? m.done : []).slice(0, 20)) {
      const id = plain(c) ? c.id : c;
      if (Number.isInteger(id) && this.run('SELECT 1 FROM command WHERE id = ?', id).length) this.run('INSERT OR IGNORE INTO did (command, device, at, result) VALUES (?, ?, ?, ?)', id, d.id, now, plain(c) && c.result !== undefined ? JSON.stringify(c.result).slice(0, 1000) : null);
    }
    for (const e of (Array.isArray(m.events) ? m.events : []).slice(0, 20)) {
      if (!plain(e) || !WORD.test(e.type ?? '')) continue;
      const at = now - (e.ago > 0 ? Number(e.ago) : 0), key = e.id === undefined ? null : `${d.id} ${m.boot ?? 0} ${String(e.id).slice(0, 40)}`;
      const n = this.event(d, e.type, e.data, { at, key, kind: 'device' });
      if (n === null) continue; // the same one twice is told once
      const data = plain(e.data) ? e.data : { value: e.data };
      this.flows.event(d, e.type, data, n, at); this.rollouts.event(d, e.type, data);
    }
    const numbers = this.#rows(d, m, a, now, before);
    if (plain(m.from)) for (const [name, inner] of Object.entries(m.from).slice(0, 50)) this.#behind(d, name, inner, now, numbers);
    this.answering = [];
    if (!a) this.set(d, { seen: now, got: d.got, used: this.usage.of(d, d.via ? {} : { w: 1, o: 1 }, true) }); // one row for each visit
    return { ...(m.msg === undefined ? {} : { msg: m.msg }), ...numbers };
  }
  /** Values. rows: { ago: [seconds…], temp: [values…], … }, n: the running number of the first one, have: the oldest
   *  number the device still holds, boot: changes when its numbers start again, full: it can hold no more, spoke: how
   *  long ago, by its own clock, we last answered (to stretch a clock that runs slow in deep sleep).
   *  now: { temp: 21.5 } is one row, just measured, without a number. */
  #rows(d, m, a, now, before) {
    const rows = plain(m.rows) ? m.rows : plain(m.now) ? Object.fromEntries(Object.entries(m.now).map(([k, v]) => [k, [v]])) : null;
    if (!rows) return {};
    const { ago = [0], ...names } = rows, boot = m.boot ?? 0, counted = Number.isInteger(m.n);
    if (!Array.isArray(ago) || ago.length > 1000 || ago.some((x) => !Number.isFinite(x))) return { error: 'ago is a list of seconds' };
    let got = a ? a.got : d.got;
    if (!got || got.boot !== boot) got = { boot, n: 0 };
    // A hole, and the device still has what is missing: take nothing, and say from where to go on. This happens when
    // the Object was torn down as it stood, and forgot what it had only heard.
    if (counted && m.n > got.n + 1 && m.have <= got.n + 1) return { ack: got.n, kept: d.got?.boot === boot ? d.got.n : 0 };
    const skip = counted ? Math.max(0, got.n + 1 - m.n) : 0, ratio = before && m.spoke > 60 ? (now - before) / m.spoke : 1, stretch = ratio > 0.8 && ratio < 1.25 ? ratio : 1; // further off than that, it is not the clock
    let write = m.full === true, old = 0;
    const dropped = {}, drop = (name, why) => { if (Object.keys(dropped).length < 20) dropped[String(name).slice(0, 40)] = why; };
    for (const [name] of Object.entries(names).slice(16)) drop(name, 'more than 16 names');
    for (const [name, list] of Object.entries(names).slice(0, 16)) {
      if (!NAME.test(name)) { drop(name, 'not a name'); continue; }
      if (!Array.isArray(list)) { drop(name, 'not a list'); continue; }
      const set = this.where(d, name), fresh = [];
      for (let i = skip; i < ago.length; i++) { if (typeof list[i] === 'number' && Number.isFinite(list[i])) fresh.push([now - Math.max(0, ago[i]) * stretch, list[i]]); else if (list[i] !== null && list[i] !== undefined) drop(name, 'not a number'); } // null: nothing was measured that time
      if (!fresh.length) continue;
      const newest = fresh.reduce((x, y) => (y[0] >= x[0] ? y : x)), k = `${set} ${name}`;
      if (a && fresh.every(([t]) => now - t < HOUR)) {
        const b = (a.buf[k] ??= []);
        if (b.length && Math.floor(b[0][0] / HOUR) !== Math.floor(fresh[0][0] / HOUR)) write = true; // an hour is over
        b.push(...fresh); a.held += fresh.length;
      } else { this.values.keep(set, name, d.id, fresh); write = true; }
      if (now - newest[0] < FRESH) {
        if (a) a.last[k] = newest;
        this.values.remember(set, name, d.id, newest);
        this.toScreens({ device: d.id, dataset: set, name, t: Math.floor(newest[0]), v: newest[1] });
        this.flows.value(set, name, d, newest[0]); this.boards.value(set, name, now);
      } else if (this.flows.watches(set, name)) old = Math.max(old, now - newest[0]);
    }
    // What was not taken, and what came too late to start a Workflow, would otherwise leave no trace at all: told once an hour.
    const said = Object.keys(dropped).length > 0;
    if (said) this.event(d, 'values dropped', dropped, { key: `${d.id} dropped ${Math.floor(now / HOUR)}` });
    if (old) this.event(d, 'too old to start', { age: Math.round(old) }, { key: `${d.id} old ${Math.floor(now / HOUR)}` });
    // Values and their number are written together, or a repeat would come in twice.
    if (counted) got = { boot, n: Math.max(got.n, m.n + ago.length - 1) };
    if (a) { a.got = got; if (write || a.held >= HOLD_MAX) this.flush(a); } else d.got = got;
    return { ...(counted ? { ack: got.n, kept: d.got?.boot === boot ? d.got.n : 0 } : {}), ...(said ? { dropped } : {}) };
  }
  /** A relay hands over what those behind it said. It may speak only for devices that were put behind it. One it
   *  names for the first time is listed, and waits until a person says yes. */
  #behind(relay, name, inner, now, numbers) {
    const c = [...this.devices.values()].find((x) => x.via === relay.id && (x.name === name || x.chip === name));
    if (!c) { if (name.trim() && name.length <= 60 && [...this.devices.values()].filter((x) => x.via === relay.id && x.waiting).length < 20) { this.#insert({ name, chip: name, tags: [], via: relay.id, waiting: 1 }); this.event(relay, 'found behind it', { name }); } return; }
    if (c.waiting) return;
    const { from, ...only } = plain(inner) ? inner : {};
    const out = this.#take(c, only, null, now), { every, desired, commands } = this.waiting(c);
    (numbers.from ??= {})[name] = { ...out, every, desired, ...(commands ? { commands } : {}) };
  }
  /** What waits in a connection goes into rows, together with its numbers. */
  flush(a) {
    for (const [k, l] of Object.entries(a.buf)) if (l.length) this.values.keep(...k.split(' '), a.id, l);
    a.buf = {}; a.held = 0;
    const d = this.devices.get(a.id);
    if (d && !same(a.got, d.got)) { this.set(d, { got: a.got, used: this.usage.of(d, {}, true) }); a.used = d.used; }
  }
  #gone(ws) {
    const id = ws.deserializeAttachment()?.id, l = this.links.get(id), d = this.devices.get(id);
    if (l?.ws !== ws) return; // a screen, or one that has been replaced
    this.flush(l.a); this.links.delete(id);
    if (d) this.set(d, { seen: l.a.seen, used: this.usage.of(d, {}, true) });
  }
  async webSocketClose(ws, code) { this.#gone(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed already */ } await this.after(); }
  async webSocketError(ws) { this.#gone(ws); await this.after(); }

  // ---- devices come and go ----
  #insert({ name, key = null, chip = null, tags, dataset, via = null, silence = null, waiting = 0, entry = null, id = newId('d') }) {
    if (this.devices.size >= 500) throw new Error('too many devices');
    // Every new device gets a Dataset of its own; whoever wants several in one says so.
    if (!dataset) { dataset = newId('s'); this.addSet(dataset, name); }
    const d = { id, name, key, chip, tags, dataset, routes: {}, via, silence, created: this.now(), waiting, online: null, seen: null, got: null, state: null, used: null, entry, can: null };
    this.run('INSERT INTO device (id, name, key, chip, tags, dataset, routes, via, silence, created, waiting, got, state, entry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, name, key, chip, JSON.stringify(tags), dataset, '{}', via, silence, d.created, waiting, 'null', 'null', entry);
    this.devices.set(id, d); this.boards.changed();
    return d;
  }
  dropSet(id) { this.values.sets.delete(id); this.run('DELETE FROM hours WHERE dataset = ?', id); this.run('DELETE FROM dataset WHERE id = ?', id); }
  addSet(id, name) { const s = { id, name, created: this.now(), days: 90 }; this.values.sets.set(id, s); this.run('INSERT INTO dataset (id, name, created, days) VALUES (?, ?, ?, ?)', id, name, s.created, s.days); }
  /** One behind a relay has no key. "chip" is then what the relay calls it, whatever people call it later. */
  async add(a) { const id = newId('d'), key = a.via ? null : await this.mint(id); this.#insert({ ...(a.via ? { chip: a.name } : {}), ...a, id, key: key?.hash ?? null }); return { id, ...(key ? { key: key.key } : {}) }; }
  async mint(id) { return mint(await whole(this.env), this.id, id); } // whole: a trial (made.js)
  cut(d, code, why) { const l = this.links.get(d.id); if (l) { this.flush(l.a); this.set(d, { seen: l.a.seen, used: this.usage.of(d, {}, true) }); l.a.old = true; l.ws.serializeAttachment(l.a); this.links.delete(d.id); l.ws.close(code, why); } }
  removeDevice(d, code = 4002, why = 'removed') {
    this.cut(d, code, why); this.flows.forgetDevice(d.id); this.said.forget(d.id); this.guards.forget(d.id); this.controls.forget(d.id); this.devices.delete(d.id);
    this.run('DELETE FROM device WHERE id = ?', d.id); // its Dataset stays: the record is not the device's. An empty one goes
    if (![...this.devices.values()].some((x) => x.dataset === d.dataset) && !this.run('SELECT 1 FROM hours WHERE dataset = ? LIMIT 1', d.dataset).length) this.dropSet(d.dataset);
    this.boards.changed();
  }

  // ---- to another place, with the key it has ----
  /** Where a device that was here is now. The board out there keeps its address, and need not be fetched. */
  movedTo(id, hash) { const m = !this.gone && this.run('SELECT * FROM moved WHERE id = ?', id ?? '')[0]; return m && sameText(m.key, hash) ? { ns: m.ns, id: m.device } : null; }
  /** Null if it cannot go: a relay and those behind it belong together. */
  packed(id) {
    const d = this.devices.get(id); if (!d) return null;
    if (d.via || d.waiting || !d.key || d.entry || [...this.devices.values()].some((x) => x.via === id)) return { stays: true };
    const l = this.links.get(id); if (l) { this.flush(l.a); l.ws.serializeAttachment(l.a); } // its values stay here, all of them
    const { name, key, chip, tags, silence, state, got } = d;
    // What was said to it alone goes along; what was said to a group counts for who is in that group, here. But what
    // only a person may do must not become open to programs by a move, whomever it was said about.
    return { name, key, chip, tags, silence, state, got, said: this.said.list.filter((s) => s.to === id && s.value !== null && !this.files.all.has(s.value)).map(({ key: k, value }) => [k, value]), guards: [...new Set(this.guards.list.filter((g) => this.guards.has(d, g.name)).map((g) => g.name))] };
  }
  async arrive({ name, key, chip, tags, silence, state, got, said, guards }, by, from, id) {
    const d = this.#insert({ name, key, chip, tags, silence, ...(id ? { id } : {}) });
    this.set(d, { state, got });
    for (const g of guards) this.guards.set(d.id, g, true, by);
    if (said.length) this.said.set({ to: d.id, set: Object.fromEntries(said) }, by, this.now(), 0);
    this.event(d, 'moved here', { from }, { by }); await this.after();
    return d.id;
  }
  async leftFor(id, ns, device, to, by) {
    const d = this.devices.get(id);
    this.run('INSERT OR REPLACE INTO moved (id, key, ns, device, name, at) VALUES (?, ?, ?, ?, ?, ?)', id, d.key, ns, device, d.name, this.now());
    this.event(d, 'moved away', { name: d.name, to }, { by }); this.removeDevice(d, 4003, 'moved'); await this.after();
  }

  // ---- the people's side: called by Home, after it has checked who asks and what they may do ----
  async api(who, method, path, body, query) { if (who.kind !== 'app') this.usage.add({ w: 1, o: 2 }); const out = await api(this, who, method, path, body, query); await this.after(); return out; }

  // ---- the clock: one alarm for the whole place ----
  /** What has to happen next is not remembered but worked out, every time, from what is kept. */
  async after() {
    this.rollouts.look(); this.flows.send();
    const t = [...this.flows.due(), ...this.boards.due(), ...this.rollouts.due(), Number(this.about('tidy') ?? 0) || this.now() + DAY, ...(Number(this.about('later') || 0) ? [Number(this.about('later'))] : [])];
    for (const d of this.devices.values()) if (d.online === 1) t.push((this.seen(d) ?? this.now()) + this.silence(d));
    this.next = Math.max(Math.min(...t), this.hold ?? 0); // hold: something in the clock failed a moment ago, and is not tried again at once
    const ms = Date.now() + Math.max(0, Math.ceil((this.next - this.now()) * 1000));
    if (this.alarmAt === null || ms < this.alarmAt - 5) { this.alarmAt = ms; await this.ctx.storage.setAlarm(ms); this.written++; } // setting the clock is billed as a row; the same moment, worked out again, may come out a millisecond earlier, and is not set again
    this.usage.settle();
    const much = this.usage.tight();
    if (much) this.ctx.waitUntil(this.env.HOME.getByName('home').push({ ns: this.id, title: 'HubShip', text: `used ${much}%`, say: ['used', much] }).catch(() => {})); // it is on the screen as well
    const full = this.usage.full();
    if (full) this.ctx.waitUntil(this.env.HOME.getByName('home').push({ ns: this.id, title: 'HubShip', text: `${full}% full`, say: ['full', full] }).catch(() => {}));
  }
  /** One part of what the clock does. Cloudflare rings a clock that failed a few times more, and then never again: so a
   *  part that fails is caught here. The other parts still happen, the people are told (once an hour for each part), and
   *  the clock is set again, a minute later at the earliest. */
  safely(what, f) {
    try { return f(); } catch (e) {
      console.error('clock', what, e.message); this.hold = this.now() + 60;
      try { this.event(null, 'clock failed', { what, error: String(e.message).slice(0, 200) }, { key: `clock ${what} ${Math.floor(this.now() / HOUR)}` }); } catch { /* the record failed too */ }
    }
  }
  async alarm() {
    this.alarmAt = null; this.usage.add({ o: 1 });
    const now = this.now();
    for (const d of this.devices.values()) this.safely('silence', () => {
      if (!(d.online === 1 && (this.seen(d) ?? now) + this.silence(d) <= now)) return;
      this.set(d, { online: 0 }); this.event(d, 'silent', { for: Math.round(now - this.seen(d)) }, { at: now });
      this.toScreens({ device: d.id, online: false }); this.flows.silent(d, true);
    });
    this.flows.tick(); this.safely('boards', () => this.boards.tick(now));
    if (Number(this.about('later') || 0) && now >= Number(this.about('later'))) this.safely('later', () => this.#later(now));
    if (now >= Number(this.about('tidy') ?? 0)) this.safely('tidy', () => this.#tidy(now));
    try { await this.after(); } catch (e) { // whatever it was: there must be a next time
      console.error('clock', 'after', e.message); this.alarmAt = Date.now() + 60_000; await this.ctx.storage.setAlarm(this.alarmAt);
      try { this.event(null, 'clock failed', { what: 'after', error: String(e.message).slice(0, 200) }, { key: `clock after ${Math.floor(now / HOUR)}` }); } catch { /* the record failed too */ }
    }
  }
  /** Once a day, what is old goes. */
  #tidy(now) {
    this.values.tidy(now);
    this.run('DELETE FROM event WHERE at < ? AND id < (SELECT max(id) FROM event)', now - EVENT_DAYS * DAY);
    // The newest Command stays, so that a number is never given twice.
    this.run('DELETE FROM did WHERE command IN (SELECT id FROM command WHERE expires < ?)', now - 30 * DAY);
    this.run('DELETE FROM command WHERE expires < ? AND id < (SELECT max(id) FROM command)', now - 30 * DAY);
    this.run('DELETE FROM joining WHERE until < ?', now);
    this.about('tidy', now + DAY);
  }

  // ---- everything out, and back in ----
  /** Every row, one JSON value a line, a page at a time: a place may hold more than fits in memory. */
  exportStream() {
    for (const { a, ws } of this.links.values()) { this.flush(a); ws.serializeAttachment(a); }
    const pages = this.#pages();
    return new ReadableStream({ type: 'bytes', pull(c) { const { done, value } = pages.next(); if (done) { c.close(); c.byobRequest?.respond(0); } else c.enqueue(utf8(value.map((l) => JSON.stringify(l) + '\n').join(''))); } });
  }
  *#pages() {
    const object = `place:${this.id}`; let rows = 0;
    yield [{ object, schema: schemaOf(this.sql) }];
    for (const table of EXPORTED) for (let r = -1e15, page; ; r = page.at(-1).r_) {
      page = this.run(`SELECT rowid AS r_, * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ?`, r, table === 'part' ? 20 : 200); // a part is 32 KB
      if (!page.length) break;
      const out = page.filter((x) => table !== 'about' || !HERE.includes(x.key)).map(({ r_, ...row }) => ({ object, table, row: outRow({ ...row, ...Object.fromEntries((TIED[table] ?? []).map((k) => [k, null])), ...(table === 'device' && row.online !== null ? { online: 0 } : {}) }) }));
      rows += out.length; if (out.length) yield out;
    }
    yield [{ object, end: true, rows }];
  }
  isEmpty() { return !this.devices.size && !this.flows.all.size && !this.values.sets.size && !this.boards.all.size && !this.files.all.size; }
  async importBegin(schema) {
    await shape(this.ctx, STEPS); this.wake(); // it may have been emptied a moment ago
    if (!(schema <= STEPS.length)) throw new Error('written by a newer version');
    if (!this.isEmpty()) throw new Error('this place has something already');
  }
  importPage(rows) {
    this.ctx.storage.transactionSync(() => {
      for (const { table, row } of rows) {
        const keys = Object.keys(row);
        if (!EXPORTED.includes(table) || keys.some((k) => !/^[a-z_]+$/.test(k))) throw new Error('holds something this version does not know');
        this.sql.exec(`INSERT OR REPLACE INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...keys.map((k) => inValue(row[k])));
      }
    });
  }
  /** What was under way when it was taken out does not go on here. */
  async importEnd() { this.run("UPDATE run SET status = 'stopped', due = NULL WHERE status IN ('waiting', 'out')"); this.wake(); this.flows.zone(); await this.after(); }
  /** Everything goes. gone: the place itself too; otherwise it stands there as new. */
  async empty({ gone = false } = {}) {
    for (const ws of this.ctx.getWebSockets()) ws.close(4002, 'removed');
    await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.alarmAt = null;
    if (!gone) { await shape(this.ctx, STEPS); this.wake(); return; }
    this.gone = true; this.devices = new Map(); this.links = new Map(); this.apps = new Map(); this.flows.all = new Map(); this.flows.open = new Map(); this.values.sets = new Map(); this.boards.all = new Map(); this.files.all = new Map(); this.rollouts.all = [];
  }
  /** The values of one name in one Dataset, as a table. */
  csv(set, { name = '', from, to } = {}) {
    if (!this.values.sets.has(set) || !NAME.test(name)) return null;
    const lines = this.values.lines(set, name, Number(from ?? 0), Number(to ?? this.now()), (d) => this.devices.get(d)?.name ?? d);
    return new ReadableStream({ type: 'bytes', pull(c) { const { done, value } = lines.next(); if (done) { c.close(); c.byobRequest?.respond(0); } else c.enqueue(utf8(value)); } });
  }

  // ---- a moment before (a trial; check 30) ----
  /** The name Cloudflare gives the moment this place is at. */
  moment(ago) { return ago ? this.ctx.storage.getBookmarkForTime(Date.now() - ago * 1000) : this.ctx.storage.getCurrentBookmark(); } // ago: the name Cloudflare gives for that many seconds ago (to see how exact it is, without going back)
  /** Says that this place is to wake as it was: at a named moment, or so many seconds ago. Answers with the name of the
   *  moment just before, and nothing has happened yet: it happens when the Object next starts (end()). */
  async back(moment, ago) { return this.ctx.storage.onNextSessionRestoreBookmark(moment ?? await this.ctx.storage.getBookmarkForTime(Date.now() - ago * 1000)); }
  end() { this.ctx.abort('put back to a moment before'); }
  /** A trial, for going back: what has to be known of now, afterwards. Which devices are here (with all they would take
   *  along to another place), and which went elsewhere. */
  standing() { return { here: [...this.devices.values()].filter((d) => d.key).map((d) => ({ id: d.id, name: d.name, goes: this.packed(d.id) })), left: this.run('SELECT id, ns, device FROM moved') }; }
  /** Is this device here, or did it go on from here? */
  knows(id) { return this.devices.has(id) || this.run('SELECT 1 FROM moved WHERE id = ?', id).length > 0; }
  /** Which of its own devices went to that place, and what they are called there. */
  sentTo(ns) { return this.run('SELECT device FROM moved WHERE ns = ?', ns).map((r) => r.device); }
  /** A trial: a place went back, the others did not. Without this, a device that had moved away since stands in both
   *  places, and what it says goes to the old one; one that had moved in stands in none, and its address leads nowhere.
   *  So who had left leaves again, and who had come comes again, under the same id: the place it came from still sends it
   *  there. The rest is as it was. names: what the places are called. */
  async rejoin({ here, left }, names, by) {
    const out = { left: [], came: [], gone: [] }, other = (ns) => placeOf(this.env, ns);
    for (const { id, ns, device } of left) if (this.devices.has(id) && !here.some((x) => x.id === id) && names[ns] && await other(ns).knows(device)) { out.left.push(this.devices.get(id).name); await this.leftFor(id, ns, device, names[ns], by); }
    const lost = here.filter((x) => !this.devices.has(x.id)); // they came after that moment: moved in, or new
    for (const ns of lost.length ? Object.keys(names) : []) { if (ns === this.id) continue;
      const sent = new Set(await other(ns).sentTo(this.id));
      for (const x of lost) if (sent.has(x.id) && x.goes && !x.goes.stays && !this.devices.has(x.id)) { await this.arrive(x.goes, by, names[ns], x.id); out.came.push(x.name); }
    }
    for (const x of lost) if (!this.devices.has(x.id)) out.gone.push(x.name); // new since then: their keys no longer open anything
    return out;
  }

  // ---- programs of the owner's own ----
  /** One request with an app's key. Such a key is expected to be taken out of the program that holds it, so it can do
   *  little: this place only, look or use, so many requests a day. Null: not found. */
  async app(id, hash, method, path, body, query, said) {
    const a = this.apps.get(id), today = Math.floor(this.now() / DAY);
    if (!a?.key || !sameText(a.key, hash)) return null;
    if (a.day !== today) { if (a.day === today - 1 && a.used) this.usage.late(a.used); Object.assign(a, { day: today, used: 0 }); }
    if (a.used >= a.per_day) return { status: 429, body: { error: 'this key has done its day', retry: Math.ceil((today + 1) * DAY - this.now()) } };
    // A trial: the count is not written at every request, since a program that only reads would then use up the rows
    // of the day by reading. It is written at every 50th part of the day's allowance, when a minute has gone by, and
    // when the allowance is reached. What was not yet written when this Object goes to sleep is not counted.
    const at = this.now(), due = at - (a.wrote ?? a.last ?? 0) >= 60;
    a.used++; a.open = (a.open ?? 0) + 1; a.last = at;
    if (a.open >= Math.ceil(a.per_day / 50) || due || a.used >= a.per_day) { a.open = 0; a.wrote = at; this.run('UPDATE app SET day = ?, used = ?, last = ? WHERE id = ?', a.day, a.used, at, id); }
    if (path === 'mcp' && a.ai === 1 && method === 'POST') return mcp(this, a, body, said);
    const need = levelOf(method, path);
    if (method === 'GET' ? !FOR_APPS.test(path) : !BY_APPS.test(path)) return { status: 404, body: { error: 'no such thing' } };
    if (!atLeast(a.can, need)) return { status: 403, body: { error: 'this key may only look' } };
    return this.api({ id, kind: 'app' }, method, path, body, query);
  }

  /** What a day here takes, worked out from the settings (budget.js adds it up), and next to it
   *  what was really used (usage.js). */
  day() {
    const t = { workerRequests: 0, objectRequests: 0, rowsWritten: 0 }, names = new Map();
    for (const { src, n } of this.run('SELECT src, count(DISTINCT name) AS n FROM hours WHERE h > ? GROUP BY src', Math.floor((this.now() - DAY) / HOUR))) names.set(src, n);
    let quickest = Infinity;
    for (const d of this.devices.values()) {
      const messages = DAY / this.every(d), n = names.get(d.id) ?? 1;
      if (d.via) { t.rowsWritten += messages * (1 + n); continue; } // it comes with its relay
      if (this.links.has(d.id) || d.online === null) { t.objectRequests += messages / 20; t.rowsWritten += 24 * (2 + 2 * n); } // 20 messages on a connection count as one request; values are written once an hour, and a new line in the table of hours counts as two (measured: 6 an hour for two values, whether 1 or 10 are connected)
      else { quickest = Math.min(quickest, this.silence(d)); t.workerRequests += messages; t.objectRequests += messages; t.rowsWritten += messages * (1 + n); }
    }
    if (quickest < Infinity) { t.objectRequests += DAY / quickest; t.rowsWritten += DAY / quickest; } // one clock watches all that visit; of one that is connected, the line tells
    return { devices: this.devices.size, bytes: this.sql.databaseSize, used: this.usage.view(), ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)])) };
  }
}
