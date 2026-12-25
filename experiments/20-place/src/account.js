// The same hub, for the account, and one thing more: it writes a row each time it comes into memory, so that it can be
// said how often it really slept.
import worker from './index.js';
import { Place as Hub } from './place.js';
export class Place extends Hub {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql.exec('CREATE TABLE IF NOT EXISTS woke (n INTEGER PRIMARY KEY, at REAL, links INTEGER, round TEXT)');
    this.sql.exec('INSERT INTO woke (at, links, round) VALUES (?, ?, ?)', Date.now() / 1000, this.links.size, env.ROUND ?? '');
  }
  do_woke() { const [r] = this.sql.exec('SELECT count(*) AS times, max(links) AS links FROM woke').toArray(); r.rounds = this.sql.exec('SELECT round, count(*) AS times, min(at) AS at, max(links) AS links FROM woke GROUP BY round').toArray(); r.told = Object.fromEntries(this.sql.exec('SELECT what, count(*) AS n FROM log GROUP BY what').toArray().map((x) => [x.what, x.n])); return { ...r, bytes: this.sql.databaseSize }; }
  /** Every value of every store, from the rows and from what still waits: to count what was lost or came twice. */
  do_all({ stores, from, to }) { return stores.map((store) => this.do_read({ store, from, to }).map((p) => p[1])); }
}
/** /p/<name>/… is the same hub with an Object of another name, so that checks can run side by side. */
export default {
  fetch(request, env) {
    const m = /^\/p\/([\w-]{1,20})(\/.*)$/.exec(new URL(request.url).pathname);
    if (!m) return new Response('not found\n', { status: 404 });
    return worker.fetch(new Request(new URL(m[2], request.url), request), { ...env, PLACE: { getByName: () => env.PLACE.getByName(m[1]) } });
  },
};
