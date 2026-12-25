// One object for the owner: the sender's key pair, and the browsers that asked to be told.
import { DurableObject } from 'cloudflare:workers';
import { newSenderKeys, send } from './webpush.js';

// A subscription names the address to send to. Only addresses of the known push services are taken,
// so that nobody can make this worker send requests to a place of their choosing.
const PUSH_SERVICES = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];

export class Owner extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS subscriptions (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL) WITHOUT ROWID');
  }

  /** The sender's key pair. Made on first use, and never leaves this object. */
  sender() {
    this.keys ??= (async () => {
      const stored = this.ctx.storage.sql.exec("SELECT value FROM kv WHERE key = 'sender'").toArray();
      if (stored.length) return JSON.parse(stored[0].value);
      const made = await newSenderKeys();
      this.ctx.storage.sql.exec("INSERT INTO kv (key, value) VALUES ('sender', ?)", JSON.stringify(made));
      return made;
    })();
    return this.keys;
  }

  async publicKey() { return (await this.sender()).publicKey; }

  subscribe(subscription) {
    let url;
    try { url = new URL(subscription.endpoint); } catch { return { ok: false, why: 'not an address' }; }
    const local = this.env.ALLOW_LOCAL_PUSH === '1' && url.hostname === '127.0.0.1'; // the check's stand-in push service
    if (!local && !(url.protocol === 'https:' && PUSH_SERVICES.some((p) => p.test(url.hostname)))) return { ok: false, why: 'not a known push service' };
    if (typeof subscription.keys?.p256dh !== 'string' || typeof subscription.keys?.auth !== 'string') return { ok: false, why: 'keys are missing' };
    this.ctx.storage.sql.exec(
      'INSERT INTO subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth',
      subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth,
    );
    return { ok: true };
  }

  /** Tells every subscribed browser. Returns what each push service answered. */
  async notify(message) {
    const sender = await this.sender();
    const results = [];
    for (const row of this.ctx.storage.sql.exec('SELECT endpoint, p256dh, auth FROM subscriptions').toArray()) {
      let status;
      try {
        status = (await send({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, message, sender, this.env.CONTACT)).status;
      } catch (e) {
        status = `failed: ${e.message}`;
      }
      // 404 and 410 mean the browser no longer wants it: forget the subscription.
      if (status === 404 || status === 410) this.ctx.storage.sql.exec('DELETE FROM subscriptions WHERE endpoint = ?', row.endpoint);
      results.push({ service: new URL(row.endpoint).host, status });
    }
    return results;
  }
}
