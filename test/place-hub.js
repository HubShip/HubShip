// Only for the tests: a place whose clock can be moved, a stand-in for Home, and a way to call both. What a test asks
// for later is kept in storage: on a busy machine ten seconds pass between two steps, and then an Object is out of memory.
import { DurableObject } from 'cloudflare:workers';
import { Place as Real } from '../core/src/place/place.js';
import { program, road } from '../core/src/place/road.js';
import { inValue } from '../core/src/shape.js';

export class Place extends Real {
  now() { return Date.now() / 1000 + Number(this.settings?.get('shift') ?? 0); }
  /** Lets time pass: every alarm on the way rings at its own time. */
  async skip(s) {
    const end = this.now() + s, to = (t) => this.about('shift', Number(this.about('shift') ?? 0) + (t - this.now()));
    for (await this.after(); this.next <= end; ) { to(Math.max(this.next, this.now())); await this.alarm(); }
    to(end); await this.after();
  }
  /** The same, and how many rows the place itself wrote on the way: not those with which the clock is moved here. */
  async quiet(s) {
    const end = this.now() + s, to = (t) => { this.about('shift', Number(this.about('shift') ?? 0) + (t - this.now())); }; let rows = 0, rang = 0; const all = this.written;
    for (await this.after(); this.next <= end; ) { to(Math.max(this.next, this.now())); const before = this.written; await this.alarm(); rows += this.written - before; rang++; }
    to(end); return { rows, rang, wrote: this.written - all };
  }
  time() { return this.now(); }
  run(q, ...a) { const before = this.written, was = this.read, rows = super.run(q, ...a), more = this.written - before, looked = this.read - was; if (more) this.ctx.storage.kv.put('rows', (this.ctx.storage.kv.get('rows') ?? 0) + more); if (looked) this.looked = (this.looked ?? this.ctx.storage.kv.get('reads') ?? 0) + looked; return rows; }
  async after() { const was = this.alarmAt; await super.after(); if (this.alarmAt !== was) this.ctx.storage.kv.put('rows', (this.ctx.storage.kv.get('rows') ?? 0) + 1); } // setting the clock is billed as a row, too
  rows() { return this.ctx.storage.kv.get('rows') ?? 0; }
  /** What has been used so far (a trial: test/flood.test.mjs): calls that reached this Object by a road for devices, rows read, rows written. */
  counts() { if (this.looked !== undefined) this.ctx.storage.kv.put('reads', this.looked); return { calls: this.ctx.storage.kv.get('calls') ?? 0, read: this.ctx.storage.kv.get('reads') ?? 0, written: this.rows() }; } // kept in storage: the Object may sleep between two questions. Rows read are put there only here, so they are right as long as it did not sleep in between
  #called() { this.ctx.storage.kv.put('calls', (this.ctx.storage.kv.get('calls') ?? 0) + 1); }
  async post(...a) { this.#called(); return super.post(...a); }
  async postNamed(...a) { this.#called(); return super.postNamed(...a); }
  async join(...a) { this.#called(); return super.join(...a); }
  raw(q, ...a) { return this.run(q, ...a); }
  async out() { return (await new Response(this.exportStream()).text()).trim().split('\n').map((l) => JSON.parse(l)); }
  async into(lines) { await this.importBegin(lines[0].schema); this.importPage(lines.slice(1, -1)); await this.importEnd(); }
}
export class Home extends DurableObject {
  get said() { return [...this.ctx.storage.kv.list({ prefix: 'said ' })].map(([, m]) => m); }
  #keep(m) { const n = (this.ctx.storage.kv.get('n') ?? 0) + 1; this.ctx.storage.kv.put('n', n); this.ctx.storage.kv.put(`said ${String(n).padStart(9, '0')}`, m); }
  push(m) { this.#keep(m); return { sent: 1 }; }
  signed({ said }) { return said.includes('sha256=good'); } // the real one opens the Secret and compares (call.test.mjs)
  call(m) {
    this.#keep(m);
    if (m.url.includes('open-meteo')) return { status: 200, kept: { temp: 7.5, rain: 0.4 } }; // what the guide's Workflows call (recipes.test.mjs)
    if (m.url.includes('judge.example')) return { status: 200, kept: { ok: false, why: '平均より高い' } };
    if (m.url.includes('never')) throw new Error('it answered 503');
    if (m.url.includes('weather')) return { status: 200, kept: { temp: 7.5 + this.said.filter((x) => x.url?.includes('weather')).length, sky: 'clear' } }; if (m.url.includes('forecast')) return { status: 200, kept: { rain: m.url.includes('rainy') } }; if (m.url.includes('refuses')) return { final: 'it answered 400' }; if (m.url.includes('later') && this.said.filter((x) => x.key === m.key).length < 3) throw new Error('it answered 503');
    return { status: 200 };
  }
  what(ns) { return this.said.filter((m) => m.ns === ns || m.key?.includes(ns)); }
}
const nothing = () => new Response('not found\n', { status: 404 });
export default {
  async fetch(request, env) {
    const [, first, ns, call] = new URL(request.url).pathname.split('/');
    if (first !== 't') return ns ? program(request, env, first, ns, Object.fromEntries(new URL(request.url).searchParams), nothing) : road(request, env, first, nothing);
    const o = ns === 'home' ? env.HOME.getByName('home') : env.PLACE.getByName(ns);
    try { return Response.json({ out: (await o[call](...(await request.json()).map((a) => (a?.$bytes === undefined ? a : inValue(a).buffer)))) ?? null }); } catch (e) { return Response.json({ threw: e.message }); }
  },
};
