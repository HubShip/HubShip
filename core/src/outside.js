// What goes out: notifications to people's browsers, and calls to other services with the secrets entrusted to HubShip.
import { Bad } from './data.js';
import { notifies } from './automations.js';
import { b64u, random, unb64u } from './bytes.js';
import { open, seal } from './seal.js';
import { WORDS } from './screen/words.js';
import { within } from './time.js';
import { newSenderKeys, send } from './webpush.js';
// A subscription names the address to send to. Only the known push services are taken, so that nobody can make HubShip
// send requests to an address of their choosing.
const PUSH = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];

// Refusals of Cloudflare's mail that may pass. All others stay as they are until somebody changes something.
const LATER = ['E_EMAIL_SENDING_NOT_READY', 'E_RATE_LIMIT_EXCEEDED', 'E_DAILY_LIMIT_EXCEEDED', 'E_DELIVERY_FAILED', 'E_INTERNAL_SERVER_ERROR'];
// A name, not a number: an address written as numbers could point anywhere.
const HOST = /^(?=.{4,200}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(:\d{2,5})?$/;

export class Outside {
  constructor(h) { this.h = h; }
  #env = async () => ({ SEAL_KEY: (await this.h.made()).seal });

  // ---- notifications ----
  /** say: one of HubShip's own sentences; it goes to the destinations that want them. to: a destination. Left out, or outside its
   *  hours, nobody is told; the notification is in the console all the same. */
  notify({ title = 'HubShip', text = '', say, to }) {
    const all = say ? this.#kept().filter((d) => d.own) : to ? this.#kept().filter((d) => d.id === to) : [], open = all.filter((d) => !within(d, Date.now(), this.h.zone));
    const { id } = this.h.one('INSERT INTO notice (at, title, text, say, dest, quiet) VALUES (?, ?, ?, ?, ?, ?) RETURNING id', Date.now(), title, text, say ? JSON.stringify(say) : null, all.length ? all.map((d) => d.name).join(', ') : null, all.length && !open.length ? 1 : 0); this.h.tell({ notices: true });
    for (const d of open) for (const way of this.#each(d)) this.h.jobs.add('deliver', { notice: id, title, text, say, way });
  }
  notices = (most = 100) => this.h.all('SELECT * FROM notice ORDER BY id DESC LIMIT ?', most).map((n) => ({ ...n, say: n.say && JSON.parse(n.say), sent: JSON.parse(n.sent ?? '[]') }));
  /** One errand for each address: one that does not work does not hold up the others. */
  #each = (d) => d.ways.flatMap((w) => (w.by === 'mail' ? w.to.map((to) => ({ by: 'mail', to })) : [w]));
  #words = (say) => WORDS[this.h.setting('lang', 'en')].say[say[0]]?.(...say.slice(1)) ?? say.join(' ');
  /** { by, to?, n? } when it went out, with { error } when trying again will not change it; throws when it might. */
  async deliver({ title, text, say, way }) {
    if (way.by === 'push') return this.#push({ title, text, say, people: way.people });
    const words = say ? this.#words(say) : text;
    if (way.by === 'mail') {
      const from = this.h.setting('mail'); if (!from) return { error: 'noAddress' }; if (!this.h.env.EMAIL) return { error: 'noBinding' };
      try { await this.h.env.EMAIL.send({ from: { email: from, name: 'HubShip' }, to: way.to, subject: title === 'HubShip' ? words.split('\n')[0].slice(0, 200) : title.slice(0, 200), text: words }); return {}; } catch (e) { if (!e.code || LATER.includes(e.code)) throw e; return { error: e.code }; }
    }
    const url = await open(await this.#env(), unb64u(way.sealed), 'destination'); if (!url) return { error: 'noUrl' };
    const whole = title === 'HubShip' ? words : `${title}\n${words}`, r = await fetch(url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'hubship', 'Content-Type': way.form === 'plain' ? 'text/plain; charset=utf-8' : 'application/json' }, body: way.form === 'plain' ? whole : JSON.stringify({ [way.form]: whole }) });
    await r.body?.cancel(); if (r.ok) return {}; if (r.status >= 500 || r.status === 429 || r.status === 408) throw new Error(`${way.host} answered ${r.status}`);
    return { error: `${way.host} answered ${r.status}` };
  }
  #to = (way) => ({ by: way.by, ...(way.by === 'mail' ? { to: way.to } : way.by === 'call' ? { to: way.host } : {}) });
  /** How it went is kept with the notification, so that one that did not arrive is seen. */
  delivered({ notice, way }, r) { const n = this.h.one('SELECT sent FROM notice WHERE id = ?', notice); if (n) this.h.run('UPDATE notice SET sent = ? WHERE id = ?', JSON.stringify([...JSON.parse(n.sent ?? '[]'), { ...this.#to(way), ...r }]), notice); this.h.tell({ notices: true }); }
  async test(id) { return Promise.all(this.#each(this.destination(id)).map(async (way) => { try { return { ...this.#to(way), ...(await this.deliver({ title: 'HubShip', text: '', say: ['test'], way })) }; } catch (e) { return { ...this.#to(way), error: e.code ?? e.message }; } })); }
  async key() { let k = this.h.setting('push'); if (!k) { const made = await newSenderKeys(); k = this.h.setting('push'); if (!k) this.h.set('push', k = made); } return k; }
  async #push({ title, text, say, people }) {
    const key = await this.key(), origin = this.h.setting('origin', 'https://localhost'); let n = 0, error = 'noBrowser';
    for (const s of this.h.all('SELECT * FROM subscription')) {
      if (people && !people.includes(s.person)) continue;
      let status; try { status = (await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, { title: title.slice(0, 60), body: text.slice(0, 300), ...(say ? { say } : {}) }, key, origin.replace(/^http:/, 'https:'), { urgency: 'high' })).status; } catch (e) { status = e.message; }
      if (status === 404 || status === 410) this.h.run('DELETE FROM subscription WHERE endpoint = ?', s.endpoint); // that browser does not want it any more
      else if (status >= 200 && status < 300) n++; else error = `${new URL(s.endpoint).host}: ${status}`;
    }
    return n ? { n } : { error };
  }
  subscribe({ endpoint, keys }, person) {
    let u; try { u = new URL(endpoint); } catch { throw new Bad('not an address'); }
    if (!(this.h.env.LOCAL === '1' && u.hostname === '127.0.0.1') && !(u.protocol === 'https:' && PUSH.some((p) => p.test(u.hostname)))) throw new Bad('not a known push service');
    if (typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') throw new Bad('keys are missing');
    this.h.run('INSERT INTO subscription (endpoint, p256dh, auth, person, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, person = excluded.person', endpoint, keys.p256dh, keys.auth, person, Date.now());
  }

  // ---- destinations: who is told, in which ways, and at which hours. An Automation names one; whoever it is, is changed here ----
  //   ways: { by: 'push', people: null (everyone) | [ … ] }   { by: 'mail', to: [ … ] }   { by: 'call', id, host, sealed, form: 'text' | 'content' | 'plain' }
  //   own: what HubShip says about itself goes there, too
  #kept = (rows = this.h.all('SELECT * FROM destination ORDER BY name')) => rows.map((r) => ({ id: r.id, name: r.name, own: Boolean(r.own), ways: r.ways ? JSON.parse(r.ways) : [{ by: 'push', people: r.people && JSON.parse(r.people) }], ...JSON.parse(r.hours ?? '{}') }));
  destination(id) { const [d] = this.#kept(this.h.all('SELECT * FROM destination WHERE id = ?', Number(id) || 0)); if (!d) throw new Bad('no such destination', 404); return d; }
  #used = (id) => this.h.automations.all.filter((a) => notifies(a.def, id)).map((a) => a.name);
  destinations() {
    const subs = this.h.all('SELECT person FROM subscription');
    return this.#kept().map((d) => ({ ...d, ways: d.ways.map(({ sealed, ...w }) => (w.by === 'push' ? { ...w, browsers: subs.filter((s) => !w.people || w.people.includes(s.person)).length } : w)), used: this.#used(d.id) }));
  }
  async keepDestination(id, { name, ways, own, between, days }) {
    const was = id ? this.destination(id) : null, clockOk = (x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x); if (between && !(Array.isArray(between) && between.length === 2 && between.every(clockOk))) throw new Bad('choose two times');
    if (days && !(Array.isArray(days) && days.every((x) => Number.isInteger(x) && x >= 0 && x < 7))) throw new Bad('choose days');
    const n = String(name ?? '').trim(); if (!n || n.length > 60) throw new Bad('a destination needs a name');
    if (!Array.isArray(ways) || !ways.length) throw new Bad('choose a way to deliver');
    const kept = [];
    for (const w of ways) {
      if (w?.by === 'push') { if (w.people && !(Array.isArray(w.people) && w.people.length && w.people.every((p) => this.h.one('SELECT 1 FROM person WHERE id = ?', Number(p) || 0)))) throw new Bad('choose people'); kept.push({ by: 'push', people: w.people ?? null }); }
      else if (w?.by === 'mail') {
        const to = [...new Set((Array.isArray(w.to) ? w.to : []).map((x) => String(x).trim()).filter(Boolean))], me = this.h.setting('mail'); if (!to.length || !to.every((x) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(x))) throw new Bad('an address like you@example.com');
        if (me && to.some((x) => x.toLowerCase().replace(/\+[^@]*@/, '@') === me || this.h.setting('inboxes')?.includes(x.toLowerCase()))) throw new Bad('this is the address of this HubShip itself'); // it would go round in a circle
        kept.push({ by: 'mail', to });
      } else if (w?.by === 'call') {
        if (!['text', 'content', 'plain'].includes(w.form)) throw new Bad('choose a form'); const old = was?.ways.find((x) => x.by === 'call' && x.id === w.id);
        if (!w.url) { if (!old) throw new Bad('a URL is missing'); kept.push({ ...old, form: w.form }); continue; }
        let u; try { u = new URL(w.url); } catch { throw new Bad('not a URL'); } const here = this.h.env.LOCAL === '1' && u.hostname === '127.0.0.1';
        if (!here && (u.protocol !== 'https:' || u.username || u.password || !HOST.test(u.host))) throw new Bad('a URL that begins with https:// and a name');
        kept.push({ by: 'call', id: random(6), host: u.host, form: w.form, sealed: b64u(await seal(await this.#env(), u.href, 'destination')) }); // whoever has the URL can write there: it is never shown again
      } else throw new Bad('choose a way to deliver');
    }
    const row = [n, JSON.stringify(kept), own ? 1 : 0, JSON.stringify({ ...(between ? { between } : {}), ...(days?.length ? { days } : {}) })];
    if (id) { this.h.run('UPDATE destination SET name = ?, ways = ?, own = ?, hours = ? WHERE id = ?', ...row, id); return { id }; }
    return this.h.one('INSERT INTO destination (name, ways, own, hours) VALUES (?, ?, ?, ?) RETURNING id', ...row);
  }
  removeDestination(id) {
    const d = this.destination(id), used = this.#used(d.id); if (used.length) throw new Bad(`still used by: ${used.join(', ')}`, 409);
    this.h.run('DELETE FROM destination WHERE id = ?', d.id);
  }
  /** Somebody is gone (left out: everybody is). A way that was for nobody else is for everyone from then on: better too many than nobody. */
  without(person) { for (const d of this.#kept()) this.h.run('UPDATE destination SET ways = ? WHERE id = ?', JSON.stringify(d.ways.map((w) => { if (!w.people) return w; const rest = person === undefined ? [] : w.people.filter((p) => p !== person); return { ...w, people: rest.length ? rest : null }; })), d.id); }
  /** As it goes into a backup: people and the URLs of other services are not in the file. */
  carried(row) { const [d] = this.#kept([row]); return { ...row, people: null, ways: JSON.stringify(d.ways.filter((w) => w.by !== 'call').map((w) => (w.by === 'push' ? { ...w, people: null } : w))) }; }

  // ---- secrets, and whom HubShip may call ----
  async keep(name, value) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(name ?? '') || typeof value !== 'string' || !value) throw new Bad('a secret has a short name (letters, digits, - and _) and a value');
    const sealed = await seal(await this.#env(), value, name);
    this.h.run('INSERT INTO secret (name, sealed, created) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET sealed = excluded.sealed, created = excluded.created', name, sealed, Date.now());
  }
  allow(host) {
    const h = String(host ?? '').trim().toLowerCase();
    if (!HOST.test(h) && !(this.h.env.LOCAL === '1' && /^127\.0\.0\.1:\d+$/.test(h))) throw new Bad('a host is a name like api.example.com');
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
