// Boards: values put in order and shown on devices' screens. { "of": T | "in": [Datasets], "point": "guests",
//   "how": "last" | "sum", "order": "high" | "low" | "name", "total": true, "top": 10, "gap": 5, "to": T }
// A Board is drawn again when a value it shows has changed, at most once every "gap" seconds.
import { toOk, meant, same } from './said.js';
import { NAME } from './values.js';

export function wrongWithBoard(b) {
  if (!b || typeof b !== 'object' || typeof b.name !== 'string' || !b.name.trim() || b.name.length > 60) return 'a Board needs a name';
  if (!NAME.test(b.point ?? '') || (b.in === undefined) === (b.of === undefined)) return 'which values: "of" or "in", and which one';
  if (b.in !== undefined ? !Array.isArray(b.in) || !b.in.length || b.in.length > 100 || b.in.some((s) => !/^s[\w-]{11}$/.test(s)) : !toOk(b.of)) return 'which values: "of" or "in"';
  if (![undefined, 'last', 'sum'].includes(b.how) || ![undefined, 'high', 'low', 'name'].includes(b.order) || ![undefined, true, false].includes(b.total)) return 'how is last or sum, order is high, low or name';
  if ((b.top !== undefined && !(Number.isInteger(b.top) && b.top >= 1 && b.top <= 50)) || (b.gap !== undefined && !(b.gap >= 1 && b.gap <= 3600))) return 'top is up to 50, gap is seconds';
  return toOk(b.to) ? null : 'on which devices';
}
export class Boards {
  constructor(place) { this.place = place; }
  // shown: what the devices have. at: when to draw again; 0 not at all; null not known, after a sleep: see tick().
  load() { this.all = new Map(this.place.run('SELECT * FROM board').map((b) => [b.id, { id: b.id, def: JSON.parse(b.def), shown: null, at: null }])); }
  save(id, def) { this.place.run('INSERT OR REPLACE INTO board (id, name, def, created) VALUES (?, ?, ?, ?)', id, def.name, JSON.stringify(def), this.place.now()); this.all.set(id, { id, def, shown: null, at: this.place.now() }); }
  remove(id) { const b = this.all.get(id); this.all.delete(id); this.place.run('DELETE FROM board WHERE id = ?', id); for (const d of this.place.members(b.def.to)) this.place.send(d.id, { show: { [b.def.name]: null } }); }
  #sets(b) { return b.def.in ?? [...new Set(this.place.members(b.def.of).map((d) => this.place.where(d, b.def.point)))]; }
  draw(b) {
    const { how = 'last', order = 'high', total, top = 10, point } = b.def;
    const all = this.#sets(b).map((s) => { const l = [...this.place.values.latest(s, point).values()].sort((x, y) => x[0] - y[0]).map((p) => p[1]); return [this.place.values.sets.get(s)?.name ?? '?', l.length ? (how === 'sum' ? l.reduce((x, y) => x + y, 0) : l.at(-1)) : null]; });
    if (total) return [[b.def.name, all.reduce((x, [, v]) => x + (v ?? 0), 0)]];
    const far = order === 'low' ? Infinity : -Infinity;
    return all.sort((x, y) => (order === 'name' ? x[0].localeCompare(y[0]) : order === 'low' ? (x[1] ?? far) - (y[1] ?? far) : (y[1] ?? far) - (x[1] ?? far))).slice(0, top);
  }
  for(d) { const l = [...this.all.values()].filter((b) => meant(b.def.to, d)); return l.length ? Object.fromEntries(l.map((b) => [b.def.name, this.draw(b)])) : null; }
  value(set, name, now) { for (const b of this.all.values()) if (b.def.point === name && !b.at && this.#sets(b).includes(set)) b.at = now + (b.def.gap ?? 5); }
  /** Devices have come, gone or moved: what a Board shows may be different, and on whom. */
  changed() { for (const b of this.all.values()) b.at = this.place.now(); }
  due() { return [...this.all.values()].filter((b) => b.at).map((b) => b.at); }
  /** After a sleep it is not known whether a Board is behind. But if it was, the alarm for it was set and kept, and this
   *  is it, or one that came sooner: so it is drawn. Once too often is harmless, and costs no row. */
  tick(now) {
    for (const b of this.all.values()) if (b.at === null || (b.at && b.at <= now)) {
      b.at = 0; const rows = this.draw(b);
      if (same(rows, b.shown)) continue;
      b.shown = rows;
      for (const d of this.place.members(b.def.to)) this.place.send(d.id, { show: { [b.def.name]: rows } });
      this.place.toScreens({ show: { [b.def.name]: rows } });
    }
  }
}
