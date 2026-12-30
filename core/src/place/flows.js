// The Workflows of one place: which Trigger is met, where every run stands, and the trace: one line for each Step that
// ran, and for each that did not, why. It walks through the Steps itself. A wait is a row and the Object's one alarm;
// nothing runs while it waits. Everything here is done at once, without waiting for anyone, except two things that go
// out: a push to a phone and a call to another service. Those are begun after the device has had its answer.
//
// The rules that keep connected things from going wrong:
//   - the same Event twice starts one run         - a wait always ends: at its limit, or when what it waits for is so
//   - what lasts starts once, and is over once    - when it is over, a run of its that still waits is stopped
//   - an old Event is kept, but starts nothing    - what a run causes carries a depth; too deep, and it stops (a loop)
//   - what a person has just set is left alone (said.js)
import { beyond, due, fine, see, spanned, tick } from './judge.js';
import { meant } from './said.js';
import { calc } from './sum.js';
import { brief, clock, compare, dayStart, fill, fillBody, inClock, isLasting, kindOf, nameOf, next, nextTime, seconds, stepAt, READS } from './flowdef.js';

export const FRESH = 900;   // what is older than this is kept, but starts nothing
const DEEPEST = 5, ECHO = 30, TRIES = 4, KEEP_RUNS = 50;
const lasting = (w) => ({ ...w, for: seconds(w.for) ?? 0, calm: seconds(w.calm) ?? 0 });

export class Flows {
  constructor(place) { this.place = place; }
  run(q, ...a) { return this.place.run(q, ...a); }
  load() {
    this.all = new Map(this.run('SELECT * FROM flow').map((f) => [f.id, { ...f, def: JSON.parse(f.def) }]));
    this.judged = new Map(this.run('SELECT * FROM judge').map((j) => [`${j.flow} ${j.subject}`, JSON.parse(j.state)]));
    this.open = new Map(this.run("SELECT * FROM run WHERE status IN ('waiting', 'out')").map((r) => [`${r.flow} ${r.id}`, r]));
    this.flying = new Set(); // calls under way right now. Lost with the memory; then the row's time comes, and it is tried again
  }
  *#on() { for (const f of this.all.values()) if (f.enabled) yield f; }
  #judge(f, subject, st) { this.judged.set(`${f.id} ${subject}`, st); this.run('INSERT INTO judge (flow, subject, state) VALUES (?, ?, ?) ON CONFLICT (flow, subject) DO UPDATE SET state = excluded.state', f.id, subject, JSON.stringify(st)); } // written over, not replaced: one row, not two (values.js)

