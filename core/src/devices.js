// Devices: who connected, the URL each has for itself, what it should be like (settings), what it should do once (Commands).
import { understood } from './controls.js';
import { Bad } from './data.js';
import { mint, urlOf } from './keys.js';
import { show } from './time.js';
const MINUTE = 60_000, DAY = 86_400_000, GUEST = 60 * MINUTE; // how long a device without an identifier is remembered after it was last heard
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export class Devices {
  #names = new Map(); #heard = new Map();
  constructor(h) { this.h = h; }
  forget() { this.#names.clear(); this.#heard.clear(); }
  id = (n) => (n ? `d${n}` : null);
  number(id) { const m = /^d(\d+)$/.exec(id ?? ''); return m ? Number(m[1]) : null; }
  name(n) {
    if (!n) return null;
    if (!this.#names.has(n)) { const d = this.h.one('SELECT name, identifier FROM device WHERE id = ?', n); this.#names.set(n, d ? d.name || d.identifier || this.id(n) : this.id(n)); }
    return this.#names.get(n);
  }
  tags = (n) => this.h.all('SELECT tag FROM tag WHERE device = ? ORDER BY tag', n).map((t) => t.tag);
  get(x) { // by its ID or its identifier
    const n = this.number(x), d = (n && this.h.one('SELECT * FROM device WHERE id = ?', n)) || this.h.one('SELECT * FROM device WHERE identifier = ?', String(x ?? ''));
    if (!d) throw new Bad('no such device', 404); return d;
  }
  /** Whom something is for: a device, { tag }, or "all" → numbers. */
  whom(to) {
    if (to === 'all') return this.h.all('SELECT id FROM device WHERE guest = 0 ORDER BY id').map((d) => d.id);
    if (plain(to) && typeof to.tag === 'string') return this.h.all('SELECT t.device AS id FROM tag t WHERE t.tag = ? ORDER BY t.device', to.tag).map((d) => d.id);
    return [this.get(to).id];
  }

  // ---- connecting ----
  async connect(origin, body, url) {
    if (!plain(body)) throw new Bad('not an object');
    const identifier = body.id === undefined || body.id === null || body.id === '' ? null : String(body.id), now = Date.now();
    const said = (v) => (v === undefined || v === null ? null : String(v).slice(0, 200)), model = said(body.model), version = said(body.version);
    const { token, hash } = await mint(await this.h.mark(), 'd'); // after this nothing is awaited: two that connect at once follow one another
    let d = identifier && this.h.one('SELECT * FROM device WHERE identifier = ?', identifier), made = false;
    if (!d) {
      if (identifier && this.h.setting('accept', true) === false) throw new Bad('not found', 404);
      d = this.h.one('INSERT INTO device (identifier, guest, model, version, created) VALUES (?, ?, ?, ?, ?) RETURNING *', identifier, identifier ? 0 : 1, model, version, now);
      made = Boolean(identifier);
    } else if (d.model !== model || d.version !== version) this.h.run('UPDATE device SET model = ?, version = ? WHERE id = ?', model, version, d.id);
    const had = this.h.one('SELECT hash, since FROM session WHERE device = ?', d.id), expires = now + (identifier ? this.h.setting('urlDays', 7) * DAY : GUEST);
    // Two with the same identifier keep cutting each other off: that shows as many connections in a short time.
    const since = had?.hash && now - (had.since ?? 0) < MINUTE ? had.since : now;
    this.h.run('INSERT INTO session (device, hash, expires, since, settings) VALUES (?, ?, ?, ?, ?) ON CONFLICT (device) DO UPDATE SET hash = excluded.hash, expires = excluded.expires, since = excluded.since', d.id, hash, expires, now, '{}');
    for (const ws of this.lines(d.id)) ws.close(4001, 'connected anew');
    if (had?.hash && since !== now) this.#rivals(d.id, now); else this.#quick.delete(d.id);
    this.heard(d.id, now, 0);
    if (!identifier) this.h.arm(expires);
    if (made) { this.h.tell({ devices: true }); this.h.automations.registered(d.id); }
    else this.h.tell({ device: this.id(d.id) });
    return { url: `${origin}/${urlOf(this.h.env, token)}`, expires: show(expires, this.h.zone), ...this.handed(d.id) };
  }
  #quick = new Map();
  #rivals(n, now) {
    const c = (this.#quick.get(n) ?? 0) + 1; this.#quick.set(n, c);
    if (c === 5) this.h.outside.notify({ device: n, say: ['rivals', this.name(n)] });
  }
  /** Who has this URL: the number of the device, or null. */
  owner(hash) {
    const s = this.h.one('SELECT device, expires FROM session WHERE hash = ?', hash);
    if (!s || s.expires <= Date.now()) return null;
    if (s.expires < Date.now() + GUEST / 2 && this.h.one('SELECT guest FROM device WHERE id = ?', s.device)?.guest) this.h.run('UPDATE session SET expires = ? WHERE device = ?', Date.now() + GUEST, s.device);
    return s.device;
  }
  lines = (n) => this.h.ctx.getWebSockets(`d${n}`).filter((w) => w.readyState === WebSocket.READY_STATE_OPEN);
  push(n, what) { const text = JSON.stringify(what); for (const ws of this.lines(n)) try { ws.send(text); } catch { /* it is going */ } }

  /** What is there for this device. */
  handed(n) {
    const now = Date.now(), s = this.h.one('SELECT settings FROM session WHERE device = ?', n), p = this.h.one('SELECT program FROM device WHERE id = ?', n)?.program;
    return { time: show(now, this.h.zone), settings: JSON.parse(s?.settings ?? '{}'), commands: this.h.all('SELECT * FROM command WHERE device = ? AND result IS NULL AND expires > ? ORDER BY id', n, now).map((c) => this.#written(c)), ...(p ? { program: JSON.parse(p) } : {}) };
  }
  #written = (c) => ({ id: c.id, name: c.name, args: JSON.parse(c.args), expires: show(c.expires, this.h.zone) });

  /** What a device says besides records: done, change, state, controls. */
  told(n, m) {
    if (!plain(m) || (m.done !== undefined && !Array.isArray(m.done)) || [m.change, m.state, m.controls].some((x) => x !== undefined && !plain(x))) throw new Bad('not understood');
    const now = Date.now();
    for (const r of m.done ?? []) {
      const c = this.h.one('UPDATE command SET result = ?, done = ? WHERE id = ? AND device = ? AND result IS NULL RETURNING id', r?.ok ? 'succeeded' : 'failed', now, Number(r?.id) || 0, n);
      if (c) this.h.tell({ device: this.id(n) });
    }
    if (m.state) {
      const text = JSON.stringify(m.state);
      if (this.h.one('SELECT state FROM session WHERE device = ?', n)?.state !== text) { this.h.run('UPDATE session SET state = ?, stateAt = ? WHERE device = ?', text, now, n); this.h.tell({ device: this.id(n) }); }
    }
    if (m.controls) this.h.controls.said(n, m.controls);
    if (m.change) this.set([n], m.change, { by: 'device' });
    this.heard(n, now, 0);
  }

  // ---- what it should be like, what it should do ----
  /** by: who wants it (a person's name, 'device', 'automation', 'api'); machine: not a person. null takes an item away. */
  set(list, items, { by, machine = false }) {
    if (!plain(items)) throw new Bad('the settings are not an object');
    if (machine) this.#hands(list, 'settings', Object.keys(items));
    let changed = 0;
    for (const n of list) {
      const was = JSON.parse(this.h.one('SELECT settings FROM session WHERE device = ?', n)?.settings ?? '{}'), now = { ...was };
      for (const [k, v] of Object.entries(items)) if (v === null) delete now[k]; else now[k] = v;
      if (JSON.stringify(now) === JSON.stringify(was)) { if (by === 'device') this.push(n, { settings: now }); continue; }
      this.h.run('INSERT INTO session (device, settings) VALUES (?, ?) ON CONFLICT (device) DO UPDATE SET settings = excluded.settings', n, JSON.stringify(now));
      this.push(n, { settings: now }); changed++;
      this.h.log(by, 'settings', { device: this.id(n), items });
      this.h.tell({ device: this.id(n) });
    }
    return changed;
  }
  command(list, { name, args = {}, timeout = 60 }, { by, machine = false }) {
    if (typeof name !== 'string' || !name) throw new Bad('a Command needs a name');
    if (!(Number(timeout) > 0)) throw new Bad('not a timeout');
    if (machine) this.#hands(list, 'commands', [name]);
    return list.map((n) => {
      const now = Date.now(), c = this.h.one('INSERT INTO command (device, name, args, created, expires, by) VALUES (?, ?, ?, ?, ?, ?) RETURNING *', n, name, JSON.stringify(args ?? {}), now, now + Number(timeout) * 1000, by);
      this.push(n, { commands: [this.#written(c)] }); this.h.tell({ device: this.id(n) });
      return c.id;
    });
  }
  /** "By hand only": neither an Automation, nor a program, nor an AI. */
  #hands(list, kind, names) {
    for (const n of list) { const m = JSON.parse(this.h.one('SELECT manual FROM device WHERE id = ?', n)?.manual ?? '{}')[kind] ?? []; const hit = names.find((x) => m.includes(x)); if (hit !== undefined) throw new Bad(`"${hit}" is moved by hand only`, 403); }
  }
  result = (c) => c.result ?? (c.expires <= Date.now() ? 'timed out' : null);
  commandView(id) { const c = this.h.one('SELECT * FROM command WHERE id = ?', Number(id) || 0); if (!c) throw new Bad('no such Command', 404); return { id: c.id, device: this.id(c.device), name: c.name, result: this.result(c) }; }
  program(list, program, by) {
    for (const n of list) {
      this.h.run('UPDATE device SET program = ? WHERE id = ?', program && JSON.stringify(program), n);
      if (program) this.push(n, { program });
      this.h.log(by, 'program', { device: this.id(n), version: program?.version ?? null }); this.h.tell({ device: this.id(n) });
    }
  }

  // ---- when it was last heard ----
  /** Something came. latest: the newest time among its records; if that is about now, the record itself says when it was heard, and nothing more is written. */
  heard(n, now, latest) {
    if (!n) return;
    this.h.automations.back(n);
    this.#heard.set(n, now);
    if (now - latest > MINUTE && now - (this.h.one('SELECT seen FROM device WHERE id = ?', n)?.seen ?? 0) > 10 * MINUTE) this.h.run('UPDATE device SET seen = ? WHERE id = ?', now, n);
  }
  lastHeard(n) {
    if (!this.#heard.has(n)) {
      const d = this.h.one('SELECT seen FROM device WHERE id = ?', n); let at = d?.seen ?? 0; const now = Date.now();
      for (const c of this.h.data.channels.values()) at = Math.max(at, this.h.data.last(c.id, n, now) ?? 0);
      this.#heard.set(n, at);
    }
    return this.#heard.get(n) || null;
  }

  // ---- for the screen and for programs ----
  brief(d) {
    const s = this.h.one('SELECT settings, state, stateAt, expires, hash FROM session WHERE device = ?', d.id);
    return { id: this.id(d.id), identifier: d.identifier, name: d.name, settings: JSON.parse(s?.settings ?? '{}'), state: s?.state ? JSON.parse(s.state) : null, connected: this.lines(d.id).length > 0,
      model: d.model, version: d.version, tags: this.tags(d.id), seen: this.lastHeard(d.id), controls: this.h.controls.of(d) };
  }
  list = () => this.h.all('SELECT * FROM device WHERE guest = 0 OR id IN (SELECT device FROM session WHERE expires > ?) ORDER BY id', Date.now()).map((d) => ({ ...this.brief(d), ...(d.guest ? { guest: true } : {}) }));
  full(d) {
    const s = this.h.one('SELECT stateAt, expires, hash FROM session WHERE device = ?', d.id);
    return { ...this.brief(d), controls: this.h.controls.of(d, true), guest: Boolean(d.guest), created: d.created, stateAt: s?.stateAt ?? null, url: s?.hash ? { expires: s.expires } : null, manual: { settings: [], commands: [], ...JSON.parse(d.manual ?? '{}') }, program: d.program ? JSON.parse(d.program) : null,
      channels: [...this.h.data.channels.values()].filter((c) => this.h.data.last(c.id, d.id) !== null).map((c) => c.name),
      commands: this.h.all('SELECT * FROM command WHERE device = ? ORDER BY id DESC LIMIT 20', d.id).map((c) => ({ id: c.id, name: c.name, args: JSON.parse(c.args), by: c.by, created: c.created, expires: c.expires, left: Math.max(0, c.expires - Date.now()), result: this.result(c) })) };
  }
  /** Gives tags and takes them away. Returns how many devices it changed something for. */
  tag(list, { add = [], remove = [] }, by) {
    let changed = 0;
    for (const n of list) { const was = this.tags(n), now = [...new Set([...was.filter((x) => !remove.includes(x)), ...add.map((x) => x.trim())])]; if (now.length !== was.length || now.some((x) => !was.includes(x))) { this.change(this.get(this.id(n)), { tags: now }, by); changed++; } }
    return changed;
  }
  change(d, { name, identifier, tags, manual, controls }, by) {
    if (controls !== undefined) this.h.run('UPDATE device SET panel = ? WHERE id = ?', JSON.stringify(understood(controls, true)), d.id);
    if (identifier !== undefined) {
      if (typeof identifier !== 'string' || !identifier) throw new Bad('an identifier is a text');
      const other = this.h.one('SELECT id FROM device WHERE identifier = ? AND id != ?', identifier, d.id);
      if (other) throw new Bad(`${this.name(other.id)} (${this.id(other.id)}) has this identifier already: delete that device first, or give it another one`, 409);
      this.h.run('UPDATE device SET identifier = ?, guest = 0 WHERE id = ?', identifier, d.id);
      if (identifier !== d.identifier) this.revoke(d.id); // the old one is not this device any more
    }
    if (name !== undefined) this.h.run('UPDATE device SET name = ? WHERE id = ?', String(name ?? '').trim() || null, d.id);
    if (manual !== undefined) this.h.run('UPDATE device SET manual = ? WHERE id = ?', JSON.stringify(manual), d.id);
    if (tags !== undefined) { this.h.run('DELETE FROM tag WHERE device = ?', d.id); for (const t of new Set(tags.map((x) => String(x).trim()).filter(Boolean))) this.h.run('INSERT INTO tag (device, tag) VALUES (?, ?)', d.id, t); }
    this.#names.delete(d.id); this.h.log(by, 'device', { device: this.id(d.id) }); this.h.tell({ devices: true });
  }
  add({ identifier, name }, by) { // registered beforehand
    if (typeof identifier !== 'string' || !identifier) throw new Bad('an identifier is a text');
    if (this.h.one('SELECT 1 FROM device WHERE identifier = ?', identifier)) throw new Bad('there is such a device already', 409);
    const d = this.h.one('INSERT INTO device (identifier, name, guest, created) VALUES (?, ?, 0, ?) RETURNING id', identifier, name || null, Date.now());
    this.h.log(by, 'device added', { device: this.id(d.id) }); this.h.tell({ devices: true }); this.h.automations.registered(d.id);
    return { id: this.id(d.id) };
  }
  revoke(n) { this.h.run('UPDATE session SET hash = NULL, expires = NULL WHERE device = ?', n); for (const ws of this.lines(n)) ws.close(4002, 'revoked'); this.h.tell({ device: this.id(n) }); }
  /** The identifier gets a new ID. What was kept stays with the device as it was. */
  reset(d, by) {
    if (!d.identifier) throw new Bad('it has no identifier');
    this.h.run('UPDATE device SET identifier = NULL WHERE id = ?', d.id); this.revoke(d.id); this.#names.delete(d.id);
    return this.add({ identifier: d.identifier }, by);
  }
  remove(d, by) { // its records stay
    this.revoke(d.id);
    for (const t of ['session', 'tag', 'command', 'waiting']) this.h.run(`DELETE FROM ${t} WHERE device = ?`, d.id);
    this.h.run('DELETE FROM device WHERE id = ?', d.id); this.#names.delete(d.id); this.h.automations.forget();
    if (by) this.h.log(by, 'device removed', { device: this.id(d.id) }); this.h.tell({ devices: true });
  }
  /** Devices without an identifier go when their time is over. Returns when to look again. */
  tidy(now) {
    let again = Infinity;
    for (const d of this.h.all('SELECT d.*, s.expires FROM device d LEFT JOIN session s ON s.device = d.id WHERE d.guest = 1')) {
      if (this.lines(d.id).length) again = Math.min(again, now + GUEST); else if ((d.expires ?? 0) <= now) this.remove(d); else again = Math.min(again, d.expires);
    }
    return again;
  }
}
