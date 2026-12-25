// Check 14: which Object should hold what?
// One small hub, written once. Its parts (device, store, group, rule, board) always do the same; only where they
// live changes. A part speaks to another with ask(): inside one Object that is a function call and costs nothing,
// between two Objects it is a request, and is counted.
//
// The day is played, not waited for: sim holds the clock, and stands in for the alarms. That works because on
// this machine all Objects share one isolate. It is a way of counting, not a way of building.
import { DurableObject } from 'cloudflare:workers';

export const SHAPES = {
  own: { device: 'own', store: 'own', rule: 'own', board: 'own' },     // one Object for each thing
  place: {},                                                           // one Object for the whole place
  mix: { device: 'own' },                                              // a device each; the rest together
  near: { device: 'own', near: true },                                 // the same, but the device's Object knows the lines that
                                                                       // its values must not cross, and speaks up only when they do
};
export const sim = { now: 0, shape: 'own', due: new Map(), n: {}, notes: [], screens: new Map(), mem: new Map() };
export const count = (what, by = 1) => { sim.n[what] = (sim.n[what] ?? 0) + by; };
export const homeOf = (kind, id) => (SHAPES[sim.shape][kind] === 'own' ? `${sim.run}/${kind}:${id}` : `${sim.run}/place`);

const HOUR = 3600, DAY = 86400, FRESH = 900;
const pack = (pairs) => {
  const out = new Uint8Array(pairs.length * 6), view = new DataView(out.buffer);
  pairs.forEach(([s, v], i) => { view.setUint16(i * 6, s); view.setFloat32(i * 6 + 2, v); });
  return out;
};
const unpack = (buffer) => {
  const view = new DataView(buffer), out = [];
  for (let i = 0; i + 6 <= view.byteLength; i += 6) out.push([view.getUint16(i), view.getFloat32(i + 2)]);
  return out;
};

export class Cell extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    for (const t of [
      'device (id TEXT PRIMARY KEY, about TEXT, state TEXT, online INTEGER)',
      'layer (dev TEXT, scope TEXT, rank INTEGER, value TEXT, rev INTEGER, PRIMARY KEY (dev, scope))',
      'command (dev TEXT, id TEXT, body TEXT, expires INTEGER, done INTEGER, PRIMARY KEY (dev, id))',
      'hours (store TEXT, h INTEGER, src TEXT, n INTEGER, lo REAL, hi REAL, sum REAL, pts BLOB, PRIMARY KEY (store, h, src))',
      'source (store TEXT, dev TEXT, PRIMARY KEY (store, dev))',
      'watch (at TEXT, rule TEXT, spec TEXT, PRIMARY KEY (at, rule))',
      'member (dev TEXT, tag TEXT, PRIMARY KEY (dev, tag))',
      'wish (scope TEXT PRIMARY KEY, value TEXT, rev INTEGER)',
      'rule (id TEXT PRIMARY KEY, def TEXT, status TEXT)',
      'run (id INTEGER PRIMARY KEY, rule TEXT, at INTEGER, what TEXT)',
      'board (id TEXT PRIMARY KEY, def TEXT)',
    ]) this.sql.exec(`CREATE TABLE IF NOT EXISTS ${t}`);
  }
  get name() { return this.ctx.id.name; }
  run(query, ...args) {
    const c = this.sql.exec(query, ...args), rows = c.toArray();
    count('written', c.rowsWritten); count('read', c.rowsRead);
    return rows;
  }
  /** What a connection's attachment would hold: free to change, and there after a sleep (check 12). */
  mem(key, make) { const k = `${this.name}|${key}`; if (!sim.mem.has(k)) sim.mem.set(k, make()); return sim.mem.get(k); }

  /** Calls a part, wherever it lives. */
  ask(kind, id, method, ...args) {
    const home = homeOf(kind, id);
    if (home === this.name) return new PARTS[kind](this, id)[method](...args);
    count('calls');
    return this.env.CELL.getByName(home).call([[kind, id, method, args]]).then((r) => r[0]);
  }
  /** Many at once: one request for each Object concerned, not for each part. list: [kind, id, method, args] */
  async askMany(list) {
    const byHome = new Map();
    list.forEach((one, i) => { const h = homeOf(one[0], one[1]); byHome.set(h, [...(byHome.get(h) ?? []), [i, one]]); });
    const out = [];
    await Promise.all([...byHome].map(async ([home, ones]) => {
      const work = ones.map(([, one]) => one);
      if (home !== this.name) count('calls');
      const got = home === this.name ? await this.call(work) : await this.env.CELL.getByName(home).call(work);
      ones.forEach(([i], k) => { out[i] = got[k]; });
    }));
    return out;
  }
  async call(work) {
    const out = [];
    for (const [kind, id, method, args] of work) out.push((await new PARTS[kind](this, id)[method](...args)) ?? null);
    return out;
  }

  /** One Object has one alarm: the parts share it, and it is set to whatever comes first. */
  due(key, at) {
    const all = this.mem('due', () => new Map());
    if (at === null) all.delete(key); else all.set(key, at);
    const first = all.size ? Math.min(...all.values()) : null;
    const set = sim.due.get(this.name) ?? null;
    if (first === null) sim.due.delete(this.name);
    else if (set === null || first < set) { sim.due.set(this.name, first); count('alarmset'); }
  }
  async tick() {
    sim.due.delete(this.name);
    const all = this.mem('due', () => new Map());
    for (const [key, at] of [...all]) {
      if (at > sim.now) continue;
      all.delete(key);
      const [kind, id, method] = key.split('|');
      await new PARTS[kind](this, id)[method]();
    }
    if (all.size) { sim.due.set(this.name, Math.min(...all.values())); count('alarmset'); }
  }
  size() { return this.sql.databaseSize; }
}