  // ---- what lasts ----
  /** One look at one subject (a Dataset's value, a device's State, a device's silence): does it start, is it over? */
  #look(f, subject, how, about) {
    const w = lasting(f.def.when), key = `${f.id} ${subject}`, st = structuredClone(this.judged.get(key) ?? fine()), before = JSON.stringify(st);
    const said = how(w, st);
    if (JSON.stringify(st) !== before) this.#judge(f, subject, st);
    for (const s of said) this.#turn(f, subject, s, about);
  }
  #turn(f, subject, what, about) {
    const now = this.place.now();
    if (what === 'over') for (const r of [...this.open.values()]) if (r.flow === f.id && r.subject === subject) this.#end(r, 'stopped', 'over', 'it is over');
    if (what === 'over' && !f.def.after?.length) return;
    this.start(f, { id: `${subject} ${what} ${Math.round(now * 10)}`, subject, list: what === 'over' ? 'after' : 'steps', cause: what === 'over' ? 'it is over' : 'it lasted', at: now, ...about });
  }
  /** Does this Workflow look at this value of this Dataset? */
  #looksAt(f, set, name) { const w = f.def.when; return w.point === name && (w.in ? w.in === set : this.place.members(w.of).some((x) => this.place.where(x, name) === set)); }
  watches(set, name) { for (const f of this.#on()) if (this.#looksAt(f, set, name)) return true; return false; }
  /** A new value in a Dataset, from device d. Whoever fills it counts: beyond the line is, when any of them is. */
  value(set, name, d, at) {
    for (const f of this.#on()) {
      const w = f.def.when;
      if (!this.#looksAt(f, set, name)) continue;
      const now = this.place.now(), all = [...this.place.values.latest(set, name)].filter(([src, [t]]) => now - t < Math.max(FRESH, this.place.silence(src))).map(([, p]) => p[1]);
      if (!all.length) continue;
      const v = w.over ? this.#spanned(w, set) : w.above !== undefined ? Math.max(...all) : Math.min(...all);
      if (v === undefined) continue;
      this.#look(f, set, (l, st) => see(l, st, now, beyond(l, st, v)), { device: d.id, data: { value: v } });
    }
  }
  /** What the span of time that a Trigger names holds, up to now (judge.js). The values are read from their rows. */
  #spanned(w, set) {
    const now = this.place.now(), today = w.over === 'today', since = today ? dayStart(this.place.zone, now) : now - seconds(w.over);
    return spanned(w.how, w.above !== undefined, this.place.values.points(set, w.point, since, now), since, today ? null : seconds(w.over) / 2);
  }
  /** The same for a Step that reads: of all the Datasets it means, taken together; a device that came late counts too. */
  #read(s, r) {
    const now = this.place.now(), today = s.over === 'today', since = today ? dayStart(this.place.zone, now) : now - seconds(s.over), d = this.place.devices.get(s.of === 'this' ? r.device : s.of);
    const sets = s.in ? [s.in] : s.of === 'this' ? (d ? [this.place.where(d, s.point)] : []) : [...new Set(this.place.members(s.of).map((x) => this.place.where(x, s.point)))];
    const pts = sets.flatMap((set) => this.place.values.points(set, s.point, since, now)).sort((x, y) => x[0] - y[0]);
    if (READS.includes(s.how)) return pts.length ? (s.how === 'last' ? pts.at(-1)[1] : Math[s.how](...pts.map((p) => p[1]))) : undefined; // a trial
    return spanned(s.how, true, pts, since, null);
  }
  /** A person starts one that waits for a hand. */
  byHand(f, data) { const now = this.place.now(); this.start(f, { id: `hand ${Math.round(now * 1000)}`, cause: 'hand', data, at: now }); }
  state(d, was, at) {
    this.#meanwhile(d, (u) => u.state !== undefined && compare(u, d.state?.[u.state]) && !compare(u, was?.[u.state]), 'the State is so');
    for (const f of this.#on()) if (f.def.when.state !== undefined && meant(f.def.when.of, d)) this.#look(f, d.id, (l, st) => see(l, st, this.place.now(), compare(l, d.state?.[l.state])), { device: d.id, data: d.state });
  }
  silent(d, is) {
    this.#meanwhile(d, (u) => u.silent === is, is ? 'silent' : 'talking');
    for (const f of this.#on()) if (f.def.when.silent && meant(f.def.when.of, d)) this.#look(f, d.id, (l, st) => see(l, st, this.place.now(), is), { device: d.id, data: null });
  }
  // ---- what happens ----
  event(d, type, data, id, at) {
    // Those who wait hear it first: a run it starts must not take it for the next one.
    this.#meanwhile(d, (u) => u.event === type, `"${type}"`);
    for (const f of this.#on()) if (f.def.when.event === type && f.def.when.of && meant(f.def.when.of, d)) this.start(f, { id: `event ${id}`, cause: type, device: d.id, data, at });
  }
  /** Something outside says "it happened": Home Assistant, a form, a phone. what: { id, data, at }, once for each id. */
  hook(f, { id, data = null, at }) {
    if (!f.enabled || this.place.event(null, 'hook', data, { by: f.id, at, key: `${f.id} ${id}` }) === null) return;
    this.start(f, { id: `hook ${id}`, cause: 'hook', data, at });
  }
  /** Runs that wait for exactly this. One that comes before anybody waits for it is not kept for later. */
  #meanwhile(d, isIt, what) {
    for (const r of [...this.open.values()]) {
      const f = this.all.get(r.flow), pos = JSON.parse(r.pos), step = stepAt(f.def, pos), u = step.wait?.until;
      if (r.status !== 'waiting' || !u || !(u.of === 'this' ? r.device === d.id : meant(u.of, d)) || !isIt(u)) continue;
      this.#passed(f, r, pos, step, 'onEvent', `${d.name}: ${what}`);
    }
  }
  #passed(f, r, pos, step, side, why) {
    const goOn = (step.wait[side] ?? (side === 'onEvent' ? 'stop' : 'continue')) === 'continue';
    this.#note(r, nameOf(pos, step), `${why}: ${goOn ? 'went on' : 'stopped'}`);
    if (goOn) this.#advance(f, r, next(f.def, pos)); else this.#end(r, 'stopped');
  }
  /** A trial: a person answers what a run asks. Yes from as many as it needs, or one no, and it goes on. False: nothing is asked there. */
  answer(id, run, by, yes) {
    const r = this.open.get(`${id} ${run}`), f = this.all.get(id), pos = r && JSON.parse(r.pos), step = r && stepAt(f.def, pos), s = step?.ask;
    if (!s || r.status !== 'waiting') return false;
    if (!yes) { this.#answered(f, r, pos, step, false, `${by}: no`); return true; }
    const all = r.answer ? JSON.parse(r.answer) : {}, said = [...new Set([...(all[`${s.as} said`] ?? []), by])], left = (s.needs ?? 1) - said.length;
    if (left <= 0) { this.#answered(f, r, pos, step, true, `${by}: yes`); return true; }
    r.answer = JSON.stringify({ ...all, [`${s.as} said`]: said }); this.run('UPDATE run SET answer = ? WHERE flow = ? AND id = ?', r.answer, r.flow, r.id);
    this.#note(r, nameOf(pos, step), `${by}: yes; ${left} more to say so`); this.place.toScreens({ asked: this.asked() }); return true;
  }
  #answered(f, r, pos, step, value, why) {
    const { [`${step.ask.as} said`]: said, ...all } = r.answer ? JSON.parse(r.answer) : {};
    r.answer = JSON.stringify({ ...all, [step.ask.as]: value }); this.run('UPDATE run SET answer = ? WHERE flow = ? AND id = ?', r.answer, r.flow, r.id);
    this.#note(r, nameOf(pos, step), why); this.#advance(f, r, next(f.def, pos)); this.place.toScreens({ asked: this.asked() }); // open pages take the question away
  }
  /** What is being asked now. */
  asked() {
    return [...this.open.values()].flatMap((r) => { const f = this.all.get(r.flow), s = r.status === 'waiting' && stepAt(f.def, JSON.parse(r.pos)).ask; return s ? [{ flow: r.flow, run: r.id, name: f.def.name, text: fill(s.text, this.#about(f, r)), until: r.due, needs: s.needs ?? 1, said: (r.answer ? JSON.parse(r.answer) : {})[`${s.as} said`] ?? [] }] : []; });
  }

  // ---- a run ----
  #note(r, step, what) { this.run('INSERT INTO trace (flow, run, n, at, step, what) VALUES (?, ?, (SELECT count(*) FROM trace WHERE flow = ? AND run = ?), ?, ?, ?)', r.flow, r.id, r.flow, r.id, this.place.now(), step, what); }
  #end(r, status, step, what) { if (what) this.#note(r, step, what); this.open.delete(`${r.flow} ${r.id}`); this.run('UPDATE run SET status = ?, due = NULL WHERE flow = ? AND id = ?', status, r.flow, r.id); }
  #rest(r, pos, status, due, tries) {
    Object.assign(r, { pos: JSON.stringify(pos), status, due, tries });
    this.open.set(`${r.flow} ${r.id}`, r);
    this.run('UPDATE run SET pos = ?, status = ?, due = ?, tries = ? WHERE flow = ? AND id = ?', r.pos, status, due, tries, r.flow, r.id);
  }
  /** How deep in a chain of causes a device stands: one more than a Workflow that acted on it a moment ago, or whose
   *  Command it is just answering. */
  depth(d, answering = []) {
    const since = this.place.now() - ECHO;
    const mine = this.run('SELECT depth, for_ FROM command WHERE depth > 0 AND (created > ? OR id IN (SELECT value FROM json_each(?)))', since, JSON.stringify(answering)).filter((c) => JSON.parse(c.for_).includes(d.id)).map((c) => c.depth);
    return Math.max(0, ...mine, ...this.place.said.list.filter((s) => s.depth && s.at > since && meant(s.to, d)).map((s) => s.depth));
  }
  start(f, { id, subject = null, list = 'steps', cause, device = null, data = null, at }) {
    if (this.run('SELECT 1 FROM run WHERE flow = ? AND id = ?', f.id, id).length) return; // the same Event again
    const now = this.place.now(), d = device && this.place.devices.get(device), depth = d ? this.depth(d, this.place.answering) : 0;
    const r = { flow: f.id, id, subject, started: now, cause, device, data: data && JSON.stringify(brief(data)), depth, pos: null, status: 'running', due: null, tries: 0, answer: null };
    this.run('INSERT INTO run (flow, id, subject, started, cause, device, data, depth, status, tries) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)', r.flow, id, subject, now, cause, device, r.data, depth, 'running');
    // Old runs go, so that a Workflow that runs for years does not fill the place.
    const old = this.run('SELECT id FROM run WHERE flow = ? ORDER BY started DESC, rowid DESC LIMIT -1 OFFSET ?', f.id, KEEP_RUNS);
    for (const o of old) if (!this.open.has(`${f.id} ${o.id}`)) { this.run('DELETE FROM trace WHERE flow = ? AND run = ?', f.id, o.id); this.run('DELETE FROM run WHERE flow = ? AND id = ?', f.id, o.id); }
    if (now - at > FRESH) return this.#end(r, 'old', 'start', `this is ${Math.round(now - at)} s old: kept, nothing done`);
    if (depth >= DEEPEST) return this.#end(r, 'loop', 'start', 'caused by a chain of Workflows that is too long: stopped');
    this.#advance(f, r, f.def[list].length ? [list, 0] : null);
  }
  #about(f, r) {
    const now = this.place.now(), data = r.data ? JSON.parse(r.data) : null;
    return { name: f.def.name, device: this.place.devices.get(r.device)?.name, dataset: this.place.values.sets.get(r.subject)?.name, data, answer: r.answer ? JSON.parse(r.answer) : null, time: clock(this.place.zone, now) };
  }
  #holds(c, r) {
    const now = this.place.now();
    if (c.between) { const ok = inClock(c.between, this.place.zone, now); return [ok, `it is ${clock(this.place.zone, now)}`]; }
    if (c.data !== undefined) { const v = r.data ? JSON.parse(r.data)?.[c.data] : undefined; return [compare(c, v), `what started it: ${c.data} is ${JSON.stringify(v ?? null)}`]; }
    if (c.answer !== undefined) { const v = r.answer ? JSON.parse(r.answer)[c.answer] : undefined; return [compare(c, v), `the answer's ${c.answer} is ${JSON.stringify(v ?? null)}`]; }
    const d = this.place.devices.get(c.of === 'this' ? r.device : c.of);
    if (c.point !== undefined) {
      const sets = c.in ? [c.in] : c.of === 'this' ? (d ? [this.place.where(d, c.point)] : []) : [...new Set(this.place.members(c.of).map((x) => this.place.where(x, c.point)))];
      const all = sets.flatMap((s) => [...this.place.values.latest(s, c.point).values()]).sort((a, b) => a[0] - b[0]), v = all.at(-1)?.[1];
      return [compare(c, v), `${c.point} is ${v ?? 'not known'}`];
    }
    if (!d) return [false, 'no such device'];
    if (c.online !== undefined) return [(d.online === 1) === c.online, `${d.name} is ${d.online === 1 ? 'talking' : 'silent'}`];
    return [compare(c, d.state?.[c.state]), `${d.name}: ${c.state} is ${JSON.stringify(d.state?.[c.state] ?? null)}`];
  }
  /** Runs Steps from pos until the Workflow has to wait or something goes out, then writes down where it stands. */
  #advance(f, r, pos) {
    while (pos) {
      const step = stepAt(f.def, pos), kind = kindOf(step), s = step[kind], name = nameOf(pos, step), now = this.place.now();
      if (kind === 'wait') {
        // To wait for a State that is so already is not to wait at all.
        const u = s.until, already = u && (u.state !== undefined || u.silent !== undefined) && (u.of === 'this' ? [this.place.devices.get(r.device)].filter(Boolean) : this.place.members(u.of)).some((d) => (u.state !== undefined ? compare(u, d.state?.[u.state]) : (d.online === 0) === u.silent));
        if (already) { if ((s.onEvent ?? 'stop') === 'stop') return this.#end(r, 'stopped', name, 'it is so already: stopped'); this.#note(r, name, 'it is so already: went on'); pos = next(f.def, pos); continue; }
        this.#note(r, name, `waiting up to ${s.limit}`);
        return this.#rest(r, pos, 'waiting', now + seconds(s.limit), 0);
      }
      if (kind === 'check' || kind === 'branch') {
        const [ok, why] = this.#holds(kind === 'check' ? s : s.if, r);
        this.#note(r, name, `${why}: ${kind === 'check' ? (ok ? 'went on' : 'stopped') : ok ? 'then' : 'else'}`);
        if (kind === 'check') { if (!ok) return this.#end(r, 'stopped'); } else if (s[ok ? 'then' : 'else']?.length) { pos = [...pos, ok ? 'then' : 'else', 0]; continue; }
      } else if (kind === 'call') return this.#rest(r, pos, 'out', now + 60, r.tries); // begun by send(); the time is for when that is lost
      else if (kind === 'notify') { this.place.notify(f, fill(s.text, this.#about(f, r)), undefined, s.to, s.later); this.#note(r, name, s.later ? `told: it goes to the phones at ${s.later}` : s.to ? `told: to the phones of ${s.to.length} chosen` : 'told'); }
      else if (kind === 'read') {
        const v = this.#read(s, r) ?? null;
        r.answer = JSON.stringify({ ...(r.answer ? JSON.parse(r.answer) : {}), [s.as]: v }); this.run('UPDATE run SET answer = ? WHERE flow = ? AND id = ?', r.answer, r.flow, r.id);
        this.#note(r, name, `read ${s.as}: ${v ?? 'nothing was there'}`);
      }
      else if (kind === 'ask') {
        // A trial. People are told, and it rests like a wait; what ends it is an answer (answer()) or the limit (tick()).
        this.place.notify(f, fill(s.text, this.#about(f, r)), undefined, s.to, undefined, r.id); this.#note(r, name, `asked: waiting up to ${s.limit} for ${s.needs ?? 1} to say yes`);
        this.#rest(r, pos, 'waiting', now + seconds(s.limit), 0); this.place.toScreens({ asked: this.asked() }); return;
      }
      else if (kind === 'calc') {
        // A trial. A part that is not there makes the whole of it nothing: a Step after it can see that ({ "check": { "answer": …, "above": … } } is then not so).
        const about = this.#about(f, r), v = calc(s.is, (path) => { const [what, ...key] = path.split('.'); return about[what]?.[key.join('.')]; }), n = v === null ? null : Number(v.toPrecision(12));
        r.answer = JSON.stringify({ ...(r.answer ? JSON.parse(r.answer) : {}), [s.as]: n }); this.run('UPDATE run SET answer = ? WHERE flow = ? AND id = ?', r.answer, r.flow, r.id);
        this.#note(r, name, `${s.as} is ${n ?? 'nothing: a part of it was not there'}`);
      }
      else if (kind === 'keep') {
        // What came from outside is taken as what a device said: so it is kept, shown, judged and missed like any other.
        const about = this.#about(f, r), found = (path) => { const [what, ...key] = path.split('.'); return about[what]?.[key.join('.')]; };
        const d = typeof s.as === 'string' ? this.place.devices.get(s.as) : [...this.place.devices.values()].find((x) => x.name === String(found(s.as.name) ?? ''));
        if (!d) return this.#end(r, 'failed', name, `no such device to keep it as${typeof s.as === 'string' ? '' : `: ${String(found(s.as.name) ?? '?').slice(0, 60)}`}`);
        const number = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN);
        const values = Object.fromEntries(Object.entries(s.values ?? {}).map(([k, path]) => [k, number(found(path))]).filter(([, v]) => Number.isFinite(v)));
        const state = Object.fromEntries(Object.entries(s.state ?? {}).map(([k, path]) => [k, found(path)]).filter(([, v]) => v !== undefined && v !== null));
        this.place.visit(d, { ...(Object.keys(values).length ? { now: values } : {}), ...(Object.keys(state).length ? { state } : {}) });
        this.#note(r, name, `kept as ${d.name}: ${[...Object.keys(values), ...Object.keys(state)].join(', ') || 'nothing was there'}`);
      }
      else {
        const to = s.to === 'this' ? r.device : s.to, person = f.def.when.person === true; // a trial: the Event is a person's act
        if (!to) return this.#end(r, 'failed', name, 'there is no "this": no device started it');
        const out = kind === 'command' ? this.place.command({ ...s, to, person }, f.id, r.depth + 1) : this.place.desire({ ...s, to, person }, f.id, r.depth + 1);
        this.#note(r, name, `${kind === 'command' ? `Command ${out.id}` : 'set'}: ${out.of} device(s), ${out.now} connected${out.guarded.length ? `; only a person may do this to: ${out.guarded.slice(0, 5).join(', ')}` : ''}${out.left.length ? `; left alone, set by hand a moment ago: ${out.left.slice(0, 5).join(', ')}` : ''}`);
      }
      pos = next(f.def, pos);
    }
    this.#end(r, 'complete');
  }
  /** The calls that are due. Not awaited by whoever caused them. */
  send() {
    for (const [key, r] of this.open) if (r.status === 'out' && !this.flying.has(key) && (r.due - 60 <= this.place.now())) { this.flying.add(key); this.place.ctx.waitUntil(this.#call(key, r)); }
  }
  async #call(key, r) {
    const f = this.all.get(r.flow), pos = JSON.parse(r.pos), s = stepAt(f.def, pos).call, name = nameOf(pos, stepAt(f.def, pos));
    let did, failed;
    try { did = await this.place.env.HOME.getByName('home').call({ ...s, body: fillBody(s.body, this.#about(f, r)), key: `${r.flow} ${r.id} ${name}` }); } catch (e) { failed = e.message; }
    this.flying.delete(key);
    if (this.open.get(key) !== r || r.status !== 'out') return; // stopped meanwhile
    if (did?.final) { this.#end(r, 'failed', name, did.final); this.place.notify(f, `A Step failed: ${name}`); }
    else if (failed && r.tries + 1 >= TRIES) { this.#end(r, 'failed', name, `gave up after ${TRIES} tries: ${failed}`); this.place.notify(f, `A Step failed: ${name}`); }
    else if (failed) { this.#note(r, name, `${failed}: again later`); this.#rest(r, pos, 'out', this.place.now() + 60 + 30 * (r.tries + 1), r.tries + 1); }
    else {
      if (did.kept) { r.answer = JSON.stringify({ ...(r.answer ? JSON.parse(r.answer) : {}), ...did.kept }); this.run('UPDATE run SET answer = ? WHERE flow = ? AND id = ?', r.answer, r.flow, r.id); }
      this.#note(r, name, `answered ${did.status}${did.kept ? `: ${r.answer.slice(0, 300)}` : ''}`); r.tries = 0; this.#advance(f, r, next(f.def, pos));
    }
    await this.place.after();
  }

  // ---- the clock ----
  due() {
    const t = [];
    for (const f of this.#on()) if (f.next) t.push(f.next);
    for (const [key, st] of this.judged) { const f = this.all.get(key.slice(0, 12)); if (f?.enabled) { const x = due(lasting(f.def.when), st); if (x !== null) t.push(x); } }
    for (const r of this.open.values()) t.push(r.status === 'out' ? (this.flying.has(`${r.flow} ${r.id}`) ? Math.max(r.due, this.place.now() + 10) : r.due - 60) : r.due);
    return t;
  }
  tick() {
    const now = this.place.now();
    // Each Workflow by itself (place.safely): one that fails does not keep the others, nor the watch for silence, from their turn.
    const each = (f, what) => this.place.safely(`workflow ${f?.id ?? '?'}`, what);
    for (const f of [...this.#on()]) if (f.next && f.next <= now) each(f, () => { const at = f.next; this.#schedule(f); this.start(f, { id: `schedule ${at}`, cause: 'schedule', at }); });
    for (const [key, had] of [...this.judged]) each(this.all.get(key.slice(0, 12)), () => {
      const f = this.all.get(key.slice(0, 12)), subject = key.slice(13);
      if (!f?.enabled) return;
      const st = structuredClone(had), what = tick(lasting(f.def.when), st, now);
      if (!what) return;
      this.#judge(f, subject, st);
      const side = f.def.when.above !== undefined ? 1 : -1, [src, p] = f.def.when.point ? [...this.place.values.latest(subject, f.def.when.point)].sort((x, y) => side * (y[1][1] - x[1][1]))[0] ?? [] : [];
      this.#turn(f, subject, what, f.def.when.point ? { device: src ?? null, data: { value: f.def.when.over ? this.#spanned(f.def.when, subject) : p?.[1] } } : { device: subject, data: this.place.devices.get(subject)?.state ?? null });
    });
    for (const r of [...this.open.values()]) if (r.status === 'waiting' && r.due <= now) each(this.all.get(r.flow), () => { const f = this.all.get(r.flow), pos = JSON.parse(r.pos), step = stepAt(f.def, pos); if (step.ask) this.#answered(f, r, pos, step, null, 'the limit passed: nobody decided it'); else this.#passed(f, r, pos, step, 'onLimit', 'the limit passed'); });
  }
  #schedule(f) { const w = f.def.when; f.next = f.enabled && (w.every !== undefined || w.at !== undefined) ? nextTime(w, this.place.zone, this.place.now(), this.place.spot) : null; this.run('UPDATE flow SET next = ? WHERE id = ?', f.next, f.id); }

  // ---- the people's side ----
  /** New settings (they have been checked). Runs under way are stopped: they belonged to the old ones. */
  save(id, def, enabled) {
    const now = this.place.now(), had = this.all.get(id), f = { hook: null, created: now, before: null, ...had, id, def, enabled: enabled ? 1 : 0, next: null };
    if (had && JSON.stringify(had.def) !== JSON.stringify(def)) f.before = JSON.stringify(had.def); // one step back, and no more (a trial)
    for (const r of [...this.open.values()]) if (r.flow === id) this.#end(r, 'stopped', 'settings', 'the Workflow was changed');
    this.run('INSERT OR REPLACE INTO flow (id, name, def, enabled, hook, next, created, before) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)', id, def.name, JSON.stringify(def), f.enabled, f.hook, f.created, f.before);
    if (!had || JSON.stringify(had.def.when) !== JSON.stringify(def.when) || !enabled) this.#forgetJudged(id);
    this.all.set(id, f); this.#schedule(f);
    // What is so already counts from now on: a window that stands open when the Workflow is made is an open window.
    if (enabled && isLasting(def.when) && !def.when.point) for (const d of this.place.members(def.when.of)) this.#now(f, d);
  }
  #forgetJudged(id) { for (const k of [...this.judged.keys()]) if (k.startsWith(id)) this.judged.delete(k); this.run('DELETE FROM judge WHERE flow = ?', id); }
  zone() { for (const f of this.all.values()) this.#schedule(f); }
  hookKey(id, hash) { this.all.get(id).hook = hash; this.run('UPDATE flow SET hook = ? WHERE id = ?', hash, id); }
  cancel(id, run) { const r = this.open.get(`${id} ${run}`); if (r) this.#end(r, 'stopped', 'person', 'stopped by hand'); return Boolean(r); }
  remove(id) { for (const [k, r] of [...this.open]) if (r.flow === id) this.open.delete(k); this.#forgetJudged(id); this.all.delete(id); for (const t of ['run', 'trace']) this.run(`DELETE FROM ${t} WHERE flow = ?`, id); this.run('DELETE FROM flow WHERE id = ?', id); }
  /** A device has other tags now: what is so already counts for the Workflows it came to, and no longer for the others. */
  moved(d) {
    for (const f of this.#on()) if (isLasting(f.def.when) && !f.def.when.point) {
      if (meant(f.def.when.of, d)) this.#now(f, d);
      else if (this.judged.delete(`${f.id} ${d.id}`)) { this.run('DELETE FROM judge WHERE flow = ? AND subject = ?', f.id, d.id); for (const r of [...this.open.values()]) if (r.flow === f.id && r.subject === d.id) this.#end(r, 'stopped', 'settings', 'this device is no longer one of them'); }
    }
  }
  #now(f, d) { this.#look(f, d.id, (l, st) => see(l, st, this.place.now(), l.silent ? d.online === 0 : compare(l, d.state?.[l.state])), { device: d.id, data: d.state }); }
  /** A device is gone: what was judged about it goes too, and a run that waits for it ends. */
  forgetDevice(id) { for (const k of [...this.judged.keys()]) if (k.endsWith(` ${id}`)) this.judged.delete(k); this.run('DELETE FROM judge WHERE subject = ?', id); for (const r of [...this.open.values()]) if (r.subject === id) this.#end(r, 'stopped', 'settings', 'the device was removed'); }
  view(id) {
    const f = this.all.get(id), runs = this.run('SELECT id, started, cause, device, data, depth, status, due FROM run WHERE flow = ? ORDER BY started DESC, rowid DESC LIMIT 20', id);
    for (const r of runs) r.trace = this.run('SELECT at, step, what FROM trace WHERE flow = ? AND run = ? ORDER BY n', id, r.id);
    return { id, flow: f.def, ...(f.before ? { before: JSON.parse(f.before) } : {}), enabled: f.enabled === 1, hasHookKey: Boolean(f.hook), next: f.next, runs, judged: [...this.judged].filter(([k]) => k.startsWith(id)).map(([k, st]) => ({ subject: k.slice(13), ...st })) };
  }
}
