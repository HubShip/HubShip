// One object that knows which devices exist and whether each is online.
// A device tells it only when something changes, so it stays small and quiet.
import { DurableObject } from 'cloudflare:workers';

export class Registry extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, online INTEGER NOT NULL, changed_at INTEGER NOT NULL) WITHOUT ROWID',
    );
  }

  /** Records that a device went online or offline. Returns the rows written, so the caller can count them. */
  mark(id, online) {
    const cursor = this.ctx.storage.sql.exec(
      'INSERT INTO devices (id, online, changed_at) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET online = excluded.online, changed_at = excluded.changed_at',
      id, online ? 1 : 0, Date.now(),
    );
    cursor.toArray();
    return cursor.rowsWritten;
  }

  list() {
    return this.ctx.storage.sql.exec('SELECT id, online, changed_at FROM devices ORDER BY id').toArray();
  }
}
