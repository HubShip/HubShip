// What runs by itself. One shape: a trigger, a check (may be left out), and actions.
//   { name, when, if, then: [ … ] }
// Two kinds of trigger: something happened (a record arrived, it is 7:00): every time. Something is so (it is hot, the door stands
// open, a device does not come any more): once when it begins, and once when it is over, as an alert does.
//   read  (may be left out) values looked at before the check, each with a name that the check and the actions can use like a field:
//         [{ name, channel, field, of?, within? (minutes) | period?: 'today'|'yesterday'|'hour', how }]   [{ name, setting | state, of?, how }]   (state: what the device reported)
//         how: 'last'|'max'|'min'|'avg'|'sum'|'count'
//   when  { on: 'record', channel, of? }    a record arrived (of: only from these devices: an ID, { tag })
//         { on: 'state', channel, of? }   the records say that it is so: "if" is when it begins, "until" when it is over
//         { on: 'time', every: 'day'|'hour'|'month', at: '07:00', days?, date? }   date: which day of the month
//         { on: 'mail', to?, from?: [address or domain] }   a mail came; its fields: from, name, subject, text
//           to: '+power' (hubship+power@…), or a whole address that a rule at Cloudflare gives to this Worker; left out: any
//         { on: 'webhook' }   { on: 'registered' }   { on: 'stopped', minutes, of? }
//         { on: 'log', category?, of?, silent?, within? }   a log has ended: the device said so, or its line was cut. Once for each log
//           silent, within (minutes): one that nobody ends is taken as ended when no data came for that long, or that long after it began; it is still added to
//           its fields: how ('ended' | 'cut' | 'silent' | 'late'), result, title, note, category, rows, last (the last index)
//   if    { all: [{ field, op, value }], between?: ['18:00', '06:00'], days?: [1, 2, …], for?: minutes, none?: minutes }
//         for, none: with "state" only. It has to stay so for this long; no record came for this long.
//   until { all: [ … ] } (may be left out) with "state" only: when it is over, if that is not simply the opposite: begins above 30, over below 28
//   then  { do: 'set', to, items }  { do: 'command', to, name, args, timeout }  { do: 'notify', text, to?, every?, of? }   to: a destination by its number (left out: it is listed in the console, and nobody is told)
//         { do: 'call', url, method?, headers?, body? }  { do: 'write', channel, data }
//         { do: 'sum', channel, every, fields?, how?, into }  { do: 'delete', channel, days }
//         { do: 'tag', to, add?, remove? }   every (minutes) also goes with a Command and a call: not again within that time
//         call: into?, keep?: the answer (JSON) becomes a record in that channel; keep: { field: 'path.in.the.answer' }
//         sum: by?: 'all' | { tags: [ … ] }: one record for all devices together, or one with a field for each tag
//   back  [ … ] (may be left out) with "state" and "stopped": actions for when it is over
//         to: 'it' (the device it began with), an ID, { tag }, 'all'.  { opposite: true } as a value turns it over.
import { Bad, together } from './data.js';
import { among } from './mail.js';
import { fits, OPS } from './rules.js';
import * as clock from './time.js';
const MINUTE = 60_000, OLD = 10 * MINUTE; // a record older than this moves nothing any more
const DEEP = 10; // records written by an Automation may start others; a circle is stopped here
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const CLOCK = /^([01]?\d|2[0-3]):[0-5]\d$/;

