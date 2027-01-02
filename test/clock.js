// Only for the tests: the product as it is, with a clock that can be moved on instead of waited for (test/uses.test.mjs).
// Everything in it asks Date for the time, so Date is what is moved. The alarm of the Object is given in the moved time.
import entrance, { HubShip as Real } from '../core/src/index.js';
export { Home, Place } from '../core/src/index.js';
const Clock = Date; let shift = 0;
globalThis.Date = class extends Clock { constructor(...a) { if (a.length) super(...a); else super(Clock.now() + shift); } static now() { return Clock.now() + shift; } };

export class HubShip extends Real {
  constructor(ctx, env) {
    shift = ctx.storage.kv.get('clock') ?? 0;
    const { storage } = ctx, set = storage.setAlarm.bind(storage), is = storage.getAlarm.bind(storage);
    storage.setAlarm = (at) => set(Number(at) - shift); storage.getAlarm = async () => { const at = await is(); return at === null ? null : at + shift; };
    super(ctx, env);
    const { sql } = this, asked = this.asked = []; this.sql = { exec: (...a) => { const c = sql.exec(...a); asked.push(c); return c; }, get databaseSize() { return sql.databaseSize; } };
  }
  #to(time) { shift += time - Date.now(); this.ctx.storage.kv.put('clock', shift); }
  /** How many rows were read and written since this was last asked. */
  rows() { const r = { read: 0, written: 0 }; for (const c of this.asked.splice(0)) { r.read += c.rowsRead; r.written += c.rowsWritten; } return r; }
  /** Lets time pass: every alarm on the way rings at its own time. */
  async skip(ms) {
    const end = Date.now() + ms; let rang = 0;
    for (let at; (at = await this.ctx.storage.getAlarm()) !== null && at <= end; rang++) { await this.ctx.storage.deleteAlarm(); if (at > Date.now()) this.#to(at); await this.alarm(); }
    const at = await this.ctx.storage.getAlarm(); if (end > Date.now()) this.#to(end); if (at !== null) this.ctx.storage.setAlarm(at);
    return { now: Date.now(), rang };
  }
}
export default { async fetch(request, env) {
  const url = new URL(request.url); if (url.pathname !== '/console/-clock') return entrance.fetch(request, env);
  if (url.searchParams.has('rows')) return Response.json(await env.HUBSHIP.getByName('hubship').rows());
  return Response.json(await env.HUBSHIP.getByName('hubship').skip(Number(url.searchParams.get('ms'))));
} };
