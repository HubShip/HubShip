// What is given out little by little: to one, then to a tenth, then to all. It is meant for the program of devices: one
// that does not work should not reach all of them at once.
// It is nothing but saying it (said.js): to the few by name, and in the end to everyone who is meant, as if it had been
// said at once. It goes on when each of the few has it, says so in its State, and goes on talking for a while. It stops
// when one of them tells that it failed (an Event "…-failed" that names the value), goes silent, or does not have it in
// time. Then the few are told again what they were told before, nobody else gets it, and people hear of it.
import { newId } from './keys.js';
import { narrower, same, scopeOf, toOf } from './said.js';

const CALM = 600, PATIENCE = 3600; // seconds: all is well for so long, then on; so long, and as long as they may be silent, to have it

export class Rollouts {
  constructor(place) { this.place = place; }
  load() { this.all = this.place.run('SELECT * FROM rollout ORDER BY rowid').map((r) => ({ ...r, to: toOf(r.scope), value: JSON.parse(r.value), told: JSON.parse(r.told), keep: r.keep === 1 })); }
  #save(r) { this.place.run('INSERT OR REPLACE INTO rollout (id, scope, key, value, keep, by, stage, told, since, sure) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', r.id, r.scope, r.key, JSON.stringify(r.value), r.keep ? 1 : 0, r.by, r.stage, JSON.stringify(r.told), r.since, r.sure); this.#show(); }
  #show() { this.place.toScreens({ rollouts: this.all.map((r) => this.view(r)) }); }
  #end(r, how, data) { this.all = this.all.filter((x) => x !== r); this.place.run('DELETE FROM rollout WHERE id = ?', r.id); this.#show(); this.place.event(null, how, { to: r.to, [r.key]: r.value, ...data }, { by: r.by }); }
  #so(r, d) { return same(d.state?.[r.key], r.value); }
  /** Those it is for: not an exception that is to stay as it is. */
  #meant(r) { return this.place.members(r.to).filter((d) => { const s = r.keep && this.place.said.of(d, r.key); return !s || !narrower(s.to, r.to) || same(s.value, r.value) || r.told.some(([id]) => id === d.id); }); }
  #few(r) { return r.told.map(([id]) => this.place.devices.get(id)).filter(Boolean); }

  start({ to, key, value, keep }, by) {
    const r = { id: newId('r'), scope: scopeOf(to), to, key, value, keep, by, stage: 0, told: [], since: this.place.now(), sure: null };
    this.overruled(to, [key]);
    this.all.push(r); this.place.event(null, 'rollout started', { to, [key]: value }, { by });
    this.#next(r);
    return this.view(r);
  }
  /** The next few; or, after two rounds, or when hardly anyone is left, all. */
  #next(r) {
    const { place } = this, all = this.#meant(r), left = all.filter((d) => !this.#so(r, d) && !r.told.some(([id]) => id === d.id)), few = r.stage === 0 ? 1 : Math.ceil(all.length / 10);
    if (r.stage > 1 || left.length <= few || (r.stage === 1 && few === 1)) {
      place.desire({ to: r.to, set: { [r.key]: r.value }, keep: r.keep }, r.by, 0, true);
      for (const d of this.#few(r)) if (r.to !== d.id) place.said.unsay(d.id, r.key); // what was said to all of them holds for them too
      return this.#end(r, 'rollout finished');
    }
    // Those that talk most often come first: they are heard of soonest.
    for (const d of left.sort((a, b) => (b.online === 1) - (a.online === 1) || place.silence(a) - place.silence(b)).slice(0, few)) {
      const own = place.said.list.find((s) => s.scope === d.id && s.key === r.key);
      r.told.push([d.id, own ? { value: own.value, by: own.by } : null]);
      place.said.set({ to: d.id, set: { [r.key]: r.value } }, r.by, place.now(), 0); place.send(d.id, place.wanted(d));
    }
    r.stage++; r.since = place.now(); r.sure = null; this.#save(r);
  }
  #patience(r) { return PATIENCE + Math.max(0, ...this.#few(r).map((d) => this.place.silence(d))); }
  /** How is it going? Asked after everything that happens. */
  look() {
    const now = this.place.now();
    for (const r of [...this.all]) {
      const few = this.#few(r), out = few.find((d) => d.online === 0), not = few.find((d) => !this.#so(r, d));
      if (out) this.#stop(r, out, 'it is silent');
      else if (not) { if (r.sure !== null) { r.sure = null; this.#save(r); } if (now >= r.since + this.#patience(r)) this.#stop(r, not, 'it does not have it in time'); }
      else if (r.sure === null) { r.sure = now; this.#save(r); }
      else if (now >= r.sure + CALM) this.#next(r);
    }
  }
  due() { return this.all.map((r) => (r.sure === null ? r.since + this.#patience(r) : r.sure + CALM)); }
  /** A device tells that something went wrong, and names what. */
  event(d, type, data) { if (type.endsWith('-failed')) for (const r of [...this.all]) if (r.told.some(([id]) => id === d.id) && Object.values(data).some((v) => same(v, r.value))) this.#stop(r, d, 'it failed'); }
  #back(r) {
    const { said } = this.place;
    for (const [id, was] of r.told) { const d = this.place.devices.get(id); if (!d) continue; if (was) said.hold(d, r.key, was.value, was.by); else said.unsay(id, r.key); this.place.send(id, this.place.wanted(d)); }
  }
  #stop(r, d, why) {
    const name = this.place.files.all.get(r.value)?.name ?? `${r.key}: ${JSON.stringify(r.value)}`;
    this.#back(r); this.#end(r, 'rollout stopped', { device: d.name, why });
    this.place.notify({ id: r.id, def: { name: 'HubShip' } }, `Giving out ${name} was stopped: it did not work on ${d.name}.`, ['rollout', name, d.name]);
  }
  /** A person thinks better of it. */
  cancel(id) { const r = this.all.find((x) => x.id === id); if (!r) return false; this.#back(r); this.#end(r, 'rollout stopped', { why: 'by hand' }); return true; }
  /** Something else is said to some of them about the same thing: that was said last, so it counts, and this ends. */
  overruled(to, keys) { const l = this.place.members(to); for (const r of [...this.all]) if (keys.includes(r.key) && this.place.members(r.to).some((d) => l.includes(d))) this.#end(r, 'rollout stopped', { why: 'something else was said' }); }
  view(r) { const all = this.#meant(r); return { id: r.id, to: r.to, key: r.key, value: r.value, of: all.length, told: r.told.length, same: all.filter((d) => this.#so(r, d)).length, since: r.since, next: this.all.includes(r) && r.sure !== null ? r.sure + CALM : null }; }
}
