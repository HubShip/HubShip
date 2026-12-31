// What people and their programs can ask of a place, and what each asks for: to see, to use, or to edit.
// The screen of the owner, that of someone invited, and an app's key all come through here; only the level differs.
// Home (or the entrance, for an app) has checked who asks. "by" goes into the record of who did what.
import { asks } from './agent.js';
import { wrongWithBoard } from './boards.js';
import { LARGEST, MOST } from './files.js';
import { brief, clock, commandOk, KEY, kindOf, namesIn, plain, reachesOut, setOk, spotOk, stepsOf, SUN, wrongWith, zoneOk } from './flowdef.js';
import { newId } from './keys.js';
import { wouldHave } from './past.js';
import { TAG, toOk, toOf } from './said.js';
import { controlsOk } from './controls.js';
import { clean, DAY, NAME } from './values.js';

const LABEL = /^[^\u0000-\u001f]{1,60}$/;
class No extends Error { constructor(status, message) { super(message); this.status = status; } }
const no = (status, message) => { throw new No(status, message); };
const tagsOk = (l) => Array.isArray(l) && l.length <= 20 && l.every((t) => typeof t === 'string' && TAG.test(t));
const silenceOk = (s) => s === undefined || s === null || (Number.isInteger(s) && s >= 30 && s <= 30 * 86400);

const LEVELS = ['see', 'use', 'edit', 'owner'];
export const atLeast = (has, needs) => LEVELS.indexOf(has) >= LEVELS.indexOf(needs);
/** What a request asks for: to see, to use, to edit. Keys for programs, and what only a person may do, are the owner's. */
export function levelOf(method, path) {
  if (/^apps(\/|$)/.test(path) || (method !== 'GET' && /^guards(\/|$)/.test(path))) return 'owner';
  if (method === 'GET') return 'see';
  return ['desired', 'desired/unsay', 'commands'].includes(path) || /^rollouts\/[^/]+\/stop$/.test(path) || /^flows\/[^/]+\/(start|answer)$/.test(path) ? 'use' : 'edit';
}

const summary = (p, d) => ({ id: d.id, name: d.name, tags: d.tags, online: d.online === 1, waiting: d.waiting === 1, seen: p.seen(d), connected: p.links.has(d.id), via: d.via, dataset: d.dataset, routes: d.routes, state: d.state, ...p.wanted(d), silence: p.silence(d), created: d.created, hasKey: Boolean(d.key), entry: d.entry ?? null });
const event = (p, e) => ({ ...e, device: e.device, name: p.devices.get(e.device)?.name, data: e.data === null ? undefined : JSON.parse(e.data) });

export async function api(p, who, method, path, body, query) {
  try { return { status: 200, body: (await route(p, who, method, path.split('/').filter(Boolean), body && typeof body === 'object' && !Array.isArray(body) ? body : {}, query ?? {})) ?? { ok: true } }; } catch (e) {
    if (e instanceof No) return { status: e.status, body: { error: e.message } };
    throw e;
  }
}

/** A page that stays open asks over its connection, and so wakes nothing else (check 28): { id, sets?: true, read?: [{ set, name, from, to, by?, east? }] }.
 *  Only what the lowest level may see: the Datasets and their values. Each part gets its own answer, or its own "error". */
export async function asked(p, who, m) {
  const out = { id: m.id };
  if (m.sets === true) out.sets = (await api(p, who, 'GET', 'datasets')).body.datasets;
  if (Array.isArray(m.read)) {
    out.read = [];
    for (const r of m.read.slice(0, 60)) out.read.push(r && /^[\w-]{1,40}$/.test(r.set ?? '') ? (await api(p, who, 'GET', `datasets/${r.set}/points`, null, { name: r.name, from: r.from, to: r.to, by: r.by, east: r.east })).body : { error: 'which Dataset' });
  }
  return out;
}