class Part {
  constructor(cell, id) { this.cell = cell; this.id = id; }
  run(...a) { return this.cell.run(...a); }
}

/** One end point: what it said, what it should be, what waits for it. */
class Device extends Part {
  get m() { return this.cell.mem(`device|${this.id}`, () => ({ seen: 0, buf: {}, about: null, live: {}, watch: null, state: null, online: null, linked: false })); }
  about() { return (this.m.about ??= JSON.parse(this.run('SELECT about FROM device WHERE id = ?', this.id)[0]?.about ?? 'null')); }
  async setup(about) {
    this.run('INSERT INTO device (id, about, state, online) VALUES (?, ?, NULL, 0)', this.id, JSON.stringify(about));
    this.m.about = about;
    for (const store of Object.values(about.routes ?? {})) {
      const r = await this.cell.ask('store', store, 'source', this.id);
      this.m.live[store] = r.live; this.lines(store, r.lines);
    }
  }
  live(store, on) { this.m.live[store] = on; }
  /** The lines its values must not cross, kept here so that a value within them costs nothing (shape "near"). */
  lines(store, list) { (this.m.lines ??= {})[store] = list; }
  crossed(store, [t, v]) {
    if (sim.now - t > FRESH) return false;
    let any = false;
    for (const w of this.m.lines?.[store] ?? []) {
      const side = (this.m.side ??= {}), was = side[w.rule + store] ?? false, back = w.back ?? 0;
      const is = w.above !== undefined ? v > w.above - (was ? back : 0) : v < w.below + (was ? back : 0);
      if (is !== was) { side[w.rule + store] = is; any = true; }
    }
    return any;
  }
  watch(rule, event) { this.run('INSERT OR REPLACE INTO watch (at, rule, spec) VALUES (?, ?, ?)', `device|${this.id}`, rule, event); this.m.watch = null; }
  async tell(event, data) {
    this.m.watch ??= this.run('SELECT rule, spec FROM watch WHERE at = ?', `device|${this.id}`);
    for (const w of this.m.watch) if (w.spec.split(',').includes(event)) await this.cell.ask('rule', w.rule, 'signal', event, { device: this.id, ...data });
  }
  /** A message. linked: a connection is open, so values may wait in it and answers can be pushed later. */
  async message(msg, linked) {
    const about = this.about();
    if (!about) return null;
    const m = this.m, now = sim.now;
    m.seen = now; m.linked = linked;
    if (about.silence && !m.guard) { m.guard = true; this.cell.due(`device|${this.id}|silent`, now + about.silence); }
    if (!m.online) {
      const back = m.online === false;
      m.online = true;
      this.run('UPDATE device SET online = 1 WHERE id = ?', this.id);
      if (back) await this.tell('back', {});
    }
    if (msg.state) {
      const text = JSON.stringify(msg.state);
      if (text !== m.state) { m.state = text; this.run('UPDATE device SET state = ? WHERE id = ?', text, this.id); }
    }
    for (const id of msg.done ?? []) this.run('UPDATE command SET done = ? WHERE dev = ? AND id = ?', now, this.id, id);
    for (const e of msg.events ?? []) await this.tell(e, {});
    // Values: [t, series, v]. Each goes to the store its series is routed to.
    const see = [], add = [];
    for (const [series, store] of Object.entries(about.routes ?? {})) {
      const points = (msg.points ?? []).filter((p) => p[1] === series).map(([t, , v]) => [t, v]);
      if (!points.length) continue;
      if (m.live[store] || this.crossed(store, points.at(-1))) see.push(['store', store, 'see', [this.id, points.at(-1)]]);
      if (linked) {
        const b = (m.buf[store] ??= []), hour = Math.floor(points[0][0] / HOUR);
        if (b.length && (Math.floor(b[0][0] / HOUR) !== hour || b.length >= 240)) add.push(['store', store, 'add', [this.id, b.splice(0)]]);
        b.push(...points);
      } else add.push(['store', store, 'add', [this.id, points]]);
    }
    if (add.length || see.length) await this.cell.askMany([...add, ...see]);
    // A relay carries what others behind it said.
    if (msg.from) await this.cell.askMany(Object.entries(msg.from).map(([child, inner]) => ['device', child, 'message', [inner, false]]));
    return this.waiting();
  }
  waiting() {
    const commands = this.run('SELECT id, body FROM command WHERE dev = ? AND done IS NULL AND expires > ?', this.id, sim.now).map((c) => ({ id: c.id, ...JSON.parse(c.body) }));
    return { desired: this.desired(), commands };
  }
  /** Narrower wins: all < a tag < this one device. */
  desired() { return Object.assign({}, ...this.run('SELECT value FROM layer WHERE dev = ? ORDER BY rank, rev', this.id).map((l) => JSON.parse(l.value))); }
  push(what) { if (this.m.linked) { count('pushes'); sim.screens.set(this.id, { ...sim.screens.get(this.id), ...what }); return true; } return false; }
  layer(scope, rank, value, rev) {
    this.run('INSERT INTO layer (dev, scope, rank, value, rev) VALUES (?, ?, ?, ?, ?) ON CONFLICT (dev, scope) DO UPDATE SET value = excluded.value, rev = excluded.rev', this.id, scope, rank, JSON.stringify(value), rev);
    return this.push({ desired: this.desired() });
  }
  command(id, body, ttl) {
    this.run('INSERT INTO command (dev, id, body, expires) VALUES (?, ?, ?, ?)', this.id, id, JSON.stringify(body), sim.now + ttl);
    return this.push({ command: body });
  }
  show(what) { return this.push({ show: what }); }
  unlink() { this.m.linked = false; }
  status() {
    const want = this.desired(), have = JSON.parse(this.m.state ?? 'null') ?? {};
    return { id: this.id, online: this.m.online === true, same: Object.keys(want).every((k) => JSON.stringify(want[k]) === JSON.stringify(have[k])) };
  }
  held(store) { return [this.id, this.m.buf[store] ?? []]; }
  async silent() {
    const m = this.m, until = m.seen + this.about().silence;
    if (until > sim.now) { this.cell.due(`device|${this.id}|silent`, until); return; }
    m.guard = false; m.online = false;
    this.run('UPDATE device SET online = 0 WHERE id = ?', this.id);
    await this.tell('silent', {});
  }
}

