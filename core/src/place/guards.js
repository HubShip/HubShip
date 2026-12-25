// What only a person may do: open the front door, switch a heater on. The owner marks it: which devices, and the name of
// a Command or of a part of their State. A Workflow and a program are then turned away, whatever they say. A person is
// not; the screen only asks once more.
// It is looked at when something is done, not when a Workflow is written: a device that gets the tag tomorrow is
// covered tomorrow. And to set or to lift a mark moves nothing by itself.
import { meant, same, scopeOf, toOf } from './said.js';

const byProgram = (by) => by[0] === 'f' || by[0] === 'a';

export class Guards {
  constructor(place) { this.place = place; }
  load() { this.list = this.place.run('SELECT * FROM guard ORDER BY rowid').map((g) => ({ to: toOf(g.scope), name: g.name })); }
  has(d, name) { return this.list.some((g) => g.name === name && meant(g.to, d)); }
  forbids(d, name, by) { return byProgram(by) && this.has(d, name); }
  /** The first of these names that only a person may do, to every one of those who are meant. */
  closed(to, names) { const l = this.place.members(to); return l.length ? names.find((n) => l.every((d) => this.has(d, n))) : undefined; }
  set(to, name, on, by) {
    const { said } = this.place, scope = scopeOf(to), value = (d) => said.of(d, name)?.value ?? null, was = this.place.members(to).map((d) => [d, value(d)]);
    if (on) this.place.run('INSERT OR IGNORE INTO guard (scope, name) VALUES (?, ?)', scope, name); else this.place.run('DELETE FROM guard WHERE scope = ? AND name = ?', scope, name);
    this.load();
    // What a program had said no longer counts, or counts again. What each device should be like stays as it was a moment ago.
    for (const [d, v] of was) if (!same(value(d), v)) said.hold(d, name, v, by);
  }
  forget(id) { this.place.run('DELETE FROM guard WHERE scope = ?', id); this.load(); }
}
