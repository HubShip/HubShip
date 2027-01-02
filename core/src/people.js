// Who may come in. At first, whoever knows the console URL may do everything. Once somebody made a passkey, everyone signs
// in, and people can be added: administrators (everything), operators (the dashboard, and what can be moved there) and viewers (the
// dashboard, to look at).
import { Bad } from './data.js';
import { random, sha256hex } from './bytes.js';
import { createOptions, getOptions, newChallenge, readNew, readSignIn } from './passkey.js';
const MINUTE = 60_000, DAY = 86_400_000, STAY = 30 * DAY, INVITED = 7 * DAY;
const COOKIE = '__Host-hubship', ROLES = ['admin', 'operator', 'viewer'];
const cookieOf = (token, age) => `${COOKIE}=${token}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`;
const given = (x) => { const n = String(x ?? '').trim(); if (!n || n.length > 60) throw new Bad('a person needs a name'); return n; };

export class People {
  constructor(h) { this.h = h; }
  open = () => !this.h.one("SELECT 1 FROM passkey k JOIN person p ON p.id = k.person WHERE p.role = 'admin' LIMIT 1");
  /** Who asks: { id, name, role }, or null. Without any passkey, whoever has the URL is an administrator. */
  async who(request) {
    const token = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{20,})`).exec(request.headers.get('Cookie') ?? '')?.[1];
    if (token) { const hash = await sha256hex(token), p = this.h.one('SELECT p.id, p.name, p.role, l.hash AS login FROM login l JOIN person p ON p.id = l.person WHERE l.hash = ? AND l.expires > ?', hash, Date.now()); if (p) return p; }
    return this.open() ? { id: null, name: null, role: 'admin', login: null } : null;
  }
  async #challenge(kind) {
    this.h.run('DELETE FROM challenge WHERE expires < ? OR hash NOT IN (SELECT hash FROM challenge ORDER BY expires DESC LIMIT 15)', Date.now()); // asking is free: it must not fill the store
    const c = newChallenge(); this.h.run('INSERT INTO challenge (hash, kind, expires) VALUES (?, ?, ?)', await sha256hex(c), kind, Date.now() + 5 * MINUTE); return c;
  }
  async #spend(c, kind) { const r = this.h.one('DELETE FROM challenge WHERE hash = ? AND kind = ? RETURNING expires', await sha256hex(c), kind); return Boolean(r) && r.expires > Date.now(); }
  async #login(person) {
    const token = random(32), now = Date.now(); this.h.run('DELETE FROM login WHERE expires < ?', now);
    this.h.run('INSERT INTO login (hash, person, created, expires) VALUES (?, ?, ?, ?)', await sha256hex(token), person, now, now + STAY);
    return cookieOf(token, STAY / 1000);
  }
  async #invited(code) { return typeof code === 'string' && code.length >= 20 ? this.h.one('SELECT * FROM invite WHERE hash = ? AND expires > ?', await sha256hex(code), Date.now()) : null; }

  /** Signing in, making a passkey, signing out. Returns { body, cookie? }, or null when the path is another. */
  async way(path, body, who, { origin, host }) {
    const no = () => { throw new Bad('not let in', 401); };
    if (path === 'signin/start') return { body: getOptions(host, await this.#challenge('get')) };
    if (path === 'signin/finish') {
      const k = this.h.one('SELECT * FROM passkey WHERE id = ?', String(body?.id ?? '')); if (!k) no();
      let r; try { r = await readSignIn(body, new Uint8Array(k.spki), { origin, host }); } catch { no(); }
      if (!(await this.#spend(r.challenge, 'get'))) no();
      if ((r.count || k.count) && r.count <= k.count) no(); // a counter that goes backwards: the key was copied
      this.h.run('UPDATE passkey SET count = ?, used = ? WHERE id = ?', r.count, Date.now(), k.id);
      return { body: { ok: true }, cookie: await this.#login(k.person) };
    }
    if (path === 'passkey/start' || path === 'passkey/finish') {
      const invite = await this.#invited(body?.code); if (!who && !invite) no();
      const person = invite ? invite.person : who.id;
      if (path === 'passkey/start') return { body: createOptions(host, await this.#challenge('create'), person ? this.h.all('SELECT id FROM passkey WHERE person = ?', person).map((k) => k.id) : []) };
      const name = person ? null : given(body.name);
      let r; try { r = await readNew(body, { origin, host }); } catch (e) { throw new Bad(e.message); }
      if (!(await this.#spend(r.challenge, 'create'))) throw new Bad('too late, or asked twice');
      if (this.h.one('SELECT 1 FROM passkey WHERE id = ?', r.id)) throw new Bad('this passkey is here already', 409);
      if (!person && !this.open()) no(); // somebody else was faster
      const id = person ?? this.h.one("INSERT INTO person (name, role, created) VALUES (?, 'admin', ?) RETURNING id", name, Date.now()).id;
      this.h.run('INSERT INTO passkey (id, spki, count, created, used, person) VALUES (?, ?, 0, ?, ?, ?)', r.id, r.spki, Date.now(), Date.now(), id);
      if (invite) this.h.run('DELETE FROM invite WHERE hash = ?', invite.hash);
      this.h.log(this.h.one('SELECT name FROM person WHERE id = ?', id).name, 'passkey added', {});
      if (!person) this.h.closeScreens(null);
      return { body: { ok: true }, ...(who?.login ? {} : { cookie: await this.#login(id) }) };
    }
    if (path === 'signout') { if (who?.login) this.h.run('DELETE FROM login WHERE hash = ?', who.login); return { body: { ok: true }, cookie: cookieOf('', 0) }; }
    return null;
  }
  mine = (who) => (who.id ? this.h.all('SELECT id, created, used FROM passkey WHERE person = ? ORDER BY created', who.id) : []);
  list = () => this.h.all('SELECT * FROM person ORDER BY created').map((p) => ({ id: p.id, name: p.name, role: p.role, passkeys: this.h.one('SELECT count(*) AS n FROM passkey WHERE person = ?', p.id).n,
    used: this.h.one('SELECT max(used) AS t FROM passkey WHERE person = ?', p.id).t, invited: Boolean(this.h.one('SELECT 1 FROM invite WHERE person = ? AND expires > ?', p.id, Date.now())) }));
  async invite(person) { const code = random(32); this.h.run('DELETE FROM invite WHERE person = ? OR expires < ?', person, Date.now()); this.h.run('INSERT INTO invite (hash, person, expires) VALUES (?, ?, ?)', await sha256hex(code), person, Date.now() + INVITED); return code; }
  #person(id) { const p = this.h.one('SELECT * FROM person WHERE id = ?', Number(id) || 0); if (!p) throw new Bad('no such person', 404); return p; }

  /** What an administrator does with the list of people. */
  async manage(path, body, who) {
    if (this.open()) throw new Bad('make your own passkey first', 409);
    if (path === 'people') {
      if (!ROLES.includes(body?.role)) throw new Bad('choose a role');
      const p = this.h.one('INSERT INTO person (name, role, created) VALUES (?, ?, ?) RETURNING id', given(body.name), body.role, Date.now());
      this.h.log(who.name, 'invited', { name: body.name, role: body.role });
      return { id: p.id, code: await this.invite(p.id) };
    }
    if (path === 'people/invite') return { code: await this.invite(this.#person(body?.id).id) };
    if (path === 'people/role') {
      const p = this.#person(body?.id); if (!ROLES.includes(body.role)) throw new Bad('choose a role'); if (p.role === body.role) return { ok: true };
      if (p.role === 'admin' && !this.h.one("SELECT 1 FROM passkey k JOIN person q ON q.id = k.person WHERE q.role = 'admin' AND q.id != ?", p.id)) throw new Bad('the last administrator stays', 409);
      this.h.run('UPDATE person SET role = ? WHERE id = ?', body.role, p.id); this.h.closeScreens(p.id); this.h.log(who.name, 'role', { name: p.name, role: body.role }); return { ok: true };
    }
    if (path === 'people/remove') {
      const p = this.#person(body?.id);
      if (p.role === 'admin' && !this.h.one("SELECT 1 FROM passkey k JOIN person q ON q.id = k.person WHERE q.role = 'admin' AND q.id != ?", p.id)) throw new Bad('the last administrator stays', 409);
      for (const t of ['passkey', 'login', 'invite', 'subscription']) this.h.run(`DELETE FROM ${t} WHERE person = ?`, p.id);
      this.h.run('DELETE FROM person WHERE id = ?', p.id); this.h.outside.without(p.id); this.h.closeScreens(p.id); this.h.log(who.name, 'person removed', { name: p.name });
      return { ok: true };
    }
    if (path === 'people/off') { this.clear(); this.h.log(who.name, 'sign-in off', {}); return { ok: true }; }
    throw new Bad('not found', 404);
  }
  removeKey(id, who) {
    if (this.mine(who).length < 2) throw new Bad('the last passkey stays', 409);
    if (!this.h.one('DELETE FROM passkey WHERE id = ? AND person = ? RETURNING id', String(id), who.id)) throw new Bad('no such passkey', 404);
    this.h.run('DELETE FROM login WHERE person = ? AND hash IS NOT ?', who.id, who.login); // whoever held it is out
  }
  /** Back to no signing in. */
  clear() { for (const t of ['person', 'passkey', 'login', 'challenge', 'invite', 'subscription']) this.h.run(`DELETE FROM ${t}`); this.h.outside.without(); this.h.closeScreens(); }
}
