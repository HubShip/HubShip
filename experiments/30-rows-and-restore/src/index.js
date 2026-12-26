// Check 30: how Cloudflare counts the rows of a SQLite Object, by the shape of the table; and going back to a moment
// before. One Worker, one class of Object. Every request needs the key.
import { DurableObject } from 'cloudflare:workers';

// The shapes of table the product has, and what each could be instead.
const SHAPES = {
  'text key': ['CREATE TABLE t (id TEXT PRIMARY KEY, v TEXT)', ['a1'], ['id']],
  'text key, without rowid': ['CREATE TABLE t (id TEXT PRIMARY KEY, v TEXT) WITHOUT ROWID', ['a1'], ['id']],
  'integer key': ['CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)', [1], ['id']],
  'key of four parts (like the hours of values)': ['CREATE TABLE t (a TEXT, b TEXT, h INTEGER, s TEXT, v TEXT, PRIMARY KEY (a, b, h, s))', ['set', 'temp', 495000, 'dev'], ['a', 'b', 'h', 's']],
  'key of four parts, without rowid': ['CREATE TABLE t (a TEXT, b TEXT, h INTEGER, s TEXT, v TEXT, PRIMARY KEY (a, b, h, s)) WITHOUT ROWID', ['set', 'temp', 495000, 'dev'], ['a', 'b', 'h', 's']],
  'integer key and one index': ['CREATE TABLE t (id INTEGER PRIMARY KEY, k TEXT, v TEXT); CREATE INDEX t_k ON t (k)', [1], ['id']],
};

export class Box extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; }
  #do(q, ...a) { const c = this.sql.exec(q, ...a), rows = c.toArray(); return { rows, read: c.rowsRead, written: c.rowsWritten }; }
  /** For each shape: what one INSERT, UPDATE, INSERT OR REPLACE over a row that is there, SELECT by key and DELETE are counted as. */
  shapes() {
    const out = {};
    for (const [name, [make, key, cols]] of Object.entries(SHAPES)) {
      this.sql.exec('DROP TABLE IF EXISTS t');
      for (const q of make.split('; ')) this.sql.exec(q);
      const where = cols.map((c) => `${c} = ?`).join(' AND '), marks = cols.map(() => '?').join(', '), n = (r) => ({ written: r.written, read: r.read });
      // Ten other rows first: a table with one row may be counted differently from one with many.
      for (let i = 0; i < 10; i++) this.sql.exec(`INSERT INTO t (${cols.join(', ')}, v) VALUES (${marks}, 'x')`, ...key.map((k) => (typeof k === 'number' ? k + 100 + i : `${k}-${i}`)));
      out[name] = {
        insert: n(this.#do(`INSERT INTO t (${cols.join(', ')}, v) VALUES (${marks}, 'x')`, ...key)),
        update: n(this.#do(`UPDATE t SET v = 'y' WHERE ${where}`, ...key)),
        replace: n(this.#do(`INSERT OR REPLACE INTO t (${cols.join(', ')}, v) VALUES (${marks}, 'z')`, ...key)),
        upsert: n(this.#do(`INSERT INTO t (${cols.join(', ')}, v) VALUES (${marks}, 'w') ON CONFLICT DO UPDATE SET v = excluded.v`, ...key)),
        select: n(this.#do(`SELECT v FROM t WHERE ${where}`, ...key)),
        delete: n(this.#do(`DELETE FROM t WHERE ${where}`, ...key)),
      };
    }
    this.sql.exec('DROP TABLE IF EXISTS t');
    return { shapes: out, bytes: this.sql.databaseSize };
  }
  /** A note is written; the list of all notes; the moment as Cloudflare names it. */
  note(v) { this.sql.exec('CREATE TABLE IF NOT EXISTS note (id INTEGER PRIMARY KEY, at INTEGER, v TEXT)'); this.sql.exec('INSERT INTO note (at, v) VALUES (?, ?)', Date.now(), v); return this.list(); }
  list() { try { return this.sql.exec('SELECT v FROM note ORDER BY id').toArray().map((r) => r.v); } catch { return []; } }
  async mark(ago) { return ago === null ? await this.ctx.storage.getCurrentBookmark() : await this.ctx.storage.getBookmarkForTime(Date.now() - ago * 1000); }
  /** Back to a moment before: asked for here, and done when the Object next begins. Returns the moment just before
   *  going back, so that going back can itself be undone. */
  async back(to) { return await this.ctx.storage.onNextSessionRestoreBookmark(to); }
  /** The Object ends here. What begins next is as it was at the moment asked for. */
  end() { this.ctx.abort('going back'); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.headers.get('Authorization') !== `Bearer ${env.CHECK_KEY}` || !env.CHECK_KEY) return new Response('not found\n', { status: 404 });
    const box = env.BOX.getByName(url.searchParams.get('box') ?? 'one'), q = (k) => url.searchParams.get(k);
    try {
      if (url.pathname === '/shapes') return Response.json(await box.shapes());
      if (url.pathname === '/note') return Response.json(await box.note(q('v')));
      if (url.pathname === '/list') return Response.json(await box.list());
      if (url.pathname === '/mark') return Response.json({ mark: await box.mark(q('ago') === null ? null : Number(q('ago'))) });
      if (url.pathname === '/back') return Response.json({ undo: await box.back(q('to')) });
      if (url.pathname === '/end') return Response.json(await box.end());
    } catch (e) { return Response.json({ threw: e.message }, { status: 500 }); }
    return new Response('not found\n', { status: 404 });
  },
};