export class Automations {
  #all = null; #waiting = null;
  constructor(h) { this.h = h; }
  forget() { this.#all = null; this.#waiting = null; }
  get all() { return (this.#all ??= this.h.all('SELECT * FROM automation ORDER BY id').map((a) => ({ ...a, def: JSON.parse(a.def) }))); }
  #on = (kind) => this.all.filter((a) => a.active && a.def.when.on === kind);
  /** Conditions that are on their way, and devices that have been told of as stopped. Read once, then kept in step. */
  get waiting() { return (this.#waiting ??= new Map(this.h.all('SELECT * FROM waiting').map((w) => [`${w.automation} ${w.device}`, w]))); }
  #wait(a, device, due, fired, what) {
    this.h.run('INSERT INTO waiting (automation, device, due, fired, what) VALUES (?, ?, ?, ?, ?) ON CONFLICT (automation, device) DO UPDATE SET due = excluded.due, fired = excluded.fired, what = excluded.what', a.id, device, due, fired ? 1 : 0, JSON.stringify(what ?? null));
    this.waiting.set(`${a.id} ${device}`, { automation: a.id, device, due, fired: fired ? 1 : 0, what: JSON.stringify(what ?? null) });
    if (!fired) this.h.arm(due);
  }
  #unwait(a, device) { if (this.waiting.delete(`${a.id} ${device}`)) this.h.run('DELETE FROM waiting WHERE automation = ? AND device = ?', a.id, device); }
  #covers(of, device) { return !of || of === 'all' || (device > 0 && (plain(of) ? this.h.devices.tags(device).includes(of.tag) : this.h.devices.number(of) === device)); }

  // ---- triggers ----
  arrived(rec, depth) {
    for (const a of this.all) {
      if (!a.active || !['record', 'state'].includes(a.def.when.on)) continue;
      if (a.def.when.channel !== rec.channel || !this.#covers(a.def.when.of, rec.device)) continue;
      if (rec.again) continue; // the same record once more
      if (rec.time < Date.now() - OLD) { this.#history(a, rec.device, 'old', { time: rec.time }); continue; }
      if (depth >= DEEP) { this.#history(a, rec.device, 'circle', {}); continue; }
      this.#checked(a, { device: rec.device, channel: rec.channel, time: rec.time, data: rec.data, depth });
    }
  }
  registered(device) { for (const a of this.#on('registered')) this.#checked(a, { device, data: {}, time: Date.now(), depth: 0 }); this.h.arm(Date.now() + MINUTE); }
  webhook(id, data) {
    const a = this.all.find((x) => x.id === id && x.def.when.on === 'webhook'); if (!a || !a.active) return false;
    this.#checked(a, { device: 0, data: plain(data) ? data : { value: data }, time: Date.now(), depth: 0 }); return true;
  }
  /** Every Automation that waits for mail to this address, from this sender. False when there is none. */
  mail(to, m) {
    const [, local, tag, at] = /^([^+]*)(\+.*)?(@[^@]*)$/.exec(to.toLowerCase()) ?? [], { proven, ...data } = m; let taken = false;
    for (const a of this.#on('mail').filter(({ def: { when: w } }) => !w.to || w.to === tag || w.to === local + at)) {
      const { from } = a.def.when; if (from && !(proven && among(from, m.from))) { this.#history(a, 0, 'refused', { from: m.from, proven }); continue; }
      this.#checked(a, { device: 0, data, time: Date.now(), depth: 0 }); taken = true;
    }
    return taken;
  }
  /** Addresses for mail, kept as an Automation names them in "to". */
  #whole = (to) => (to?.startsWith('+') ? this.h.setting('mail')?.replace('@', to + '@') : to ?? this.h.setting('mail')) ?? null;
  inboxes = () => (this.h.setting('inboxes') ?? []).map((to) => ({ to, kind: to.startsWith('+') ? 'sub' : 'own', address: this.#whole(to), used: this.all.filter((a) => a.def.when.on === 'mail' && a.def.when.to === to).map((a) => a.name) }));
  /** What is given: a word for a subaddress ('+' alone: one that nobody guesses), or a whole address. */
  inbox(given) {
    let to = String(given ?? '').trim().toLowerCase(); const me = this.h.setting('mail'), [name, at] = me?.split('@') ?? [];
    if (me && to.startsWith(name + '+') && to.endsWith('@' + at)) to = to.slice(name.length, -at.length - 1);
    if (to === '+') to += [...crypto.getRandomValues(new Uint8Array(10))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
    if (to === me) throw new Bad('this is the address of this HubShip itself: it needs not be added');
    if (to.startsWith('+') ? !/^\+[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(to) : !/^[^\s@+]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(to)) throw new Bad('an address like power@example.com, or + and a word of letters, digits and -');
    const l = this.h.setting('inboxes') ?? []; if (!l.includes(to)) this.h.set('inboxes', [...l, to]); return to;
  }
  dropInbox(to) {
    const x = this.inboxes().find((i) => i.to === to); if (!x) throw new Bad('no such address', 404); if (x.used.length) throw new Bad(`it is used by: ${x.used.join(', ')}`, 409);
    this.h.set('inboxes', this.h.setting('inboxes').filter((i) => i !== to));
  }
  // ---- the logs (logs.js). In "waiting" a log stands with its number below 0, where others have a device ----
  #about = ({ def: { when: w } }, l) => (!w.category || w.category === l.category) && this.#covers(w.of, l.device);
  #told = (a, l) => Boolean(l.told?.split(',').includes(String(a.id)));
  #ofLog(a, l, how) { return this.#checked(a, { device: l.device, time: Date.now(), depth: 0, data: { how, result: l.result ?? '', title: l.title ?? clock.show(l.started, this.h.zone).slice(0, 16).replace('T', ' '), note: l.note ?? '', category: l.category, rows: l.rows, last: l.upto } }); }
  /** It is being written. That is noted once; when the last piece came is looked at only when the time has come. */
  logging(l) {
    for (const a of this.#on('log')) {
      const { silent, within } = a.def.when; if (!(silent || within) || this.waiting.has(`${a.id} ${-l.id}`) || this.#told(a, l) || !this.#about(a, l)) continue;
      const now = Date.now(), end = within ? l.started + within * MINUTE : Infinity, late = end <= now, due = Math.min(silent ? now + silent * MINUTE : Infinity, late ? Infinity : end);
      if (due < Infinity) this.#wait(a, -l.id, due, false, { late });
    }
  }
  logged(l, how) { for (const a of this.#on('log')) { this.#unwait(a, -l.id); if (!this.#told(a, l) && this.#about(a, l)) this.#ofLog(a, l, how); } }
  /** One that nobody ended so far: is it time? Returns when to look again. */
  #open(a, w, now) {
    const l = this.h.logs.now(-w.device), { silent, within } = a.def.when; if (!l || l.ended !== null) { this.#unwait(a, w.device); return Infinity; }
    const quiet = silent ? l.at + silent * MINUTE : Infinity, late = within && !JSON.parse(w.what)?.late ? l.started + within * MINUTE : Infinity; if (Math.min(quiet, late) > now) return Math.min(quiet, late);
    this.#unwait(a, w.device); if (this.#ofLog(a, l, late <= now ? 'late' : 'silent')) { this.h.logs.told(l.id, a.id); return Infinity; }
    if (late <= now && silent) { this.#wait(a, w.device, quiet, false, { late: true }); return quiet; } // the check did not fit: the other one is still to come
    return Infinity;
  }
  /** A device had stopped coming, and here it is again: the next time counts anew. */
  back(device) { for (const a of this.#on('stopped')) { const w = this.waiting.get(`${a.id} ${device}`); if (w?.fired) { this.#unwait(a, device); this.h.arm(Date.now() + a.def.when.minutes * MINUTE); if (!JSON.parse(w.what)?.mute) this.#go(a, { device, data: {}, time: Date.now(), depth: 0, read: this.#look(a) }, 'back'); } } }

  /** The values an Automation looks at before its check. */
  #look(a) {
    return Object.fromEntries((a.def.read ?? []).map((r) => { let v; try { v = r.channel ? this.h.data.look(r)
      : together((this.h.devices.whom(r.of ?? 'all')).map((n) => [0, JSON.parse(this.h.one('SELECT settings, state FROM session WHERE device = ?', n)?.[r.state ? 'state' : 'settings'] ?? '{}')[r.state ?? r.setting]]).filter((x) => x[1] !== undefined), r.how ?? 'last'); } catch (e) { if (!e.status) throw e; } return [r.name, v]; })); // a device that is gone: no value
  }
  /** When the check looks only at such values, it is about all of them together: then it counts once, not once for each device. */
  #once(a) { const l = a.def.if?.all ?? [], names = (a.def.read ?? []).map((r) => r.name); return l.length > 0 && l.every((x) => names.includes(x.field)); }

  #checked(a, now) {
    now = { ...now, read: this.#look(a) };
    if (a.def.when.on === 'state') return a.def.if.none ? this.#silence(a, now) : this.#state(a, now);
    const why = this.#why(a.def.if ?? {}, now); if (why) return this.#history(a, now.device, 'check', why);
    this.#go(a, now); return true;
  }
  /** Is it so? It begins when "if" fits and is over when "until" fits (left out: when "if" does not fit any more). In between nothing is done. */
  #state(a, now) {
    const c = a.def.if, key = this.#once(a) ? 0 : now.device, w = this.waiting.get(`${a.id} ${key}`), why = this.#why({ all: c.all }, now);
    if (w?.fired) {
      if (!(a.def.until ? !this.#why({ all: a.def.until.all }, now) : why_(why))) return this.#history(a, now.device, 'still', {});
      this.#unwait(a, key); return this.#go(a, now, 'back');
    }
    if (why) { if (w && why_(why)) this.#unwait(a, key); return this.#history(a, now.device, 'check', why); }
    if (w) return; // on its way already
    if (c.for) { this.#wait(a, key, now.time + c.for * MINUTE, false, now); return this.#history(a, now.device, 'waiting', { minutes: c.for }); }
    const hours = this.#why({ days: c.days, between: c.between }, now); // it may begin at any hour: it is told when the hours come, if it is still so then
    if (hours) { this.#wait(a, key, this.#fitting(c, Date.now()), false, now); return this.#history(a, now.device, 'check', hours); }
    this.#wait(a, key, now.time, true, now); this.#go(a, now);
  }
  /** Nothing came for that long. */
  #silence(a, now) {
    const c = a.def.if, why = this.#why({ all: c.all }, now); let w = this.waiting.get(`${a.id} ${now.device}`);
    if (w?.fired) { this.#unwait(a, now.device); this.#go(a, now, 'back'); w = null; }
    if (!why && (!w || c.all?.length)) this.#wait(a, now.device, now.time + c.none * MINUTE, false, now);
  }
  /** null when the check fits, else what did not. */
  #why(c, { data, read = {} }, now = Date.now()) {
    for (const x of c.all ?? []) { const v = x.field in read ? read[x.field] : at(data, x.field); if (!fits(v, x)) return { field: x.field, value: v ?? null, op: x.op, wanted: x.value }; }
    return clock.within(c, now, this.h.zone);
  }

  /** The next moment at which the days and hours of a check fit. */
  #fitting({ days, between }, now) {
    for (let i = 0, t = now; i < 20; i++) { t = Math.min(clock.next({ at: '00:00' }, t, this.h.zone), between ? clock.next({ at: between[0] }, t, this.h.zone) : Infinity); if (!this.#why({ days, between }, {}, t)) return t; }
    return now + 86_400_000;
  }

  /** What is due now. Returns when to look again. */
  tick(now) {
    let again = Infinity;
    for (const a of this.#on('time')) {
      if (a.next === null) { a.next = clock.next(a.def.when, now, this.h.zone); this.h.run('UPDATE automation SET next = ? WHERE id = ?', a.next, a.id); }
      if (a.next <= now) { const due = a.next; a.next = clock.next(a.def.when, now, this.h.zone); this.h.run('UPDATE automation SET next = ? WHERE id = ?', a.next, a.id); this.#checked(a, { device: 0, data: {}, time: due, depth: 0 }); }
      again = Math.min(again, a.next);
    }
    for (const w of [...this.waiting.values()]) {
      const a = this.all.find((x) => x.id === w.automation); if (!a) { this.h.run('DELETE FROM waiting WHERE automation = ?', w.automation); this.waiting.delete(`${w.automation} ${w.device}`); continue; }
      if (a.def.when.on === 'log') { again = Math.min(again, this.#open(a, w, now)); continue; }
      if (w.fired || a.def.when.on === 'stopped') continue;
      const c = a.def.if ?? {}, what = { ...JSON.parse(w.what) }; let due = w.due;
      if (c.none && !c.all?.length) { const ch = this.h.data.channels.get(what.channel), last = ch && this.h.data.last(ch.id, w.device); if (last) due = Math.max(due, last + c.none * MINUTE); }
      if (due > now) { again = Math.min(again, due); continue; }
      if (a.def.read) { // others may have changed meanwhile, or become too old
        what.read = this.#look(a); const not = this.#why({ all: c.all }, what);
        if (not) { this.#unwait(a, w.device); this.#history(a, what.device, 'check', not); continue; }
      }
      const why = this.#why({ days: c.days, between: c.between }, what);
      if (why) { const then = this.#fitting(c, now); this.#wait(a, w.device, then, false, what); this.#history(a, what.device, 'check', why); again = Math.min(again, then); continue; } // still so when the hours come: then
      this.#wait(a, w.device, due, true, what); // once, until it is over
      this.#go(a, what);
    }
    for (const a of this.#on('stopped')) for (const { id } of this.h.all('SELECT id FROM device WHERE guest = 0')) {
      if (!this.#covers(a.def.when.of, id) || this.waiting.get(`${a.id} ${id}`)?.fired) continue;
      const last = this.h.devices.lastHeard(id); if (!last) continue; // it never came: nothing stopped
      const due = last + a.def.when.minutes * MINUTE;
      if (due > now) { again = Math.min(again, due); continue; }
      const what = { device: id, data: {}, time: last, depth: 0 };
      this.#wait(a, id, due, true, what); if (!this.#checked(a, what)) this.#wait(a, id, due, true, { ...what, mute: true }); // what was not begun is not over either
    }
    return again;
  }

  // ---- actions ----
  /** part: 'then' when it begins, 'back' when it is over. */
  #go(a, now, part = 'then') {
    const did = []; let moved = false;
    (a.def[part] ?? []).forEach((x, i) => { // one that fails does not hold up the next
      try { const r = this.#act(a, x, part === 'back' ? `b${i}` : i, now); did.push({ do: x.do, ...r }); if (!r.same && !r.quiet) moved = true; } catch (e) { did.push({ do: x.do, error: e.message }); moved = true; if (!e.status) console.error('automation', e.stack); }
    });
    this.#history(a, now.device, did.some((d) => d.error) ? 'failed' : part === 'back' ? 'back' : moved ? 'ran' : 'same', { did, ...(a.def.when.on === 'mail' ? { from: now.data.from, subject: now.data.subject } : Object.keys(now.data).length ? { data: now.data } : {}), ...(a.def.read ? { read: now.read } : {}) });
  }
  #to(x, now) { if (x.to === undefined || x.to === 'it') { if (!now.device) throw new Bad('there is no device it began with: say which one'); return [now.device]; } return this.h.devices.whom(x.to); }
  #act(a, x, i, now) {
    const by = `automation:${a.name}`, fill = (v) => this.value(v, now);
    if (x.every && x.do !== 'sum') { // not again within that time
      const k = `told ${a.id} ${i} ${this.#once(a) ? 0 : now.device}`;
      if (Date.now() - this.h.setting(k, 0) < x.every * MINUTE) return { quiet: true };
      this.h.set(k, Date.now());
    }
    if (x.do === 'tag') return { devices: this.h.devices.tag(this.#to(x, now), x, by) };
    if (x.do === 'set') {
      const list = this.#to(x, now); let changed = 0;
      for (const n of list) {
        const is = JSON.parse(this.h.one('SELECT settings FROM session WHERE device = ?', n)?.settings ?? '{}');
        changed += this.h.devices.set([n], Object.fromEntries(Object.entries(x.items).map(([k, v]) => [k, plain(v) && v.opposite ? turned(is[k]) : typeof v === 'string' ? fill(v) : v])), { by, machine: true });
      }
      return changed ? { devices: changed } : { same: true };
    }
    if (x.do === 'command') return { devices: this.h.devices.command(this.#to(x, now), { ...x, args: deep(x.args ?? {}, fill) }, { by, machine: true }).length };
    if (x.do === 'write') { this.h.data.take(x.channel, now.device, deep(x.data, fill), { depth: now.depth + 1 }); return { channel: x.channel }; }
    if (x.do === 'sum') return { channel: x.into, records: this.h.data.sum(x, now.time, now.depth + 1) };
    if (x.do === 'report') { const { do: _, ...def } = x; this.h.data.channel(x.channel); this.h.jobs.add('report', { ...def, automation: a.id, name: a.name, at: now.time }); return { channel: x.channel }; }
    if (x.do === 'delete') { const c = this.h.data.channel(x.channel); this.h.jobs.add('clear', { channel: c.id, before: clock.dayStart(Date.now(), this.h.zone) - x.days * 86_400_000 }); return { channel: x.channel }; }
    if (x.do === 'notify') {
      const more = x.of?.channel ? this.h.data.over(x.of.channel, x.of.hours ?? 24) : {};
      this.h.outside.notify({ title: a.name, text: this.fill(x.text, { ...now, data: { ...now.data, ...more } }), device: now.device, to: x.to });
      return {};
    }
    if (x.do === 'call') { this.h.jobs.add('call', { automation: a.id, device: now.device, key: crypto.randomUUID(), url: x.url, method: x.method ?? 'POST', headers: x.headers, body: deep(x.body, fill), into: x.into, keep: x.keep, depth: now.depth }); return { host: new URL(x.url).host }; }
    throw new Bad('not an action');
  }
  /** "{temp}" and nothing else is the value itself: a number stays a number. */
  value(text, now) { const k = /^\{([^{}"\s]+)\}$/.exec(text)?.[1], v = k && (k in (now.read ?? {}) ? now.read[k] : at(now.data, k)); if (v === undefined && k in (now.read ?? {})) throw new Bad(`${k}: there is no value`); return ['number', 'boolean'].includes(typeof v) ? v : this.fill(text, now); }
  /** {temp}, {device}, {time}, {channel}: what it began with. A name that is not there stays as it is written. */
  fill(text, { device, channel, time, data, read = {} }) {
    return String(text).replace(/\{([^{}"\s]+)\}/g, (all, k) => {
      const v = k in read ? read[k] ?? '–' : k in data ? data[k] : ['device', 'デバイス'].includes(k) ? this.h.devices.name(device) ?? '–' : k === 'channel' ? channel : k === 'time' ? clock.show(time, this.h.zone).slice(0, 16).replace('T', ' ') : at(data, k);
      return v === undefined ? all : (typeof v === 'object' ? JSON.stringify(v) : String(v)).replaceAll('{secret.', '{secret '); // a value never asks for a secret
    });
  }

  // ---- history ----
  /** What happened. The same nothing over and over ("the check did not fit") stays one line, brought up to date now and then. */
  #last = new Map();
  #history(a, device, what, detail) {
    const now = Date.now(), last = this.#last.get(a.id) ?? this.h.one('SELECT id, at, what FROM run WHERE automation = ? ORDER BY id DESC LIMIT 1', a.id);
    if (['check', 'same', 'still', 'old', 'refused'].includes(what) && last?.what === what) {
      if (now - last.at < OLD) { this.#last.set(a.id, last); return; }
      this.h.run('UPDATE run SET at = ?, device = ?, detail = ? WHERE id = ?', now, device, JSON.stringify(detail), last.id); this.#last.set(a.id, { ...last, at: now });
    } else { const { id } = this.h.one('INSERT INTO run (automation, at, device, what, detail) VALUES (?, ?, ?, ?, ?) RETURNING id', a.id, now, device, what, JSON.stringify(detail)); this.#last.set(a.id, { id, at: now, what }); }
    this.h.tell({ automation: a.id, ...(['state', 'stopped'].includes(a.def.when.on) && !['check', 'same'].includes(what) ? { going: true } : {}) });
  }
  /** How a call to the outside ended; it is known only later. */
  called(id, device, ended, { into, keep, depth } = {}) {
    const a = this.all.find((x) => x.id === id); if (!a) return;
    if (into && !ended.error) { // the answer becomes a record: others can begin with it, or read it
      const { answer } = ended, data = keep ? plain(answer) || Array.isArray(answer) ? Object.fromEntries(Object.entries(keep).map(([k, p]) => [k, at(answer, p)]).filter(([, v]) => v !== undefined)) : {} : plain(answer) ? answer : {};
      if (Object.keys(data).length) this.h.data.take(into, device, data, { depth: depth + 1 }); else ended = { ...ended, error: 'the answer had nothing that could be kept' };
    }
    delete ended.answer;
    if ('file' in ended) return this.#history(a, device, ended.error ? 'failed' : 'filed', { did: [{ do: 'report', ...ended }] });
    const k = `told ${a.id} call ${ended.host}`; // given up: told once, until it works again
    if (!ended.error) { if (this.h.setting(k)) this.h.set(k, false); } else if (!this.h.setting(k)) { this.h.set(k, true); this.h.outside.notify({ device, say: ['callFailed', a.name, ended.host, ended.error] }); }
    this.#history(a, device, ended.error ? 'failed' : 'called', { did: [{ do: 'call', ...ended }] });
  }
  runs = (id) => this.h.all('SELECT * FROM run WHERE automation = ? ORDER BY id DESC LIMIT 100', id).map((r) => ({ id: r.id, at: r.at, device: this.h.devices.name(r.device), what: r.what, ...JSON.parse(r.detail) }));

  // ---- for the screen ----
  /** Which Automations look at the fields of a channel: { field: [names] }. */
  uses(channel) {
    const out = {}; for (const { name, def } of this.all) {
      const { when: w, read = [], if: c, until } = def, acts = [...def.then, ...(def.back ?? [])], begins = ['record', 'state'].includes(w.on) && w.channel === channel, said = (x) => [...JSON.stringify(x).matchAll(/\{([^{}"\s]+)\}/g)].map((m) => m[1]);
      const l = [...(begins ? [...(c?.all ?? []), ...(until?.all ?? [])].map((x) => x.field) : []), ...(begins ? acts.flatMap(said) : []), ...read.filter((r) => r.channel === channel).map((r) => r.field),
        ...acts.flatMap((x) => (['sum', 'report'].includes(x.do) && x.channel === channel ? (x.fields?.length ? x.fields : [...this.h.data.fields(this.h.data.channel(channel)).keys()]) : x.do === 'notify' && x.of?.channel === channel ? said(x.text).map((k) => k.replace(/\.(last|min|max|avg)$/, '')) : []))];
      for (const f of new Set(l)) (out[f] ??= []).push(name);
    }
    return out;
  }
  get(id) { const a = this.all.find((x) => x.id === Number(id)); if (!a) throw new Bad('no such Automation', 404); return a; }
  /** What is so at this moment: of which devices, and since when. */
  #going = (a) => [...this.waiting.values()].filter((w) => w.automation === a.id && w.fired).map((w) => [w.device, JSON.parse(w.what)]).filter(([, x]) => !x?.mute).map(([n, x]) => ({ device: this.h.devices.name(n), key: n, since: x?.time, ...(x?.taken ? { taken: x.taken } : {}) }));
  /** All alerts that are on; of: only those of these Automations. */
  going = (of) => this.all.filter((a) => !of?.length || of.includes(a.id)).flatMap((a) => this.#going(a).map((g) => ({ id: a.id, name: a.name, ...g })));
  /** Somebody looks after it (or does not any more). It is a mark for the others, and goes when it is over. */
  take(id, key, on, by) {
    const a = this.get(id), w = this.waiting.get(`${a.id} ${Number(key)}`); if (!w?.fired) throw new Bad('this alert is over', 404);
    const { taken, ...what } = JSON.parse(w.what) ?? {}; this.#wait(a, w.device, w.due, true, on ? { ...what, taken: { at: Date.now(), who: by ?? null } } : what); this.#history(a, w.device, on ? 'taken' : 'left', { who: by ?? null }); this.h.tell({ going: true });
  }
  view = (a) => ({ id: a.id, name: a.name, on: Boolean(a.active), ...a.def, ...(['state', 'stopped'].includes(a.def.when.on) ? { going: this.#going(a) } : {}), next: a.active ? a.next : null, ...(a.def.when.on === 'webhook' ? { url: this.h.urls.of('w', a.id) } : {}), ...(a.def.when.on === 'mail' ? { address: this.#whole(a.def.when.to) } : {}), last: this.h.one('SELECT at, what FROM run WHERE automation = ? ORDER BY id DESC LIMIT 1', a.id) });
  list = () => this.all.map(this.view);
  async save(id, body, by) {
    const def = this.check(body), name = String(body.name ?? '').trim(); if (!name) throw new Bad('an Automation needs a name');
    if (def.when.on === 'mail' && def.when.to) def.when.to = this.inbox(def.when.to);
    if (id) { const a = this.get(id); this.h.run('UPDATE automation SET name = ?, def = ?, next = NULL WHERE id = ?', name, JSON.stringify(def), a.id); const about = (d) => JSON.stringify([d.when, d.read, d.if, d.until]); if (about(def) !== about(a.def)) this.h.run('DELETE FROM waiting WHERE automation = ?', a.id); } // only the actions changed: what is so stays so, and is not told once more
    else id = this.h.one('INSERT INTO automation (name, active, def, created) VALUES (?, 1, ?, ?) RETURNING id', name, JSON.stringify(def), Date.now()).id;
    if (def.when.on === 'webhook' && !this.h.urls.of('w', id)) await this.h.urls.make('w', { ref: id });
    if (def.when.on !== 'webhook') this.h.urls.drop('w', id);
    this.forget(); this.h.log(by, 'automation', { name }); this.h.arm(Date.now()); this.h.tell({ automations: true });
    return { id: Number(id) };
  }
  active(id, on, by) { const a = this.get(id); this.h.run('UPDATE automation SET active = ?, next = NULL WHERE id = ?', on ? 1 : 0, a.id); this.h.run('DELETE FROM waiting WHERE automation = ?', a.id); this.forget(); this.h.log(by, on ? 'automation on' : 'automation off', { name: a.name }); this.h.arm(Date.now()); this.h.tell({ automations: true }); }
  remove(id, by) { const a = this.get(id); for (const t of ['waiting', 'run']) this.h.run(`DELETE FROM ${t} WHERE automation = ?`, a.id); this.h.run('DELETE FROM automation WHERE id = ?', a.id); this.h.run('DELETE FROM setting WHERE key LIKE ?', `told ${a.id} %`); this.h.urls.drop('w', a.id); this.forget(); this.h.log(by, 'automation removed', { name: a.name }); this.h.tell({ automations: true }); }
  /** Runs its actions now, once, with the newest record there is. */
  now(id) {
    const a = this.get(id), w = a.def.when, log = w.on === 'log' && this.h.logs.now(this.h.logs.newest(w.category) ?? 0); if (log) { this.#ofLog({ ...a, def: { ...a.def, if: undefined } }, log, 'ended'); return this.runs(a.id)[0]; }
    const rec = ['record', 'state'].includes(w.on) ? this.h.data.lastRecord(w.channel, this.h.devices.number(w.of)) : null, some = this.h.one('SELECT id FROM device WHERE guest = 0 ORDER BY id LIMIT 1')?.id ?? 0;
    this.#go(a, rec ? { ...rec, depth: 0, read: this.#look(a) } : { device: ['registered', 'stopped'].includes(w.on) ? some : 0, data: {}, time: Date.now(), depth: 0, read: this.#look(a) });
    return this.runs(a.id)[0];
  }

  /** Takes an Automation as it was written, or says what is wrong with it. */
  check({ when, read, if: c, then, back, until }) {
    const wrong = (why) => { throw new Bad(why); }, only = (x, keys, where) => { for (const k of Object.keys(x)) if (!keys.includes(k)) wrong(`${where}: "${k}" is not known`); };
    if (!plain(when) || !['record', 'state', 'time', 'mail', 'webhook', 'registered', 'stopped', 'log'].includes(when.on)) wrong('choose a trigger');
    only(when, ['on', 'channel', 'of', 'every', 'at', 'days', 'date', 'minutes', 'to', 'from', 'category', 'silent', 'within'], 'when');
    if (when.on === 'log') { when = { ...when }; for (const k of ['category', 'silent', 'within']) if (when[k] === undefined || when[k] === null || when[k] === '') delete when[k]; if (when.category !== undefined && typeof when.category !== 'string') wrong('the category is a word'); for (const k of ['silent', 'within']) if (when[k] !== undefined && !(when[k] > 0)) wrong('say after how many minutes'); }
    if (when.on === 'mail') {
      when = { ...when }; if (!when.to) delete when.to;
      if (when.from !== undefined) { if (!Array.isArray(when.from)) wrong('senders: a list'); when.from = when.from.map((x) => String(x).trim().toLowerCase()); if (!when.from.length) delete when.from; else if (!when.from.every((x) => /^([^\s@]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x))) wrong('a sender is an address, or a domain like example.com'); }
    }
    if (['record', 'state'].includes(when.on) && !when.channel) wrong('choose a channel');
    if (when.on === 'time' && (!CLOCK.test(when.at ?? '00:00') || !['day', 'hour', 'month', undefined].includes(when.every) || (when.date !== undefined && !(Number.isInteger(when.date) && when.date > 0 && when.date < 32)))) wrong('choose a time');
    if (when.on === 'stopped' && !(when.minutes > 0)) wrong('say after how many minutes');
    for (const r of read ?? []) {
      if (!plain(r) || typeof r.name !== 'string' || !/^[^{}"\s.]{1,60}$/.test(r.name) || read.filter((x) => x.name === r.name).length > 1) wrong('a value to read has a name of its own, without spaces');
      const of = ['setting', 'state'].find((k) => r[k] !== undefined); only(r, of ? ['name', of, 'of', 'how'] : ['name', 'channel', 'field', 'of', 'within', 'period', 'how'], r.name);
      if (of ? !r[of] : !r.channel || !r.field) wrong(`${r.name}: say what to read`);
      if (!['last', 'max', 'min', 'avg', 'sum', 'count', undefined].includes(r.how) || !['today', 'yesterday', 'hour', undefined].includes(r.period) || (r.within !== undefined && (!(r.within > 0) || r.period))) wrong(`${r.name}: not understood`);
    }
    if (c !== undefined && c !== null) {
      if (!plain(c)) wrong('the check is not an object'); only(c, ['all', 'for', 'none', 'between', 'days'], 'if');
      for (const x of c.all ?? []) if (!plain(x) || !x.field || !OPS.includes(x.op)) wrong('a condition is a field, a comparison and a value');
      for (const k of ['for', 'none']) if (c[k] !== undefined && !(c[k] > 0)) wrong('say how many minutes');
      if ((c.for || c.none) && when.on !== 'state') wrong('"for" and "none" go with the trigger "state"'); if (c.for && c.none) wrong('"for" or "none", not both');
      if (c.between && !(c.between.length === 2 && c.between.every((x) => CLOCK.test(x)))) wrong('choose two times');
    }
    if (when.on === 'state' && !c?.all?.length && !c?.none) wrong('say when it is so');
    if (!Array.isArray(then) || !then.length) wrong('choose an action');
    if (back !== undefined) {
      if (!Array.isArray(back)) wrong('"back" is a list of actions'); if (!back.length) back = undefined;
      else if (!['state', 'stopped'].includes(when.on)) wrong('"back" goes with the triggers "state" and "stopped"');
    }
    if (until !== undefined && (when.on !== 'state' || c?.none || !plain(until) || !until.all?.length || Object.keys(until).length > 1 || until.all.some((x) => !plain(x) || !x.field || !OPS.includes(x.op)))) wrong('"until" is a list of conditions, and goes with the trigger "state"');
    const KEYS = { tag: ['to', 'add', 'remove'], set: ['to', 'items'], command: ['to', 'name', 'args', 'timeout', 'every'], notify: ['text', 'to', 'every', 'of'], call: ['url', 'method', 'headers', 'body', 'every', 'into', 'keep'], write: ['channel', 'data'], sum: ['channel', 'every', 'fields', 'how', 'into', 'by'], delete: ['channel', 'days'], report: ['channel', 'rows', 'across', 'fields', 'how', 'of', 'tags', 'period'] };
    for (const x of [...then, ...(back ?? [])]) {
      if (!plain(x) || !KEYS[x.do]) wrong('not an action'); only(x, ['do', ...KEYS[x.do]], x.do);
      if (x.do === 'set' && (!plain(x.items) || !Object.keys(x.items).length)) wrong('say what to set');
      if (x.every !== undefined && x.do !== 'sum' && !(x.every > 0)) wrong('say how many minutes');
      if (x.do === 'tag' && (![x.add, x.remove].some((l) => l?.length) || [x.add, x.remove].some((l) => l !== undefined && (!Array.isArray(l) || l.some((y) => typeof y !== 'string' || !y.trim()))))) wrong('say which tags');
      if (x.do === 'sum' && x.by !== undefined && x.by !== 'all' && !(plain(x.by) && Array.isArray(x.by.tags) && x.by.tags.length)) wrong('by: "all", or a list of tags');
      if (x.do === 'call' && x.keep !== undefined && (!x.into || !plain(x.keep) || Object.values(x.keep).some((v) => typeof v !== 'string'))) wrong('say into which channel the answer goes');
      if (x.do === 'command' && !x.name) wrong('a Command needs a name');
      if (x.do === 'notify' && !x.text) wrong('a notification needs a text'); if (x.do === 'notify' && x.to !== undefined) try { this.h.outside.destination(x.to); } catch { wrong('no such destination'); }
      if (x.do === 'write' && (!x.channel || !plain(x.data))) wrong('say what to write, and where');
      if (x.do === 'sum' && (!x.channel || !x.into || x.channel === x.into)) wrong('a summary goes into another channel');
      if (x.do === 'report') this.h.reports.check(x);
      if (x.do === 'delete' && (!x.channel || !(x.days > 0))) wrong('say how many days to keep');
      if (x.do === 'call') { let u; try { u = new URL(x.url); } catch { wrong('not a URL'); } if (!this.h.one('SELECT 1 FROM host WHERE host = ?', u.host)) wrong(`${u.host} is not allowed yet: allow it in Settings`); }
      if (['set', 'command', 'tag'].includes(x.do) && (x.to ?? 'it') === 'it' && ['time', 'webhook', 'mail'].includes(when.on)) wrong('choose which device');
    }
    return { when, ...(read?.length ? { read } : {}), ...(c && Object.keys(c).length ? { if: c } : {}), then, ...(back ? { back } : {}), ...(until ? { until } : {}) };
  }
}
/** It does not fit, and it is known: what has no value says nothing. */
const why_ = (why) => Boolean(why) && !('field' in why && why.value === null);
/** What a destination is for: which Automations notify it. */
export const notifies = (def, id) => [...def.then, ...(def.back ?? [])].some((x) => x.do === 'notify' && x.to === id);
const at = (data, path) => (path in data ? data[path] : String(path).split('.').reduce((x, k) => (x !== null && typeof x === 'object' ? x[k] : undefined), data));
const deep = (x, f) => (typeof x === 'string' ? f(x) : Array.isArray(x) ? x.map((y) => deep(y, f)) : plain(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, deep(v, f)])) : x);
const turned = (v) => ({ on: 'off', off: 'on', yes: 'no', no: 'yes', open: 'close', close: 'open' })[v] ?? (v === undefined ? 'on' : typeof v === 'number' ? Number(!v) : !v);
