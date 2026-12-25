// The owner's phone, as one object: the events it reported, each kept once.
import { DurableObject } from 'cloudflare:workers';

// A phone without a connection keeps its messages and sends them later. An event that old must not set
// things in motion ("arrived home" two hours ago should not switch the light on now).
const LATE_MS = 10 * 60_000;

export class Phone extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, type TEXT, place TEXT, at INTEGER, got INTEGER, late INTEGER, source TEXT) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS notes (note TEXT PRIMARY KEY, n INTEGER) WITHOUT ROWID');
  }

  /** Keeps new events, and says for each whether it is new and whether it is fresh enough to act on. */
  take({ events, note }) {
    const now = Date.now();
    let rows = 0;
    const taken = events.map((e) => {
      const late = now - e.at > LATE_MS;
      const cursor = this.ctx.storage.sql.exec('INSERT OR IGNORE INTO events (id, type, place, at, got, late, source) VALUES (?, ?, ?, ?, ?, ?, ?)', e.id, e.type, e.place, e.at, now, late ? 1 : 0, e.source);
      cursor.toArray();
      rows += cursor.rowsWritten;
      return { type: e.type, place: e.place, isNew: cursor.rowsWritten > 0, actOn: cursor.rowsWritten > 0 && !late };
    });
    if (note) {
      const cursor = this.ctx.storage.sql.exec('INSERT INTO notes (note, n) VALUES (?, 1) ON CONFLICT (note) DO UPDATE SET n = n + 1', note);
      cursor.toArray();
      rows += cursor.rowsWritten;
    }
    return { taken, rows };
  }

  list() {
    return {
      events: this.ctx.storage.sql.exec('SELECT type, place, at, got, late, source FROM events ORDER BY got, at').toArray(),
      notes: Object.fromEntries(this.ctx.storage.sql.exec('SELECT note, n FROM notes').toArray().map((r) => [r.note, r.n])),
    };
  }
}
