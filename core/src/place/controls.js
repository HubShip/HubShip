// A trial (docs/research/methods-by-function.ja.md, chapter 18): what can be operated on a device, in one form, written
// by either side. People write it here, for one device, a group or all (so it is there before a device has come);
// a device says it itself, and says it again whenever what it can do has changed. A screen that knows nothing about
// the device draws its buttons and switches from this.
//   { name, kind: 'command', label?, part?, confirm?, args?: [{ name, type, label?, min?, max?, step?, options? }] }
//   { name, kind: 'state', type: 'switch' | 'number' | 'select' | 'text', label?, part?, confirm?, min?, max?, step?, options? }
// A press sends what was there before: a Command, or one item of what the device should be like. Nothing here is
// checked against a press: a device that cannot do it (any more) says so in its answer.
import { meant, narrower, scopeOf, toOf } from './said.js';

const WORD = /^[\w.:-]{1,40}$/, TYPES = ['switch', 'number', 'select', 'text'];
const text = (v, most) => (typeof v === 'string' && v.length <= most && !/[\u0000-\u001f]/.test(v) ? v : undefined);
const number = (v) => (Number.isFinite(v) ? v : undefined);
const shape = (c) => {
  if (!TYPES.includes(c.type)) return null;
  const options = c.type === 'select' && Array.isArray(c.options) && c.options.length >= 1 && c.options.length <= 20 && c.options.every((o) => text(o, 40) !== undefined || Number.isFinite(o)) ? c.options : undefined;
  if (c.type === 'select' && !options) return null;
  return { type: c.type, ...(options ? { options } : {}), ...(c.type === 'number' ? { min: number(c.min), max: number(c.max), step: number(c.step) } : {}) };
};
/** The list as it is kept: only what is known, and text that is nothing but text. Null: not a list of this kind. */
export function controlsOk(list) {
  if (!Array.isArray(list) || list.length > 40) return null;
  const out = [];
  for (const c of list) {
    if (c === null || typeof c !== 'object' || !WORD.test(c.name ?? '') || !['command', 'state'].includes(c.kind)) return null;
    const common = { name: c.name, kind: c.kind, label: text(c.label, 60), part: text(c.part, 40), ...(c.confirm === true ? { confirm: true } : {}) };
    if (c.kind === 'state') { const s = shape(c); if (!s) return null; out.push({ ...common, ...s }); continue; }
    const args = c.args === undefined ? [] : c.args;
    if (!Array.isArray(args) || args.length > 8) return null;
    const read = args.map((a) => (a !== null && typeof a === 'object' && WORD.test(a.name ?? '') && shape(a) ? { name: a.name, label: text(a.label, 60), ...shape(a) } : null));
    if (read.includes(null)) return null;
    out.push({ ...common, ...(read.length ? { args: read } : {}) });
  }
  const clean = JSON.parse(JSON.stringify(out)); // without what was left undefined
  return JSON.stringify(clean).length <= 4000 ? clean : null;
}

export class Controls {
  constructor(place) { this.place = place; }
  load() { this.list = this.place.run('SELECT * FROM control ORDER BY rowid').map((c) => ({ to: toOf(c.scope), defs: JSON.parse(c.defs) })); }
  set(to, defs) {
    const scope = scopeOf(to);
    if (defs.length) this.place.run('INSERT INTO control (scope, defs) VALUES (?, ?) ON CONFLICT (scope) DO UPDATE SET defs = excluded.defs', scope, JSON.stringify(defs)); else this.place.run('DELETE FROM control WHERE scope = ?', scope);
    this.load();
  }
  forget(id) { this.place.run('DELETE FROM control WHERE scope = ?', id); this.load(); }
  /** What one device can be operated with: what it says itself, then what people wrote, the narrower over the wider.
   *  The same name in the same part is one thing, and what people wrote stands. */
  of(d) {
    const all = new Map(), key = (c) => `${c.part ?? ''} ${c.kind} ${c.name}`;
    for (const c of d.can ?? []) all.set(key(c), { ...c, from: 'device' });
    for (const { defs } of this.list.filter((c) => meant(c.to, d)).sort((a, b) => (narrower(a.to, b.to) ? 1 : narrower(b.to, a.to) ? -1 : 0))) for (const c of defs) all.set(key(c), { ...c, from: 'place' });
    return [...all.values()];
  }
}
