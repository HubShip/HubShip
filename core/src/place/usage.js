// What this place has really used today, and used yesterday, of what Cloudflare gives for a day. Counting must not use
// up what it counts, so no row is written for it: a device's part goes along in what is written for that device anyway
// (its row at a visit, its connection's memory at a message). What belongs to no device is written now and then.
// Not counted: what never reaches a place (someone who knocks with a wrong key, the pages of the screen).
import { FREE } from '../budget.js';
import { DAY } from './values.js';
// w: requests to the Worker, o: to an Object, m: messages on a connection (20 count as one request), r: rows written,
// q: rows read (a trial: the free plan gives five million a day, and when they are gone an Object does not wake)
const NONE = { w: 0, o: 0, m: 0, r: 0, q: 0 }, KEYS = Object.keys(NONE), GIVEN = { ...FREE, rowsRead: 5_000_000 };
// What one place may hold on the free plan, in bytes (a trial: told at eight tenths, like the day's allowance).
export const ROOM = 1_000_000_000;
const plus = (x, y) => Object.fromEntries(KEYS.map((k) => [k, (x[k] ?? 0) + (y?.[k] ?? 0)]));
const shown = ({ w, o, m, r, q }) => ({ workerRequests: w, objectRequests: Math.ceil(o + m / 20), rowsWritten: r, rowsRead: q ?? 0 });
const share = (u) => Math.max(...Object.entries(shown(u)).map(([k, v]) => v / GIVEN[k]));
export const TIGHT = 0.8;

export class Usage {
  constructor(place) { this.place = place; this.mark = 0; this.markRead = 0; }
  load() { this.own = JSON.parse(this.place.about('used') ?? 'null'); this.open = { ...NONE }; }
  get today() { return Math.floor(this.place.now() / DAY); }
  /** A count as it stands today: yesterday's is kept beside it, anything older is gone. */
  #turn(u) { const day = this.today; return u?.day === day ? u : { day, ...NONE, ...(u?.day === day - 1 ? { was: plus(NONE, u) } : {}) }; }
  /** Rows written since the last time anyone asked, and so many that are just about to be. */
  #rows(more = 0) { const n = this.place.written - this.mark + more; this.mark = this.place.written + more; return n; }
  /** Rows read since the last time anyone asked. */
  #read() { const n = this.place.read - this.markRead; this.markRead = this.place.read; return n; }
  /** For a device: what it has used by now, to be put where it is written anyway. row: it is a row, and counts too. */
  of(d, what, row = false) { const u = this.#turn(d.used); return (d.used = { ...u, ...plus(u, { ...what, r: this.#rows(row ? 1 : 0), q: this.#read() }) }); }
  /** For the place itself. */
  add(what) { this.open = plus(this.open, what); }
  /** What the programs with a key have asked is counted with their keys (place.js, app()), and taken from there: one
   *  that reads once a minute finds this place asleep each time, and what is only in memory here never got written. */
  #apps(day) { const n = [...this.place.apps.values()].reduce((x, a) => x + (a.day === day ? a.used : 0), 0); return { ...NONE, w: n, o: n }; }
  /** A key begins a new day: what it asked yesterday goes to yesterday. */
  late(n) { this.own = this.#turn(this.own); this.own.was = plus(this.own.was ?? NONE, { w: n, o: n }); this.place.about('used', JSON.stringify(this.own)); }
  /** At the end of whatever happened: the rest is the place's own. */
  settle() {
    const r = this.#rows(), q = this.#read(); if (r || q) this.add({ r, q });
    if (this.open.r < 5 && this.open.o < 20) return;
    this.own = this.#turn(this.own); Object.assign(this.own, plus(this.own, { ...this.open, r: this.open.r + 2 })); this.open = { ...NONE };
    this.place.about('used', JSON.stringify(this.own)); this.#rows();
  }
  /** Today and yesterday (null: nothing is known of it), and which devices used the most today. */
  view() {
    const all = [...this.place.devices.values()].map((d) => ({ d, u: this.#turn(d.used) })), own = this.#turn(this.own), was = [...all.map((x) => x.u.was), own.was].filter(Boolean), before = this.#apps(this.today - 1); if (before.w) was.push(before);
    const today = all.reduce((x, { u }) => plus(x, u), plus(plus(own, this.open), this.#apps(this.today)));
    return { today: shown(today), yesterday: was.length ? shown(was.reduce((x, y) => plus(x, y), NONE)) : null, share: share(today),
      most: all.map(({ d, u }) => ({ id: d.id, name: d.name, percent: Math.round(share(u) * 1000) / 10 })).filter((x) => x.percent >= 0.1).sort((x, y) => y.percent - x.percent).slice(0, 5) };
  }
  /** Most of the room a place has is taken: told once a day, in percent. */
  full() {
    const day = this.today, now = this.place.sql.databaseSize / ROOM; if (this.toldFull === day || now < TIGHT) return null;
    this.toldFull = day; if (Number(this.place.about('full told')) === day) return null;
    this.place.about('full told', day); return Math.round(now * 100);
  }
  /** Most of the day's allowance is gone, by this place alone: told once a day. */
  tight() {
    const day = this.today, at = this.place.now(); if (this.told === day || at - (this.looked ?? 0) < 60) return null; // adding up all devices at every message would be much
    this.looked = at;
    const now = this.view().share; if (now < TIGHT) return null;
    this.told = day; if (Number(this.place.about('used told')) === day) return null;
    this.place.about('used told', day); return Math.round(now * 100);
  }
}
