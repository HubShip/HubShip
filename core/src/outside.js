// What goes out: notifications to people's browsers, and calls to other services with the secrets entrusted to HubShip.
import { Bad } from './data.js';
import { open, seal } from './seal.js';
import { newSenderKeys, send } from './webpush.js';
// A subscription names the address to send to. Only the known push services are taken, so that nobody can make HubShip
// send requests to an address of their choosing.
const PUSH = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];

export class Outside {
  constructor(h) { this.h = h; }
  #env = async () => ({ SEAL_KEY: (await this.h.made()).seal });

  // ---- notifications ----
  /** say: one of HubShip's own sentences; the browser puts it into its own language. only: to this person's browsers alone. */
  notify({ title = 'HubShip', text = '', device = 0, say, only, keep = true }) {
    if (keep) { this.h.run('INSERT INTO notice (at, title, text, say) VALUES (?, ?, ?, ?)', Date.now(), title, text, say ? JSON.stringify(say) : null); this.h.tell({ notices: true }); }
    if (this.h.one('SELECT 1 FROM subscription LIMIT 1')) this.h.jobs.add('push', { title, text, say, only });
  }
  notices = () => this.h.all('SELECT * FROM notice ORDER BY id DESC LIMIT 100').map((n) => ({ ...n, say: n.say && JSON.parse(n.say) }));
  async key() { let k = this.h.setting('push'); if (!k) { const made = await newSenderKeys(); k = this.h.setting('push'); if (!k) this.h.set('push', k = made); } return k; }
  async push({ title, text, say, only }) {
    const key = await this.key(), origin = this.h.setting('origin', 'https://localhost'), out = [];
    for (const s of this.h.all('SELECT * FROM subscription WHERE ?1 IS NULL OR person IS ?1', only ?? null)) {
      let status; try { status = (await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, { title: title.slice(0, 60), body: text.slice(0, 300), ...(say ? { say } : {}) }, key, origin.replace(/^http:/, 'https:'), { urgency: 'high' })).status; } catch (e) { status = e.message; }
      if (status === 404 || status === 410) this.h.run('DELETE FROM subscription WHERE endpoint = ?', s.endpoint); // that browser does not want it any more
      out.push({ service: new URL(s.endpoint).host, status });
    }
    return out;
  }
  subscribe({ endpoint, keys }, person) {
    let u; try { u = new URL(endpoint); } catch { throw new Bad('not an address'); }
    if (!(this.h.env.LOCAL === '1' && u.hostname === '127.0.0.1') && !(u.protocol === 'https:' && PUSH.some((p) => p.test(u.hostname)))) throw new Bad('not a known push service');
    if (typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') throw new Bad('keys are missing');
    this.h.run('INSERT INTO subscription (endpoint, p256dh, auth, person, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, person = excluded.person', endpoint, keys.p256dh, keys.auth, person, Date.now());
  }

  // ---- secrets, and whom HubShip may call ----
  async keep(name, value) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(name ?? '') || typeof value !== 'string' || !value) throw new Bad('a secret has a short name (letters, digits, - and _) and a value');
    const sealed = await seal(await this.#env(), value, name);
    this.h.run('INSERT INTO secret (name, sealed, created) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET sealed = excluded.sealed, created = excluded.created', name, sealed, Date.now());
  }
  allow(host) {
    const h = String(host ?? '').trim().toLowerCase();
    // A name, not a number: an address written as numbers could point anywhere.
    if (!/^(?=.{4,200}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(:\d{2,5})?$/.test(h) && !(this.h.env.LOCAL === '1' && /^127\.0\.0\.1:\d+$/.test(h))) throw new Bad('a host is a name like api.example.com');
    this.h.run('INSERT OR IGNORE INTO host (host, created) VALUES (?, ?)', h, Date.now());
  }
  /** Calls another service. { status } when it went well, { error } when trying again will not change it; throws when it might.
   *  {secret.NAME} is put in at the last moment; where the call goes is never a secret. */
  async call({ url, method, headers = {}, body, key, into }) {
    const to = new URL(url), missing = [];
    if (!this.h.one('SELECT 1 FROM host WHERE host = ?', to.host)) return { error: `${to.host} is not allowed` };
    if (to.protocol !== 'https:' && !(this.h.env.LOCAL === '1' && to.hostname === '127.0.0.1')) return { error: 'only https' };
    const env = await this.#env();
    const put = async (text, as = (v) => v) => {
      let out = text;
      for (const m of text.matchAll(/\{secret\.([A-Za-z0-9_-]{1,40})\}/g)) {
        const row = this.h.one('SELECT sealed FROM secret WHERE name = ?', m[1]), v = row ? await open(env, row.sealed, m[1]) : null;
        if (v === null) missing.push(m[1]); else out = out.replaceAll(m[0], () => as(v));
      }
      return out;
    };
    let goes; try { goes = new URL(await put(decodeURI(to.href), (v) => encodeURI(v).replace(/[?#]/g, encodeURIComponent))); } catch { return { error: 'with the secret put in, this is not an address' }; }
    if (goes.origin !== to.origin || goes.username || goes.password) return { error: 'a secret does not say where a call goes' };
    const sent = new Headers(); for (const [k, v] of Object.entries(headers ?? {})) sent.set(k, await put(String(v)));
    const text = body === undefined || body === null ? undefined : typeof body === 'string' ? await put(body) : await put(JSON.stringify(body), (v) => JSON.stringify(v).slice(1, -1));
    if (missing.length) return { error: `no such secret: ${missing.join(', ')}` };
    if (text !== undefined && !sent.has('Content-Type')) sent.set('Content-Type', typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json');
    if (!sent.has('User-Agent')) sent.set('User-Agent', 'hubship');
    sent.set('Idempotency-Key', key); // the same call tried twice says so
    const r = await fetch(goes, { method, headers: sent, body: method === 'GET' ? undefined : text, redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (r.ok && into) { const text = await short(r.body); try { return { status: r.status, answer: JSON.parse(text) }; } catch { return { status: r.status, error: text === null ? 'the answer is too long' : 'the answer is not JSON' }; } }
    await r.body?.cancel();
    if (r.ok) return { status: r.status };
    if (r.status >= 500 || r.status === 429 || r.status === 408) throw new Error(`${to.host} answered ${r.status}`);
    return { error: `${to.host} answered ${r.status}` };
  }
}

/** The text of an answer, or null when it is so long that it would fill the memory of this Object. */
async function short(body, most = 8_000_000) {
  const parts = [], reader = body?.getReader(); let size = 0; if (!reader) return '';
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > most) { await reader.cancel(); return null; } parts.push(value); }
  return new Blob(parts).text();
}