/** Where values are kept. It is not a device: devices come and go, the store stays. */
class Store extends Part {
  get m() { return this.cell.mem(`store|${this.id}`, () => ({ last: {}, side: {}, watch: null, boards: new Set() })); }
  source(dev) { this.run('INSERT OR IGNORE INTO source (store, dev) VALUES (?, ?)', this.id, dev); return this.wants(); }
  /** What its sources should know: whether every value is wanted at once, and which lines matter. */
  wants() {
    const near = SHAPES[sim.shape].near, lines = this.watchers();
    return { live: this.m.boards.size > 0 || (!near && lines.length > 0), lines: near ? lines : [] };
  }
  watchers() { return (this.m.watch ??= this.run('SELECT rule, spec FROM watch WHERE at = ?', `store|${this.id}`).map((w) => ({ rule: w.rule, ...JSON.parse(w.spec) }))); }
  sources() { return this.run('SELECT dev FROM source WHERE store = ?', this.id).map((s) => s.dev); }
  async wake() { const w = this.wants(); await this.cell.askMany(this.sources().flatMap((d) => [['device', d, 'live', [this.id, w.live]], ['device', d, 'lines', [this.id, w.lines]]])); }
  async watch(rule, spec) { this.run('INSERT OR REPLACE INTO watch (at, rule, spec) VALUES (?, ?, ?)', `store|${this.id}`, rule, JSON.stringify(spec)); this.m.watch = null; await this.wake(); }
  async board(id) { this.m.boards.add(id); await this.wake(); }
  /** A value the moment it arrives: for lines that must not be crossed, and for screens. Nothing is written. */
  async see(src, [t, v]) {
    if (sim.now - t > FRESH) return;
    this.m.last[src] = v;
    for (const w of this.watchers()) {
      const over = w.above !== undefined, back = w.back ?? 0;
      const was = this.m.side[`${w.rule}|${src}`] ?? false;
      const is = over ? v > w.above - (was ? back : 0) : v < w.below + (was ? back : 0); // leaving takes a little more than entering
      if (is === was) continue;
      this.m.side[`${w.rule}|${src}`] = is;
      const any = Object.entries(this.m.side).some(([k, s]) => s && k.startsWith(`${w.rule}|`));
      if (is || !any) await this.cell.ask('rule', w.rule, 'signal', is ? 'over' : 'under', { store: this.id, value: v });
    }
    for (const b of this.m.boards) await this.cell.ask('board', b, 'touch');
  }
  /** Values to keep: one row for each hour and source. The same second twice is one value, so sending again is safe. */
  add(src, points) {
    const hours = new Map();
    for (const [t, v] of points) { const h = Math.floor(t / HOUR); hours.set(h, [...(hours.get(h) ?? []), [t % HOUR, v]]); }
    for (const [h, fresh] of hours) {
      const had = this.run('SELECT pts FROM hours WHERE store = ? AND h = ? AND src = ?', this.id, h, src)[0];
      const all = [...new Map([...(had ? unpack(had.pts) : []), ...fresh])].sort((a, b) => a[0] - b[0]), vs = all.map((p) => p[1]);
      if (had && all.length === had.pts.byteLength / 6) continue;
      this.run('INSERT OR REPLACE INTO hours (store, h, src, n, lo, hi, sum, pts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        this.id, h, src, all.length, Math.min(...vs), Math.max(...vs), vs.reduce((a, b) => a + b, 0), pack(all));
    }
  }
  value(how) { const vs = Object.values(this.m.last); return { id: this.id, value: how === 'sum' ? vs.reduce((a, b) => a + b, 0) : (vs.at(-1) ?? null) }; }
  /** Every value between two times, also those still waiting in a connection. */
  async read(from, to) {
    const out = [];
    for (const r of this.run('SELECT h, src, pts FROM hours WHERE store = ? AND h >= ? AND h <= ?', this.id, Math.floor(from / HOUR), Math.floor(to / HOUR))) out.push(...unpack(r.pts).map(([s, v]) => [r.h * HOUR + s, v, r.src]));
    if (to >= sim.now - 2 * HOUR) for (const [src, b] of await this.cell.askMany(this.sources().map((d) => ['device', d, 'held', [this.id]]))) out.push(...b.map(([t, v]) => [t, v, src]));
    return out.filter(([t]) => t >= from && t < to).sort((a, b) => a[0] - b[0]);
  }
  summary(h0, h1) { return this.run('SELECT h, sum(n) AS n, min(lo) AS lo, max(hi) AS hi, sum(sum) / sum(n) AS mean FROM hours WHERE store = ? AND h >= ? AND h < ? GROUP BY h', this.id, h0, h1); }
}

/** Who belongs where, and what a whole group should be. There is one, wherever the rest lives. */
class Group extends Part {
  static rank = (scope) => (scope === 'all' ? 0 : scope.startsWith('#') ? 1 : 2);
  members(scope) {
    if (scope === 'all') return this.run("SELECT dev FROM member WHERE tag = ''").map((m) => m.dev);
    return scope.startsWith('#') ? this.run('SELECT dev FROM member WHERE tag = ?', scope.slice(1)).map((m) => m.dev) : [scope];
  }
  /** A device joins, now or years later, and gets whatever its groups already have. */
  async join(dev, tags, about) {
    for (const tag of ['', ...tags]) this.run('INSERT OR IGNORE INTO member (dev, tag) VALUES (?, ?)', dev, tag);
    await this.cell.ask('device', dev, 'setup', about);
    const scopes = ['all', ...tags.map((t) => `#${t}`), dev], marks = scopes.map(() => '?').join(', ');
    const work = this.run(`SELECT scope, value, rev FROM wish WHERE scope IN (${marks})`, ...scopes).map((w) => ['device', dev, 'layer', [w.scope, Group.rank(w.scope), JSON.parse(w.value), w.rev]]);
    for (const w of this.run(`SELECT at, rule, spec FROM watch WHERE at IN (${marks})`, ...scopes.map((s) => `group|${s}`))) work.push(['device', dev, 'watch', [w.rule, w.spec]]);
    if (work.length) await this.cell.askMany(work);
  }
  async watch(scope, rule, event) {
    this.run('INSERT OR REPLACE INTO watch (at, rule, spec) VALUES (?, ?, ?)', `group|${scope}`, rule, event);
    await this.cell.askMany(this.members(scope).map((d) => ['device', d, 'watch', [rule, event]]));
  }
  async desire(scope, value) {
    const rev = (this.run('SELECT max(rev) AS r FROM wish')[0].r ?? 0) + 1;
    this.run('INSERT INTO wish (scope, value, rev) VALUES (?, ?, ?) ON CONFLICT (scope) DO UPDATE SET value = excluded.value, rev = excluded.rev', scope, JSON.stringify(value), rev);
    const reached = await this.cell.askMany(this.members(scope).map((d) => ['device', d, 'layer', [scope, Group.rank(scope), value, rev]]));
    return { asked: reached.length, now: reached.filter(Boolean).length };
  }
  async command(scope, body, ttl = 60) {
    const id = `c${sim.now}-${(sim.serial = (sim.serial ?? 0) + 1)}`;
    const reached = await this.cell.askMany(this.members(scope).map((d) => ['device', d, 'command', [id, body, ttl]]));
    return { id, asked: reached.length, now: reached.filter(Boolean).length };
  }
  async show(scope, what) { await this.cell.askMany(this.members(scope).map((d) => ['device', d, 'show', [what]])); }
  async progress(scope) {
    const all = await this.cell.askMany(this.members(scope).map((d) => ['device', d, 'status', []]));
    return { of: all.length, same: all.filter((d) => d.same).length, not: all.filter((d) => !d.same).map((d) => d.id) };
  }
}

/** Input, a judgement if there is one, output. Rows are written when something changes, not when a value comes. */
class Rule extends Part {
  get m() { return this.cell.mem(`rule|${this.id}`, () => ({ def: null, status: 'quiet', hot: new Set() })); }
  def() { return (this.m.def ??= JSON.parse(this.run('SELECT def FROM rule WHERE id = ?', this.id)[0].def)); }
  async setup(def) {
    this.run('INSERT INTO rule (id, def, status) VALUES (?, ?, ?)', this.id, JSON.stringify(def), 'quiet');
    this.m.def = def;
    const w = def.when;
    if (w.stores) await this.cell.askMany(w.stores.map((s) => ['store', s, 'watch', [this.id, w]]));
    if (w.devices) await this.cell.ask('group', 'g', 'watch', w.devices, this.id, w.on);
    if (w.daily !== undefined) this.next();
  }
  next() { const day = Math.floor(sim.now / DAY) * DAY, at = day + this.def().when.daily; this.cell.due(`rule|${this.id}|clock`, at > sim.now ? at : at + DAY); }
  async clock() { await this.act(this.def().then, { why: 'the time came' }); this.next(); }
  log(what) { this.run('INSERT INTO run (rule, at, what) VALUES (?, ?, ?)', this.id, sim.now, what); }
  async signal(event, data) {
    const def = this.def(), who = data.device ?? data.store;
    if (event === 'over' || event === 'silent') {
      this.m.hot.add(who);
      if (this.m.status !== 'quiet') return;
      if (def.hold) { this.m.status = 'waiting'; this.m.data = data; this.cell.due(`rule|${this.id}|held`, sim.now + def.hold); return; }
      this.m.status = 'on'; await this.act(def.then, data);
    } else if (event === 'under' || event === 'back') {
      this.m.hot.delete(who);
      if (this.m.hot.size) return;
      const was = this.m.status;
      this.m.status = 'quiet';
      this.cell.due(`rule|${this.id}|held`, null);
      if (was === 'on' && def.after) await this.act(def.after, data);
    } else await this.act(def.then, data);
  }
  async held() { if (this.m.status === 'waiting') { this.m.status = 'on'; await this.act(this.def().then, this.m.data); } }
  async act(steps, data) {
    this.log(JSON.stringify(data));
    for (const s of steps) {
      if (s.notify) { count('notices'); sim.notes.push([sim.now, s.notify, data.device ?? data.store ?? '']); }
      if (s.command) await this.cell.ask('group', 'g', 'command', s.to, { name: s.command, args: s.args }, s.ttl);
      if (s.desire) await this.cell.ask('group', 'g', 'desire', s.to, s.desire);
    }
  }
}

/** Something put together from several stores, for screens. However often values come, it is sent at most once a gap. */
class Board extends Part {
  get m() { return this.cell.mem(`board|${this.id}`, () => ({ def: null, last: null, waiting: false })); }
  async setup(def) {
    this.run('INSERT INTO board (id, def) VALUES (?, ?)', this.id, JSON.stringify(def));
    this.m.def = def;
    await this.cell.askMany(def.stores.map((s) => ['store', s, 'board', [this.id]]));
  }
  touch() { if (!this.m.waiting) { this.m.waiting = true; this.cell.due(`board|${this.id}|draw`, sim.now + this.m.def.gap); } }
  async draw() {
    this.m.waiting = false;
    const def = this.m.def, all = await this.cell.askMany(def.stores.map((s) => ['store', s, 'value', [def.how]]));
    const list = def.total ? [['total', all.reduce((a, b) => a + (b.value ?? 0), 0)]] : all.sort((a, b) => b.value - a.value).map((a) => [a.id, a.value]);
    const text = JSON.stringify(list);
    if (text === this.m.last) return;
    this.m.last = text;
    await this.cell.ask('group', 'g', 'show', def.to, list);
  }
}
const PARTS = { device: Device, store: Store, group: Group, rule: Rule, board: Board };
