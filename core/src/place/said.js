// Who is meant, and what they should be like.
//   to    'all'   |   ['2号店', '画面']: every device that has all of these tags   |   'd…': one device
// One device, a group and all of them are named in the same way, everywhere.
//
// What a device should be like is worked out from what was said, and to whom: a saying to a group is one row, however
// many it has, and it holds for those who join later. There is one rule: what was said last wins. Two things soften it,
// and both work by saying the older thing once more, right after:
//   - "keep": leave the exceptions (whoever was told something else more narrowly) as they are
//   - a hand: what a person set a moment ago is not overruled by a Workflow
// Check 22 compared this with "the narrower wins".
export const meant = (to, d) => to === 'all' || (Array.isArray(to) ? to.every((t) => d.tags.includes(t)) : to === d.id);
export const scopeOf = (to) => (Array.isArray(to) ? JSON.stringify([...new Set(to)].sort()) : to);
export const toOf = (scope) => (scope[0] === '[' ? JSON.parse(scope) : scope);
export const TAG = /^[^\u0000-\u001f"#,]{1,40}$/;
export const toOk = (to) => to === 'all' || (Array.isArray(to) ? to.length > 0 && to.length <= 5 && to.every((t) => typeof t === 'string' && TAG.test(t)) : /^d[\w-]{11}$/.test(to ?? ''));
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const narrower = (a, b) => { const w = (to) => (to === 'all' ? 0 : Array.isArray(to) ? to.length : 99); return w(a) > w(b); };
export const HANDS_OFF = 900; // seconds a Workflow leaves alone what a person has just set
export const byPerson = (by) => by[0] !== 'f';

export class Said {
  constructor(place) { this.place = place; }
  load() { this.list = this.place.run('SELECT * FROM said ORDER BY ord').map((s) => ({ ...s, to: toOf(s.scope), value: JSON.parse(s.value) })); }
  #say(s) {
    const ord = (this.list.at(-1)?.ord ?? 0) + 1;
    this.list = this.list.filter((x) => !(x.scope === s.scope && x.key === s.key));
    this.list.push({ ...s, ord });
    this.place.run('INSERT INTO said (scope, key, value, ord, at, by, depth) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (scope, key) DO UPDATE SET value = excluded.value, ord = excluded.ord, at = excluded.at, by = excluded.by, depth = excluded.depth', s.scope, s.key, JSON.stringify(s.value), ord, s.at, s.by, s.depth);
  }
  /** Does it count for this device? Not if a program says what only a person may (guards.js). */
  #counts(s, d) { return meant(s.to, d) && !this.place.guards.forbids(d, s.key, s.by); }
  /** The saying that counts for this device and this key. */
  of(d, key) { return this.list.findLast((s) => s.key === key && this.#counts(s, d)); }
  desired(d) { const out = {}; for (const s of this.list) if (this.#counts(s, d)) { if (s.value === null) delete out[s.key]; else out[s.key] = s.value; } return out; }
  /** Says it. person: a Workflow says it, but a person's own act (a button) started it. Returns who was left as they were (left: a hand, guarded: only a person may), and what changed for whom
   *  because something else was said before. */
  set({ to, set, keep = false, person = false }, by, now, depth) {
    const scope = scopeOf(to), left = [], guarded = [], changes = [];
    for (const [key, value] of Object.entries(set)) {
      const again = new Map(); let all = 0, hands = 0;
      for (const d of this.place.members(to)) {
        const was = this.of(d, key); all++;
        if (this.place.guards.forbids(d, key, by)) { guarded.push(d.name); hands++; if (was?.scope === scope) again.set(d.id, { ...was, scope: d.id, to: d.id }); continue; }
        if (!was || same(was.value, value)) continue;
        if (!byPerson(by) && !person && byPerson(was.by) && now - was.at < HANDS_OFF) { again.set(d.id, { ...was, scope: d.id, to: d.id }); hands++; left.push(d.name); }
        else if (was.scope === scope) continue;
        else if (keep && narrower(was.to, to)) again.set(was.scope, was);
        else changes.push({ device: d.name, key, was: was.value, saidTo: was.to });
      }
      if (all && hands === all) continue; // every one of them is a person's: nothing is said
      this.#say({ scope, to: toOf(scope), key, value, at: now, by, depth });
      for (const s of again.values()) this.#say(s);
    }
    return { left, guarded, changes };
  }
  /** Says to one device what is so already, in the name of a person. */
  hold(d, key, value, by) { this.#say({ scope: d.id, to: d.id, key, value, at: this.place.now(), by, depth: 0 }); }
  /** Takes a saying back: what was said before it, to others too, counts again. */
  unsay(to, key) { const scope = scopeOf(to); this.list = this.list.filter((x) => !(x.scope === scope && x.key === key)); this.place.run('DELETE FROM said WHERE scope = ? AND key = ?', scope, key); }
  forget(id) { this.list = this.list.filter((x) => x.scope !== id); this.place.run('DELETE FROM said WHERE scope = ?', id); }
}