async function route(p, who, method, [top, id, what], b, q) {
  const at = `${method} ${top ?? ''}${id ? `/${what ?? '.'}` : ''}`, by = who.id;
  const here = (map, of) => map.get(id) ?? no(404, `no such ${of}`);
  const app = who.kind === 'app', blind = app && !who.ai, about = ({ by: whom, ...x }) => (blind ? x : { ...x, by: whom }); // who did what is for people, not for a program
  const target = (to) => (toOk(to) && (to === 'all' || Array.isArray(to) || p.devices.has(to)) ? to : no(400, 'to whom: "all", a list of tags, or a device'));

  /** A program that asks for what only a person may do, to every one of those it means, is told so. */
  const mayProgram = (to, names) => { if (who.ask || app && p.guards.closed(to, names) !== undefined) no(403, 'only a person may do this'); return to; };
  /** It makes sense so far; from here on it is done, and that is for people. An AI that came here may put it before one. */
  const person = () => { if (app) no(403, 'only a person may do this'); };

  const there = (set) => { const lost = p.files.lost(set); if (lost) no(400, `there is no file ${lost}`); }; // a value that names a file

  if (at === 'GET ') return { id: p.id, zone: p.zone, where: p.spot, near: p.about('near') ?? null, time: Math.floor(p.now()), clock: clock(p.zone, p.now()), devices: p.devices.size, silent: [...p.devices.values()].filter((d) => d.online === 0).length, tags: [...new Set([...p.devices.values()].flatMap((d) => d.tags))].sort(), bytes: p.sql.databaseSize, cap: Number(p.about('cap') ?? 0) || null };
  if (at === 'POST settings') {
    if (b.near !== undefined) { if (p.about('near') || !/^[a-z]{2,5}$/.test(b.near)) no(400, 'where a place lives is said once, when it is made'); p.about('near', b.near); if (b.zone === undefined && b.where === undefined) return; }
    if (b.cap !== undefined) { if (!(b.cap === null || (Number.isInteger(b.cap) && b.cap >= 10 && b.cap <= 1_000_000))) no(400, 'cap: how many messages a day one device may send (10 to a million), or null for no such number'); p.about('cap', b.cap ?? 0); if (b.zone === undefined && b.where === undefined) return; } // a trial
    if (b.zone === undefined && b.where === undefined || b.zone !== undefined && !zoneOk(b.zone)) no(400, 'a zone is like Asia/Tokyo');
    if (b.where !== undefined && !spotOk(b.where)) no(400, 'where is [north, east] in degrees, like [35.68, 139.77]');
    if (b.zone !== undefined) p.about('zone', b.zone);
    if (b.where !== undefined) p.about('spot', b.where.map((x) => Number(x.toFixed(2))).join(',')); // to a kilometre: the sun needs no more, and a home is not pointed at
    p.flows.zone(); return;
  }

  // ---- devices ----
  if (top === 'devices') {
    if (at === 'GET devices') return { devices: [...p.devices.values()].map((d) => summary(p, d)) };
    if (at === 'POST devices') {
      if (!LABEL.test(b.name ?? '') || !tagsOk(b.tags ?? []) || !silenceOk(b.silence)) no(400, 'a device needs a name; tags are a list; silence is seconds, from 30 to 30 days');
      if (b.via && !p.devices.has(b.via)) no(400, 'no such relay');
      if (b.dataset && !p.values.sets.has(b.dataset)) no(400, 'no such Dataset');
      if (p.devices.size >= 500) no(409, 'too many devices');
      const made = await p.add({ name: b.name, tags: b.tags ?? [], silence: b.silence ?? null, via: b.via ?? null, dataset: b.dataset });
      p.event(p.devices.get(made.id), 'added', undefined, { by });
      return made; // the key is shown once; only its hash is kept
    }
    const d = here(p.devices, 'device');
    if (at === 'GET devices/.') {
      return { ...summary(p, d), controls: p.controls.of(d), commands: p.run('SELECT * FROM command ORDER BY id DESC LIMIT 200').filter((c) => JSON.parse(c.for_).includes(d.id)).slice(0, 20).map((c) => about({ id: c.id, name: c.name, args: JSON.parse(c.args), created: c.created, expires: c.expires, by: c.by, ...(p.run('SELECT at AS done, result FROM did WHERE command = ? AND device = ?', c.id, d.id)[0] ?? {}) })),
        ...(blind ? {} : { events: p.run('SELECT * FROM event WHERE device = ? ORDER BY id DESC LIMIT 50', d.id).map((e) => event(p, e)) }), said: p.said.list.filter((s) => p.members(s.to).includes(d)).map(({ scope, ...s }) => about(s)) };
    }
    if (method !== 'POST') no(404, 'no such thing');
    if (what === undefined) {
      if ((b.name !== undefined && !LABEL.test(b.name)) || (b.tags !== undefined && !tagsOk(b.tags)) || !silenceOk(b.silence)) no(400, 'a name, a list of tags, or silence in seconds');
      if (b.via && (!p.devices.has(b.via) || b.via === d.id)) no(400, 'no such relay');
      if (b.dataset !== undefined && !p.values.sets.has(b.dataset)) no(400, 'no such Dataset');
      if (b.routes !== undefined && !(b.routes && typeof b.routes === 'object' && Object.entries(b.routes).every(([n, s]) => NAME.test(n) && p.values.sets.has(s)))) no(400, 'routes: a value\'s name, and its Dataset');
      const more = Object.fromEntries(['name', 'tags', 'silence', 'via', 'dataset', 'routes'].filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
      if (!Object.keys(more).length) no(400, 'nothing to change');
      person();
      const l = p.links.get(d.id); if (l && (more.dataset || more.routes)) { p.flush(l.a); l.ws.serializeAttachment(l.a); } // what waits belongs where it went until now
      p.set(d, more); p.event(d, 'changed', more, { by });
      if (more.tags) { p.flows.moved(d); p.send(d.id, p.waiting(d)); } // it may belong elsewhere now
      if (more.tags || more.dataset || more.routes) p.boards.changed();
      return;
    }
    if (what === 'key') { const k = await p.mint(d.id); p.cut(d, 4001, 'key changed'); p.set(d, { key: k.hash, chip: null, got: null, waiting: 0, via: null, entry: null }); p.event(d, 'key changed', undefined, { by }); return { id: d.id, key: k.key }; }
    if (what === 'approve') { p.set(d, { waiting: 0 }); p.event(d, 'approved', undefined, { by }); return; }
    if (what === 'try') return p.visit(d, { state: b.state, now: b.now, events: b.events });
    if (what === 'remove') { for (const c of p.devices.values()) if (c.via === d.id) p.set(c, { via: null }); p.event(d, 'removed', { name: d.name }, { by }); p.removeDevice(d); return; }
    no(404, 'no such thing');
  }
  if (at === 'GET joining') return { keys: p.run('SELECT id, left, until, ask, tags, silence, created, mode, again FROM joining WHERE until IS NULL OR until > ? ORDER BY created', p.now()).map((j) => ({ ...j, ask: j.ask === 1, again: j.again === 1, mode: j.mode ?? 'own', tags: JSON.parse(j.tags) })) };
  if (at === 'POST joining') {
    // A trial (docs/research/entry-variations.ja.md). hours null: it does not end. mode 'name': the devices say only a
    // name and go on with this URL. again: a device that is listed already is given a new URL by itself.
    const { many = 20, hours = 24, ask = false, tags = [], silence, mode = 'own', again = false } = b;
    if (!(Number.isInteger(many) && many >= 1 && many <= 500) || !(hours === null || (hours > 0 && hours <= 24 * 365)) || !tagsOk(tags) || !silenceOk(silence) || !['own', 'name'].includes(mode) || typeof again !== 'boolean' || (again && mode === 'name')) no(400, 'how many (up to 500), for how many hours (up to a year, or null for no end), with which tags, and how the devices come in');
    const j = newId('j'), k = await p.mint(j);
    p.run('INSERT INTO joining (id, key, left, until, ask, tags, silence, created, mode, again) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', j, k.hash, many, hours === null ? null : p.now() + hours * 3600, ask ? 1 : 0, JSON.stringify(tags), silence ?? null, p.now(), mode === 'name' ? 'name' : null, again ? 1 : 0);
    p.event(null, 'joining allowed', { many, hours, tags, mode, again }, { by });
    return { id: j, key: k.key };
  }
  if (at === 'POST joining/remove') { p.run('DELETE FROM joining WHERE id = ?', id); return; }

  // ---- to one, to a group, to all: the same for each ----
  if (at === 'GET desired') return { said: p.said.list.map(({ scope, ...s }) => about(s)) };
  if (at === 'POST desired') { const bad = setOk(b.set); if (bad) no(400, bad); there(b.set);
    if (b.gradually === true) {
      const to = target(b.to), [[key, value], ...more] = Object.entries(b.set);
      if (app || more.length || value === null || key === 'every') no(400, 'little by little: one thing at a time, and by a person');
      if (!p.members(to).some((d) => d.online === 1)) no(409, 'none of them is talking now');
      return p.rollouts.start({ to, key, value, keep: b.keep === true }, by);
    }
    return p.desire({ to: mayProgram(target(b.to), Object.keys(b.set)), set: b.set, keep: b.keep === true }, by); }
  if (at === 'GET rollouts') return { rollouts: p.rollouts.all.map((r) => about({ ...p.rollouts.view(r), by: r.by })) };
  if (at === 'POST rollouts/stop') { if (!p.rollouts.cancel(id)) no(404, 'no such thing under way'); return; }
  if (at === 'POST desired/.' && id === 'unsay') { const to = target(b.to); if (app && p.members(to).some((d) => p.guards.has(d, b.key))) no(403, 'only a person may do this'); p.said.unsay(to, String(b.key ?? '')); for (const d of p.members(to)) p.send(d.id, p.wanted(d)); return; }
  if (at === 'GET controls') return { controls: p.controls.list };
  if (at === 'GET controls/.' && id === 'of') { // a trial: what every one of those who are meant can be operated with, in the same way
    let to = null; try { to = target(JSON.parse(q.to ?? '')); } catch (e) { if (e instanceof No) throw e; no(400, 'to: whoever is meant, as JSON'); }
    const all = p.members(to), lists = all.map((d) => new Map(p.controls.of(d).map(({ from, ...c }) => [JSON.stringify(c), { ...c, from }])));
    return { of: all.length, controls: lists.length ? [...lists[0]].filter(([k]) => lists.every((l) => l.has(k))).map(([k, c]) => ({ ...c, from: lists.every((l) => l.get(k).from === c.from) ? c.from : 'both' })) : [] };
  }
  if (at === 'POST controls') { const defs = controlsOk(b.controls); if (!defs) no(400, 'controls: a list of what can be operated (see controls.js)'); p.controls.set(target(b.to), defs); p.event(null, 'controls changed', { to: b.to, names: defs.map((c) => c.name) }, { by }); return { controls: defs }; }
  if (at === 'POST commands') { const bad = commandOk(b); if (bad) no(400, bad); return p.command({ to: mayProgram(target(b.to), [b.name]), name: b.name, args: b.args ?? null, ttl: b.ttl }, by); }
  if (at === 'GET guards') return { guards: p.guards.list };
  if (at === 'POST guards' || (at === 'POST guards/.' && id === 'remove')) {
    const to = target(b.to), on = !id;
    if (!KEY.test(b.name ?? '') || b.name === 'every') no(400, 'the name of a Command, or of a part of the State');
    if (on && p.guards.list.length >= 100) no(409, 'too many marks');
    p.guards.set(to, b.name, on, by); p.event(null, on ? 'only by hand' : 'no longer only by hand', { to, name: b.name }, { by });
    for (const d of p.members(to)) p.send(d.id, p.wanted(d));
    return;
  }
  if (at === 'GET commands') return { commands: p.run('SELECT id, scope, name, args, created, expires, for_, by FROM command ORDER BY id DESC LIMIT 50').map(({ scope, for_, args, ...c }) => ({ ...about(c), to: toOf(JSON.parse(scope)), args: JSON.parse(args), of: JSON.parse(for_).length, done: p.run('SELECT count(*) AS n FROM did WHERE command = ?', c.id)[0].n })) };
  if (at === 'GET commands/.') {
    const c = p.run('SELECT * FROM command WHERE id = ?', Number(id))[0] ?? no(404, 'no such Command'), did = new Map(p.run('SELECT device, at, result FROM did WHERE command = ?', c.id).map((r) => [r.device, r]));
    return { ...about({ id: c.id, name: c.name, by: c.by, expires: c.expires }), devices: JSON.parse(c.for_).map((d) => ({ id: d, name: p.devices.get(d)?.name ?? null, done: did.get(d)?.at ?? null, result: did.get(d)?.result ? JSON.parse(did.get(d).result) : null })) };
  }
  if (at === 'GET progress') { // of those who are meant, who is as they should be?
    let to; try { to = target(q.to?.[0] === '[' ? JSON.parse(q.to) : q.to ?? 'all'); } catch (e) { if (e instanceof No) throw e; no(400, 'to whom'); }
    const all = p.members(to), not = all.filter((d) => Object.entries(p.wanted(d).desired).some(([k, v]) => JSON.stringify(d.state?.[k]) !== JSON.stringify(v)));
    return { of: all.length, same: all.length - not.length, not: not.map((d) => ({ id: d.id, name: d.name, online: d.online === 1 })) };
  }

  // ---- files for devices: which one a device should have is said like everything else (desired) ----
  if (at === 'GET files') return { files: [...p.files.all.values()].map((f) => ({ ...f, uses: p.files.uses(f.id) })), most: MOST, largest: LARGEST };
  if (at === 'POST files') {
    if (!LABEL.test(q.name ?? '') || !(b instanceof ArrayBuffer) || !b.byteLength || b.byteLength > LARGEST) no(400, `a file needs a name, and is not larger than ${LARGEST} bytes`);
    if (p.files.all.size >= MOST) no(409, 'too many files');
    const f = await p.files.add(q.name, b);
    p.event(null, 'file added', { name: f.name, id: f.id }, { by });
    return { id: f.id, size: f.size };
  }
  if (at === 'POST files/remove') {
    const f = here(p.files.all, 'file');
    if (p.files.uses(id).length) no(409, 'a device should have it, or a Workflow says so');
    p.files.remove(id); p.event(null, 'file removed', { name: f.name, id }, { by }); return;
  }

  // ---- Datasets ----
  if (top === 'datasets') {
    if (at === 'GET datasets') return { datasets: [...p.values.sets.values()].map((s) => ({ ...s, shown: s.shown ? JSON.parse(s.shown) : undefined, names: Object.fromEntries(p.values.names(s.id).map((n) => { const l = [...p.values.latest(s.id, n)].map(([src, [t, v]]) => ({ device: src, t: Math.floor(t), v })).sort((x, y) => y.t - x.t); return [n, l[0] ?? null]; })), from: [...p.devices.values()].filter((d) => d.dataset === s.id || Object.values(d.routes).includes(s.id)).map((d) => d.id) })) };
    if (at === 'POST datasets') { if (!LABEL.test(b.name ?? '')) no(400, 'a Dataset needs a name'); if (p.values.sets.size >= 1000) no(409, 'too many Datasets'); const s = newId('s'); p.addSet(s, b.name); return { id: s }; }
    const s = here(p.values.sets, 'Dataset');
    if (at === 'GET datasets/points') {
      const to = Number(q.to ?? p.now()), from = Number(q.from ?? to - 86400);
      if (!NAME.test(q.name ?? '') || !(from <= to)) no(400, 'which value, from when to when');
      if (to > 1e11 || from > 1e11) no(400, 'from and to are seconds, not milliseconds'); // else the answer would be empty, and nobody would know why
      const east = Number(q.east ?? 0);
      return p.values.read({ set: s.id, name: q.name, from, to, hourly: q.by === 'hour', daily: q.by === 'day' ? (Number.isInteger(east) && Math.abs(east) <= 50400 ? east : 0) : null });
    }
    if (at === 'POST datasets/.') {
      if ((b.name !== undefined && !LABEL.test(b.name)) || (b.days !== undefined && !(b.days === null || (Number.isInteger(b.days) && b.days >= 1 && b.days <= 3650)))) no(400, 'a name, or for how many days values are kept (null: for good)');
      // A trial: how a value is shown. The name stays what the device says ("temp"); people read the label and the unit.
      const shownOk = (v) => v === null || (plain(v) && Object.keys(v).every((k) => ['label', 'unit'].includes(k)) && (v.label === undefined || LABEL.test(v.label)) && (v.unit === undefined || (typeof v.unit === 'string' && /^[^\u0000-\u001f]{1,12}$/.test(v.unit))));
      if (b.shown !== undefined && !(plain(b.shown) && Object.keys(b.shown).length <= 50 && Object.entries(b.shown).every(([n, v]) => NAME.test(n) && shownOk(v)))) no(400, 'shown: for a value, a label and a unit, like {"temp": {"label": "Temperature", "unit": "°C"}} (null: as the device says it)');
      person(); if (b.name !== undefined) s.name = b.name; if (b.days !== undefined) s.days = b.days;
      if (b.shown !== undefined) { const now = { ...(s.shown ? JSON.parse(s.shown) : {}), ...b.shown }; for (const n of Object.keys(now)) if (now[n] === null || !Object.keys(now[n]).length) delete now[n]; s.shown = Object.keys(now).length ? JSON.stringify(now) : null; }
      p.run('UPDATE dataset SET name = ?, days = ?, shown = ? WHERE id = ?', s.name, s.days, s.shown ?? null, s.id); return;
    }
    if (at === 'POST datasets/forget') { // a trial: values that should not be there are taken away again
      const from = Number(b.from), to = Number(b.to);
      if (!NAME.test(b.name ?? '') || !(from >= 0) || !(to >= from)) no(400, 'which name, from when, to when');
      p.flushAll(); // what still waits in a connection is among them
      const gone = p.values.forget(s.id, b.name, from, to); p.event(null, 'values removed', { dataset: s.name, name: b.name, from, to, gone }, { by }); return { gone };
    }
    if (at === 'POST datasets/adjust') { // a trial: a sensor that was off is put right, from one time to another
      const from = Number(b.from), to = Number(b.to), { add = 0, times = 1 } = b;
      if (!NAME.test(b.name ?? '') || !(from >= 0) || !(to >= from) || ![add, times].every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9) || times === 0 || (add === 0 && times === 1)) no(400, 'which name, from when, to when, and what is added to each value ("add") or what it is multiplied by first ("times", not 0)');
      p.flushAll(); const changed = p.values.adjust(s.id, b.name, from, to, add, times); p.event(null, 'values put right', { dataset: s.name, name: b.name, from, to, add, times, changed }, { by }); return { changed };
    }
    if (at === 'POST datasets/write') { // a trial: a person writes a value down, also one of yesterday, with a word on it. Who did stands in the log
      const t = Number(b.time ?? p.now()), now = p.now(), src = b.device ?? 'hand'; // device: written as if that one had said it, so that it counts in what a meter rose by; else it is a line of its own
      if (b.device !== undefined && !p.devices.has(b.device)) no(400, 'no such device');
      if (!NAME.test(b.name ?? '') || typeof b.value !== 'number' || !Number.isFinite(b.value) || !(t > now - 366 * DAY && t <= now + 60) || (b.note !== undefined && !(typeof b.note === 'string' && b.note.length <= 200))) no(400, 'a name, a number, a time (seconds; not later than now, up to a year ago), and maybe a note');
      person(); p.values.keep(s.id, b.name, src, [[t, clean(b.value)]]); p.values.latest(s.id, b.name); p.values.remember(s.id, b.name, src, [Math.floor(t), clean(b.value)]);
      p.event(null, 'value written', { dataset: s.name, name: b.name, ...(b.device ? { device: p.devices.get(src).name } : {}), value: clean(b.value), time: Math.floor(t), ...(b.note?.trim() ? { note: b.note.trim() } : {}) }, { by }); p.toScreens({ device: src, dataset: s.id, name: b.name, t: Math.floor(t), v: clean(b.value) }); return;
    }
    if (at === 'POST datasets/remove') { if ([...p.devices.values()].some((d) => d.dataset === s.id || Object.values(d.routes).includes(s.id))) no(409, 'a device still writes to it'); p.dropSet(s.id); p.event(null, 'dataset removed', { name: s.name }, { by }); return; }
    no(404, 'no such thing');
  }

  // ---- Workflows ----
  if (top === 'flows') {
    /** Settings that may be kept here: they make sense, name what is here, and reach out only where they may. */
    const good = (def) => {
      const bad = wrongWith(def); if (bad) no(400, bad);
      if (SUN.includes(def.when.at) && !p.spot) no(400, 'say first where this Namespace lies (settings: where)');
      if (namesIn(def).some((x) => !p.devices.has(x) && !p.values.sets.has(x))) no(400, 'it names a device or a Dataset that is not here');
      const { hosts, secrets } = who.ai ? { hosts: [], secrets: [] } : reachesOut(def); // looked at when a person says yes to it
      if ((hosts.length || secrets.length) && who.kind !== 'owner') no(403, 'only the owner makes a Workflow that calls another service or uses a Secret');
      const host = hosts.find((h) => !who.hosts?.includes(h)), secret = secrets.find((s) => !who.secrets?.includes(s));
      if (host) no(400, `allow the host ${host} first`); if (secret) no(400, `there is no Secret named ${secret}`);
      for (const s of stepsOf(def)) { const kind = kindOf(s), x = s[kind], shut = ['command', 'desired'].includes(kind) && x.to !== 'this' ? p.guards.closed(x.to, kind === 'command' ? [x.name] : Object.keys(x.set)) : undefined; if (shut !== undefined) no(400, `only a person may do this: ${shut}`); if (kind === 'desired') there(x.set); }
      person(); return def;
    };
    if (at === 'GET flows') return { flows: [...p.flows.all.values()].map((f) => ({ id: f.id, name: f.def.name, enabled: f.enabled === 1, next: f.next, when: f.def.when })) };
    if (at === 'GET flows/.' && id === 'asked') return { asked: p.flows.asked() };
    if (at === 'POST flows') { if (p.flows.all.size >= 200) no(409, 'too many Workflows'); const f = newId('f'); p.flows.save(f, good(b), true); p.event(null, 'workflow added', { id: f, name: b.name }, { by }); return { id: f }; }
    if (at === 'POST flows/.' && id === 'try') { const bad = wrongWith(b); if (bad) no(400, bad); return wouldHave(p, b); }
    const f = here(p.flows.all, 'Workflow');
    if (at === 'GET flows/.') return p.flows.view(id);
    if (method !== 'POST') no(404, 'no such thing');
    if (what === undefined) { p.flows.save(id, good(b), f.enabled === 1); p.event(null, 'workflow changed', { id, name: b.name }, { by }); return; }
    if (what === 'enable') { if (b.on !== true) person(); p.flows.save(id, b.on === true ? good(f.def) : f.def, b.on === true); p.event(null, b.on === true ? 'workflow on' : 'workflow off', { id, name: f.def.name }, { by }); return; }
    if (what === 'start') {
      if (!f.def.when.hand || f.enabled !== 1) no(409, 'this Workflow is not started by hand');
      if (b.data !== undefined && !(plain(b.data) && JSON.stringify(b.data).length <= 1000)) no(400, 'data is a few short parts');
      p.flows.byHand(f, b.data === undefined ? null : brief(b.data)); p.event(null, 'workflow started', { id, name: f.def.name }, { by }); return;
    }
    // A trial: only a person answers what a Workflow asks. A program's key, or an AI's, does not: that is the point of asking.
    if (what === 'answer') { if (!['owner', 'person'].includes(who.kind)) no(403, 'only a person answers'); if (typeof b.yes !== 'boolean') no(400, 'yes: true or false'); if (!p.flows.answer(id, String(b.run ?? ''), by, b.yes)) no(404, 'nothing is asked there'); return; }
    if (what === 'cancel') { if (!p.flows.cancel(id, String(b.run ?? ''))) no(404, 'no such run under way'); return; }
    if (what === 'key') { const k = await p.mint(id); p.flows.hookKey(id, k.hash); return { id, key: k.key }; }
    // A trial: the settings as they were before the last change are put back. They are checked as new ones are (what
    // they name may be gone by now). What they replace becomes "before" in turn: doing it twice undoes it.
    if (what === 'back') { if (!f.before) no(409, 'there is nothing before this'); const was = JSON.parse(f.before); p.flows.save(id, good(was), f.enabled === 1); p.event(null, 'workflow changed', { id, name: was.name, back: true }, { by }); return; }
    if (what === 'remove') { p.flows.remove(id); p.event(null, 'workflow removed', { id, name: f.def.name }, { by }); return; }
    no(404, 'no such thing');
  }

  // ---- Boards ----
  if (top === 'boards') {
    const good = (def) => { const bad = wrongWithBoard(def); if (bad) no(400, bad); person(); return def; };
    if (at === 'GET boards') return { boards: [...p.boards.all.values()].map((x) => ({ id: x.id, board: x.def, rows: p.boards.draw(x) })) };
    if (at === 'POST boards') { if (p.boards.all.size >= 50) no(409, 'too many Boards'); const x = newId('b'); p.boards.save(x, good(b)); return { id: x }; }
    here(p.boards.all, 'Board');
    if (at === 'POST boards/.') { p.boards.save(id, good(b)); return; }
    if (at === 'POST boards/remove') { p.boards.remove(id); return; }
    no(404, 'no such thing');
  }

  // ---- what the owner's AI put before a person (agent.js) ----
  if (at === 'GET asks') return { asks: asks.list(p) };
  if (at === 'POST asks/yes' || at === 'POST asks/no') {
    person(); const x = asks.get(p, id) ?? no(404, 'no such thing is waiting'), name = p.apps.get(x.by)?.name;
    if (what === 'no') { asks.close(p, x.id, 'refused', by); p.event(null, 'refused', { name, path: x.path }, { by }); return; }
    asks.close(p, x.id, 'allowed', by); // first, so that two who say yes at once do it once
    try { const out = await route(p, who, 'POST', x.path.split('/'), x.body, {}); asks.close(p, x.id, 'allowed', by, out ?? { ok: true }); p.event(null, 'allowed', { name, path: x.path }, { by }); return out; } catch (e) { asks.close(p, x.id, 'open', null); throw e; }
  }

  // ---- keys for programs of the owner's own: an app, a script, an AI ----
  if (at === 'GET apps') { const today = Math.floor(p.now() / 86400); return { apps: [...p.apps.values()].map((a) => ({ id: a.id, name: a.name, can: a.can, ai: a.ai === 1, perDay: a.per_day, usedToday: a.day === today ? a.used : 0, created: a.created, last: a.last, hasKey: Boolean(a.key) })) }; }
  if (at === 'POST apps' || at === 'POST apps/key') {
    const had = id && here(p.apps, 'key'), { name = had?.name, can = had?.can ?? 'see', perDay = had?.per_day ?? 1000, ai = had?.ai === 1 } = b;
    if (!LABEL.test(name ?? '') || !['see', 'use'].includes(can) || !(Number.isInteger(perDay) && perDay >= 1 && perDay <= 50_000)) no(400, 'a key needs a name, see or use, and how many requests a day (up to 50000)');
    if (!had && p.apps.size >= 50) no(409, 'too many keys');
    const a = had?.id ?? newId('a'), k = await p.mint(a), row = { id: a, name, key: k.hash, can, per_day: perDay, day: 0, used: 0, created: had?.created ?? p.now(), last: null, ai: ai === true ? 1 : 0 };
    p.leaveApp(a); p.apps.set(a, row); p.run('INSERT OR REPLACE INTO app (id, name, key, can, per_day, day, used, created, last, ai) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ...Object.values(row));
    p.event(null, had ? 'app key changed' : 'app key added', { name, can }, { by });
    return { id: a, key: k.key };
  }
  if (at === 'POST apps/remove') { const a = here(p.apps, 'key'); p.apps.delete(id); p.leaveApp(id); p.run('DELETE FROM app WHERE id = ?', id); p.event(null, 'app key removed', { name: a.name }, { by }); return; }

  // A trial: what one value came to in this place over the last hours, all its Datasets together: so that places can
  // be put side by side (Home asks each). From the rows of the hours: nothing is unpacked.
  if (at === 'GET across') {
    const hours = Number(q.hours ?? 24); if (!NAME.test(q.name ?? '') || !Number.isInteger(hours) || hours < 1 || hours > 168) no(400, 'across: which value (name), over how many hours (1 to 168)');
    const h = Math.floor(p.now() / 3600), [r] = p.run('SELECT sum(n) AS n, min(lo) AS lo, max(hi) AS hi, sum(sum) AS sum, count(DISTINCT dataset) AS sets FROM hours WHERE name = ? AND h > ? AND h <= ?', q.name, h - hours, h);
    return r.n ? { n: r.n, sum: r.sum, mean: r.sum / r.n, lo: r.lo, hi: r.hi, sets: r.sets } : { n: 0, sets: 0 };
  }
  if (at === 'GET notices') return { notices: p.run('SELECT * FROM notice ORDER BY id DESC LIMIT 50').map((n) => ({ ...n, pushed: n.pushed && JSON.parse(n.pushed) })) };
  if (at === 'GET events') return { events: p.run('SELECT * FROM event WHERE id < ? ORDER BY id DESC LIMIT 100', Number(q.before) || 1e15).map((e) => event(p, e)) };
  no(404, 'no such thing');
}
