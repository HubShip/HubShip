// Check 20: the whole place in one Object, for real: open connections that sleep, one alarm, rows for what must last.
// What is only in memory (this.*) can be gone at any moment. Everything here is kept in one of two places:
//   the connection's attachment   free to change, there after a sleep, gone with the connection
//   a row                         counted, there for good; written when something changes, not when a value comes
import { DurableObject } from 'cloudflare:workers';
import { due, fine, step, value } from './judge.js';
import { hash, mint, newId } from './keys.js';

const HOUR = 3600, DAY = 86400, FRESH = 900, HOLD_MAX = 240;
const now = () => Date.now() / 1000;
const pack = (l) => { const o = new Uint8Array(l.length * 6), w = new DataView(o.buffer); l.forEach(([s, v], i) => { w.setUint16(i * 6, s); w.setFloat32(i * 6 + 2, v); }); return o; };
const unpack = (b) => { const w = new DataView(b), o = []; for (let i = 0; i + 6 <= w.byteLength; i += 6) o.push([w.getUint16(i), Math.round(w.getFloat32(i + 2) * 1e4) / 1e4]); return o; };

export class Place extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    for (const t of [
      'device (id TEXT PRIMARY KEY, name TEXT, key TEXT, chip TEXT, tags TEXT, routes TEXT, silence REAL, joined REAL, waiting INTEGER, online INTEGER, seen REAL, got TEXT, state TEXT)',
      'joinkey (id TEXT PRIMARY KEY, left INTEGER, until REAL, ask INTEGER, tags TEXT, silence REAL)',
      'tag (name TEXT PRIMARY KEY, ord INTEGER)',
      'wish (scope TEXT PRIMARY KEY, value TEXT)',                      // one row for a group, however many it has
      'command (id INTEGER PRIMARY KEY, scope TEXT, body TEXT, expires REAL, for_ TEXT)', // for whom, as it was then
      'did (command INTEGER, dev TEXT, at REAL, result TEXT, PRIMARY KEY (command, dev))',
      'hours (store TEXT, h INTEGER, src TEXT, n INTEGER, lo REAL, hi REAL, sum REAL, pts BLOB, PRIMARY KEY (store, h, src))',
      'rule (id TEXT PRIMARY KEY, def TEXT, state TEXT)',
      'board (id TEXT PRIMARY KEY, def TEXT)',
      'log (id INTEGER PRIMARY KEY, at REAL, what TEXT, data TEXT)',
    ]) this.sql.exec(`CREATE TABLE IF NOT EXISTS ${t}`);
    this.written = 0;
    ctx.blockConcurrencyWhile(async () => { this.alarmAt = await ctx.storage.getAlarm(); });
    this.wake();
  }
  run(q, ...a) { const c = this.sql.exec(q, ...a), r = c.toArray(); this.written += c.rowsWritten; return r; }
  log(what, data = {}) { this.run('INSERT INTO log (at, what, data) VALUES (?, ?, ?)', now(), what, JSON.stringify(data)); this.toOwner({ log: { at: now(), what, ...data } }); }

  /** Everything in memory, made again from rows and attachments. */
  wake() {
    this.devices = new Map(this.run('SELECT * FROM device').map((d) => [d.id, { ...d, tags: JSON.parse(d.tags), routes: JSON.parse(d.routes), got: JSON.parse(d.got) }]));
    this.rules = new Map(this.run('SELECT * FROM rule').map((r) => [r.id, { def: JSON.parse(r.def), state: JSON.parse(r.state) }]));
    this.boards = new Map(this.run('SELECT * FROM board').map((b) => [b.id, { def: JSON.parse(b.def), text: null, at: null }])); // at: null is "not known": see alarm()
    this.order = new Map(this.run('SELECT * FROM tag').map((t) => [t.name, t.ord]));
    this.links = new Map();
    this.last = new Map();
    for (const ws of this.ctx.getWebSockets('device')) {
      const a = ws.deserializeAttachment();
      if (a.old) continue;
      this.links.set(a.id, { ws, a });
      for (const [store, p] of Object.entries(a.last)) this.remember(store, a.id, p);
    }
    // Online, no time in the row, and no connection: the hub was torn down as it stood, and the time went with the
    // connection. Nobody is silent yet: they have from now on to come back.
    for (const d of this.devices.values()) if (d.online && d.seen === null && !this.links.has(d.id)) { d.seen = now(); this.run('UPDATE device SET seen = ? WHERE id = ?', d.seen, d.id); }
  }
  remember(store, src, p) { (this.last.get(store) ?? this.last.set(store, new Map()).get(store)).set(src, p); }
  latest(store) {
    if (!this.last.has(store)) for (const r of this.run('SELECT src, h, pts FROM hours WHERE store = ? ORDER BY h DESC LIMIT 20', store)) if (!this.last.get(store)?.has(r.src)) { const p = unpack(r.pts).at(-1); this.remember(store, r.src, [r.h * HOUR + p[0], p[1]]); }
    return [...(this.last.get(store) ?? new Map()).values()];
  }

  // ---- who is meant ----
  /** all | #tag | #tag #tag (both) | one device */
  meant(scope, d) { return scope === 'all' || (scope[0] === '#' ? scope.split(' ').every((t) => d.tags.includes(t.slice(1))) : scope === d.id || scope === d.name); }
  members(scope) { return [...this.devices.values()].filter((d) => !d.waiting && this.meant(scope, d)); }
  /** Narrower wins; among groups, the order the owner gave them. */
  rank(scope) { if (scope === 'all') return 0; if (scope[0] !== '#') return 1e9; const t = scope.split(' '); return t.length * 1e6 + Math.max(...t.map((x) => this.order.get(x.slice(1)) ?? 0)); }
  wishes(d) { return this.run('SELECT scope, value FROM wish').filter((w) => this.meant(w.scope, d)).map((w) => ({ scope: w.scope, rank: this.rank(w.scope), value: JSON.parse(w.value) })).sort((a, b) => a.rank - b.rank); }
  desired(d) { return Object.assign({}, ...this.wishes(d).map((w) => w.value)); }
  /** Two groups that want different things of the same device: said when it is set, not found out later. */
  clashes(scope) {
    const out = [];
    for (const d of this.members(scope)) {
      const l = this.wishes(d).filter((w) => w.scope[0] === '#'), mine = l.find((w) => w.scope === scope);
      for (const o of l) if (mine && o !== mine) for (const k of Object.keys(mine.value)) if (k in o.value && JSON.stringify(o.value[k]) !== JSON.stringify(mine.value[k])) out.push({ device: d.name, key: k, with: o.scope, wins: this.rank(scope) > o.rank ? scope : o.scope });
    }
    return out;
  }
  send(id, message) { const l = this.links.get(id); if (!l) return false; l.ws.send(JSON.stringify(message)); return true; }
  toOwner(message) { for (const ws of this.ctx.getWebSockets('owner')) ws.send(JSON.stringify(message)); }

  // ---- the owner's side ----
  async owner(what, a = {}) {
    const out = await this[`do_${what}`](a);
    await this.arm();
    return out ?? { ok: true };
  }
  async add({ name, tags = [], silence = null, routes = {}, chip = null, waiting = 0 }) {
    const id = newId('d'), key = await mint(this.env.SECRET, id);
    for (const t of tags) this.tag(t);
    const d = { id, name, key: await hash(key), chip, tags, routes, silence, joined: now(), waiting, online: null, seen: null, got: null, state: null };
    this.run('INSERT INTO device VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, name, d.key, chip, JSON.stringify(tags), JSON.stringify(routes), silence, d.joined, waiting, null, null, 'null', null);
    this.devices.set(id, d);
    return { id, key };
  }
  tag(name) { if (!this.order.has(name)) { this.order.set(name, this.order.size + 1); this.run('INSERT INTO tag VALUES (?, ?)', name, this.order.size); } }
  do_add(a) { return this.add(a); }
  async do_joinkey({ many = 20, hours = 24, ask = false, tags = [], silence = null }) { const id = newId('j'); this.run('INSERT INTO joinkey VALUES (?, ?, ?, ?, ?, ?)', id, many, now() + hours * HOUR, ask ? 1 : 0, JSON.stringify(tags), silence); return { key: await mint(this.env.SECRET, id) }; }
  do_approve({ scope }) { for (const d of this.devices.values()) if (d.waiting && this.meant(scope, d)) { d.waiting = 0; this.run('UPDATE device SET waiting = 0 WHERE id = ?', d.id); } }
  /** Another machine takes over: same entry, new key. Its name, groups, stores and rules stay. */
  async do_replace({ id }) { const key = await mint(this.env.SECRET, id), d = this.devices.get(id); d.key = await hash(key); d.got = null; this.run("UPDATE device SET key = ?, chip = NULL, got = 'null' WHERE id = ?", d.key, id); this.links.get(id)?.ws.close(4001, 'key changed'); return { key }; }
  do_tags({ id, tags }) { const d = this.devices.get(id); tags.forEach((t) => this.tag(t)); d.tags = tags; this.run('UPDATE device SET tags = ? WHERE id = ?', JSON.stringify(tags), id); this.send(id, { desired: this.desired(d) }); }
  do_wish({ scope, value: v }) {
    this.run('INSERT INTO wish VALUES (?, ?) ON CONFLICT (scope) DO UPDATE SET value = excluded.value', scope, JSON.stringify(v));
    const all = this.members(scope);
    return { of: all.length, now: all.filter((d) => this.send(d.id, { desired: this.desired(d) })).length, clashes: scope[0] === '#' ? this.clashes(scope) : [] };
  }
  do_command({ scope, name, args = null, ttl = 60 }) {
    const all = this.members(scope), expires = now() + ttl;
    const { id } = this.run('INSERT INTO command (scope, body, expires, for_) VALUES (?, ?, ?, ?) RETURNING id', scope, JSON.stringify({ name, args }), expires, JSON.stringify(all.map((d) => d.id)))[0];
    return { id, of: all.length, now: all.filter((d) => this.send(d.id, { commands: [{ id, name, args, expires }] })).length };
  }
  do_progress({ scope, command }) {
    if (command) { const c = this.run('SELECT for_ FROM command WHERE id = ?', command)[0], did = new Set(this.run('SELECT dev FROM did WHERE command = ?', command).map((r) => r.dev)), all = JSON.parse(c.for_); return { of: all.length, done: did.size, not: all.filter((d) => !did.has(d)).map((d) => this.devices.get(d)?.name) }; }
    const all = this.members(scope), not = all.filter((d) => { const want = this.desired(d), have = JSON.parse(d.state ?? '{}'); return !Object.keys(want).every((k) => JSON.stringify(want[k]) === JSON.stringify(have[k])); });
    return { of: all.length, same: all.length - not.length, not: not.map((d) => d.name) };
  }
  do_rule({ id, def }) { this.rules.set(id, { def, state: {} }); this.run('INSERT OR REPLACE INTO rule VALUES (?, ?, ?)', id, JSON.stringify(def), '{}'); if (def.when.daily !== undefined) this.keepRule(id, { next: this.nextDaily(def) }); }
  do_board({ id, def }) { this.boards.set(id, { def, text: null, at: now() + def.gap }); this.run('INSERT OR REPLACE INTO board VALUES (?, ?)', id, JSON.stringify(def)); }
  do_look() {
    return { devices: [...this.devices.values()].map((d) => ({ id: d.id, name: d.name, tags: d.tags, online: d.online === 1, waiting: d.waiting === 1, linked: this.links.has(d.id), stores: d.routes, desired: this.desired(d), state: JSON.parse(d.state ?? 'null') })),
      rules: [...this.rules].map(([id, r]) => ({ id, def: r.def, state: r.state })), boards: [...this.boards].map(([id, b]) => ({ id, to: b.def.to, list: this.draw(b) })), wishes: this.run('SELECT * FROM wish').map((w) => ({ scope: w.scope, value: JSON.parse(w.value) })),
      stores: [...new Set([...this.last.keys(), ...this.run('SELECT DISTINCT store FROM hours').map((r) => r.store)])].map((s) => ({ store: s, last: this.latest(s).at(-1)?.[1] })),
      log: this.run('SELECT at, what, data FROM log ORDER BY id DESC LIMIT 30').map((l) => ({ at: l.at, what: l.what, ...JSON.parse(l.data) })), bytes: this.sql.databaseSize, written: this.written };
  }
  /** Values between two times: the rows, and what still waits in the connections. */
  do_read({ store, from, to }) {
    const out = this.run('SELECT h, src, pts FROM hours WHERE store = ? AND h >= ? AND h <= ?', store, Math.floor(from / HOUR), Math.floor(to / HOUR)).flatMap((r) => unpack(r.pts).map(([s, v]) => [r.h * HOUR + s, v, r.src]));
    for (const { a } of this.links.values()) for (const [t, v] of a.buf[store] ?? []) out.push([Math.floor(t), v, a.id]);
    return out.filter(([t]) => t >= from && t < to).sort((x, y) => x[0] - y[0]);
  }
  async do_forget() { for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'over'); await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }

  // ---- the devices' side ----
  /** A device without a key of its own. chip is only what it says it is, so an entry we have is never given away. */
  async join(jid, { chip, name }) {
    const j = this.run('SELECT * FROM joinkey WHERE id = ?', jid)[0];
    if (!j || j.until < now() || typeof chip !== 'string' || chip.length > 40) return null;
    const known = [...this.devices.values()].find((d) => d.chip === chip);
    if (known) { this.log('asks to come back', { device: known.name }); return { wait: 600 }; }
    if (j.left < 1) return null;
    this.run('UPDATE joinkey SET left = left - 1 WHERE id = ?', jid);
    const { id, key } = await this.add({ name: name ?? `new ${chip.slice(-5)}`, chip, tags: JSON.parse(j.tags), silence: j.silence, waiting: j.ask });
    this.log('joined', { device: this.devices.get(id).name });
    return { key };
  }
  async fetch(request) {
    const id = request.headers.get('X-Device'), [client, server] = Object.values(new WebSocketPair());
    if (id) {
      const d = this.devices.get(id);
      if (!d || d.waiting || d.key !== request.headers.get('X-Key')) return new Response('not found\n', { status: 404 });
      const old = this.links.get(id); // one connection for a device: the newest. What the old one still held is written now
      if (old) { this.flush(old.a); old.a.old = true; old.ws.serializeAttachment(old.a); old.ws.close(4000, 'connected again'); }
      const a = { id, seen: now(), buf: {}, last: {}, held: 0, got: d.got, n: 0, since: now() };
      this.ctx.acceptWebSocket(server, ['device']); server.serializeAttachment(a); this.links.set(id, { ws: server, a });
      await this.heard(d, now());
      d.seen = null; this.run('UPDATE device SET seen = NULL WHERE id = ?', id); // from here on, the connection knows
      server.send(JSON.stringify(this.waiting(d)));
      await this.arm();
    } else { this.ctx.acceptWebSocket(server, ['owner']); server.send(JSON.stringify({ look: this.do_look() })); }
    return new Response(null, { status: 101, webSocket: client });
  }
  waiting(d) {
    const commands = this.run('SELECT id, body, expires, for_ FROM command WHERE expires > ? AND id NOT IN (SELECT command FROM did WHERE dev = ?)', now(), d.id).filter((c) => JSON.parse(c.for_).includes(d.id)).map((c) => ({ id: c.id, expires: c.expires, ...JSON.parse(c.body) }));
    const show = [...this.boards.values()].filter((b) => this.meant(b.def.to, d)).map((b) => this.draw(b));
    return { desired: this.desired(d), commands, ...(show.length ? { show: show[0] } : {}) };
  }
  async webSocketMessage(ws, text) {
    if (ws.deserializeAttachment()?.id === undefined) return; // the owner's page only listens
    const { id } = ws.deserializeAttachment(), l = this.links.get(id), d = this.devices.get(id);
    if (!l || l.ws !== ws || !d) { ws.close(4000, 'old'); return; }
    // A device gone wild must not take the others with it.
    if (now() - l.a.since > 10) { l.a.since = now(); l.a.n = 0; }
    if (++l.a.n > 100) { this.log('too many messages, cut off', { device: d.name }); ws.close(4008, 'too many'); return; }
    let msg; try { msg = JSON.parse(text); } catch { ws.send('{"error":"not JSON"}'); return; }
    const answer = await this.take(d, msg, l.a);
    ws.serializeAttachment(l.a);
    ws.send(JSON.stringify(answer));
    await this.arm();
  }
  async post(id, key, msg) {
    const d = this.devices.get(id);
    if (!d || d.waiting || d.key !== key) return null;
    const answer = { ...(await this.take(d, msg, null)), ...this.waiting(d) };
    await this.arm();
    return answer;
  }
  /** rows: { ago: [seconds…], <name>: [values…] }, n: the running number of the first row, have: the oldest number the
   *  device still holds (without it, a hole is taken as it is), full: it can hold no more, boot: changes when the numbers start again, spoke: how long ago the device thinks we last answered (to stretch a slow clock). */
  async take(d, msg, a, at = now()) {
    const before = a ? a.seen : d.seen; // when we last spoke: kept, so it is there after a sleep
    await this.heard(d, at, a);
    if (msg.state) { const s = JSON.stringify(msg.state); if (s !== d.state) { d.state = s; this.run('UPDATE device SET state = ? WHERE id = ?', s, d.id); } }
    for (const c of msg.done ?? []) this.run('INSERT OR IGNORE INTO did VALUES (?, ?, ?, ?)', c.id ?? c, d.id, at, JSON.stringify(c.result ?? null));
    for (const e of msg.events ?? []) await this.happened(e, d);
    let n, got = a ? a.got : d.got;
    if (msg.rows && (!got || got.boot !== (msg.boot ?? 0))) got = { boot: msg.boot ?? 0, n: 0 };
    // A hole, and the device still has what is missing: take nothing, and say from where to go on. This happens when
    // the hub was torn down as it stood, and forgot what it had only heard.
    if (msg.rows && msg.n > got.n + 1 && msg.have <= got.n + 1) n = got.n;
    else if (msg.rows) {
      const { ago = [0], ...names } = msg.rows, boot = got.boot;
      let write = msg.full; // the device cannot hold more until these are kept
      const first = msg.n ?? got.n + 1, skip = Math.max(0, got.n + 1 - first); // rows we have already
      const real = before && msg.spoke > 60 ? Math.min(2, Math.max(0.5, (at - before) / msg.spoke)) : 1;
      const stores = Object.entries(names).map(([k, vs]) => [d.routes[k] ?? `${d.name}.${k}`, vs]);
      for (const [store, vs] of stores) {
        const fresh = [];
        for (let i = skip; i < ago.length; i++) if (typeof vs[i] === 'number' && Number.isFinite(vs[i])) fresh.push([at - ago[i] * real, vs[i]]);
        if (!fresh.length) continue;
        const newest = fresh.reduce((x, y) => (y[0] >= x[0] ? y : x));
        if (a && fresh.every(([t]) => at - t < HOUR)) {
          const b = (a.buf[store] ??= []);
          if (b.length && Math.floor(b[0][0] / HOUR) !== Math.floor(fresh[0][0] / HOUR)) write = true; // an hour is over
          b.push(...fresh); a.held += fresh.length;
        } else { this.keep(store, d.id, fresh); write = true; }
        if (at - newest[0] < FRESH) { if (a) a.last[store] = newest; await this.see(store, d, newest, at); }
      }
      got = { boot, n: Math.max(got.n, first + ago.length - 1) }; n = got.n;
      // Values and their number are written together, or a repeat would come in twice.
      if (a) { a.got = got; if (write || a.held >= HOLD_MAX) this.flush(a); } else d.got = got;
    }
    // A relay hands over what those behind it said; each is a device of its own here.
    for (const [name, inner] of Object.entries(msg.from ?? {})) { const c = this.members(name)[0]; if (c) await this.take(c, inner, null, at); }
    if (!a) this.run('UPDATE device SET seen = ?, got = ? WHERE id = ?', at, JSON.stringify(d.got), d.id); // one row for each post
    // ack: heard. kept: in a row, there whatever happens. A device that holds its values until "kept" loses none.
    return { ack: n ?? null, ...(n === undefined ? {} : { kept: d.got?.boot === got.boot ? d.got.n : 0 }) };
  }
  flush(a) {
    for (const [s, l] of Object.entries(a.buf)) if (l.length) this.keep(s, a.id, l);
    a.buf = {}; a.held = 0;
    const d = this.devices.get(a.id), got = JSON.stringify(a.got);
    if (d && got !== JSON.stringify(d.got)) { d.got = a.got; this.run('UPDATE device SET got = ? WHERE id = ?', got, a.id); }
  }
  keep(store, src, points) {
    const hours = new Map();
    for (const [t, v] of points) { const h = Math.floor(t / HOUR); (hours.get(h) ?? hours.set(h, []).get(h)).push([Math.floor(t % HOUR), v]); }
    for (const [h, l] of hours) {
      const had = this.run('SELECT pts FROM hours WHERE store = ? AND h = ? AND src = ?', store, h, src)[0];
      const all = [...(had ? unpack(had.pts) : []), ...l].sort((x, y) => x[0] - y[0]), vs = all.map((p) => p[1]);
      this.run('INSERT OR REPLACE INTO hours VALUES (?, ?, ?, ?, ?, ?, ?, ?)', store, h, src, all.length, Math.min(...vs), Math.max(...vs), vs.reduce((x, y) => x + y, 0), pack(all));
    }
  }
  async heard(d, at, a = this.links.get(d.id)?.a) {
    if (a) a.seen = at; else d.seen = at;
    if (d.online) return;
    const back = d.online === 0; // null: it has never spoken yet
    d.online = 1; this.run('UPDATE device SET online = 1 WHERE id = ?', d.id);
    if (back) { this.log('back', { device: d.name }); await this.happened('back', d); }
  }
  async see(store, d, p, at) {
    this.remember(store, d.id, p);
    for (const [id, r] of this.rules) {
      const w = r.def.when;
      if (!w.stores?.includes(store)) continue;
      const all = this.latest(store).filter(([t]) => at - t < FRESH).map((x) => x[1]), v = w.above !== undefined ? Math.max(...all) : Math.min(...all);
      const st = r.state[store] ?? fine(), before = JSON.stringify(st), said = value(w, st, at, v);
      if (JSON.stringify(st) !== before) this.keepRule(id, { ...r.state, [store]: st });
      for (const s of said) await this.act(s === 'alert' ? r.def.then : r.def.after, { rule: id, store, value: v });
    }
    for (const b of this.boards.values()) if (b.def.stores.includes(store) && !b.at) b.at = at + b.def.gap;
  }
  keepRule(id, state) { this.rules.get(id).state = state; this.run('UPDATE rule SET state = ? WHERE id = ?', JSON.stringify(state), id); }
  async happened(event, d) { for (const [id, r] of this.rules) { const w = r.def.when; if (w.on?.split(',').includes(event) && this.meant(w.devices, d)) await this.act(event === 'back' && r.def.after ? r.def.after : r.def.then, { rule: id, device: d.name }); } }
  async act(steps, why) {
    for (const s of steps ?? []) {
      if (s.notify) this.log('notice', { text: s.notify, ...why });
      if (s.wish) this.do_wish({ scope: s.to, value: s.wish });
      if (s.command) this.do_command({ scope: s.to, name: s.command, args: s.args, ttl: s.ttl });
    }
  }
  draw(b) {
    const all = b.def.stores.map((s) => { const l = this.latest(s).map((p) => p[1]); return [s, l.length ? (b.def.how === 'sum' ? l.reduce((x, y) => x + y, 0) : l.at(-1)) : 0]; });
    return b.def.total ? [['total', all.reduce((x, [, v]) => x + v, 0)]] : all.sort((x, y) => y[1] - x[1]);
  }
  nextDaily({ when }) { const day = Math.floor((now() + (when.zone ?? 0)) / DAY) * DAY - (when.zone ?? 0), t = day + when.daily; return t > now() ? t : t + DAY; }

  // ---- the clock: one alarm for the whole place ----
  /** When something has to happen next, worked out from what is kept. Nothing about it needs remembering. */
  first() {
    const t = [];
    for (const d of this.devices.values()) if (d.online && d.silence) t.push((this.links.get(d.id)?.a.seen ?? d.seen ?? 0) + d.silence);
    for (const r of this.rules.values()) { if (r.def.when.stores) for (const st of Object.values(r.state)) { const x = due(r.def.when, st); if (x !== null) t.push(x); } if (r.state.next) t.push(r.state.next); }
    for (const b of this.boards.values()) if (b.at) t.push(b.at);
    return t.length ? Math.min(...t) : null;
  }
  async arm() {
    const t = this.first();
    if (t === null) return;
    const ms = Math.max(Date.now(), Math.ceil(t * 1000));
    if (this.alarmAt === null || ms < this.alarmAt) { this.alarmAt = ms; await this.ctx.storage.setAlarm(ms); this.written++; }
  }
  async alarm() {
    this.alarmAt = null;
    const at = now();
    for (const d of this.devices.values()) if (d.online && d.silence && (this.links.get(d.id)?.a.seen ?? d.seen ?? 0) + d.silence <= at) {
      d.online = 0; this.run('UPDATE device SET online = 0 WHERE id = ?', d.id); this.log('silent', { device: d.name }); await this.happened('silent', d);
    }
    for (const [id, r] of this.rules) {
      if (r.state.next && r.state.next <= at) { this.keepRule(id, { next: this.nextDaily(r.def) }); await this.act(r.def.then, { rule: id }); }
      if (r.def.when.stores) for (const [store, st] of Object.entries(r.state)) { const s = step(r.def.when, st, at); if (s) { this.keepRule(id, r.state); await this.act(s === 'alert' ? r.def.then : r.def.after, { rule: id, store }); } }
    }
    // After a sleep it is not known whether a board is behind. But if it was, the alarm for it was set and kept, and
    // this is it (or one that came sooner): so draw. Once too often is harmless, and costs no row.
    for (const b of this.boards.values()) if (b.at === null || (b.at && b.at <= at)) {
      b.at = 0; const list = this.draw(b), text = JSON.stringify(list);
      if (text !== b.text) { b.text = text; for (const d of this.members(b.def.to)) this.send(d.id, { show: list }); this.toOwner({ show: list }); }
    }
    await this.arm();
  }
  gone(ws) {
    const id = ws.deserializeAttachment()?.id, l = this.links.get(id), d = this.devices.get(id);
    if (l?.ws !== ws) return; // the owner's page, or one that has been replaced
    this.flush(l.a); this.links.delete(id);
    if (d) { d.seen = l.a.seen; this.run('UPDATE device SET seen = ? WHERE id = ?', d.seen, id); }
  }
  webSocketClose(ws, code) { this.gone(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* closed */ } }
  webSocketError(ws) { this.gone(ws); }
}
