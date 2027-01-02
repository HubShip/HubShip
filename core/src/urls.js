// The URLs HubShip hands out (keys.js says which kinds there are). Those that the console shows again are kept as they are; of an API key only the hash is.
import { Bad } from './data.js';
import { mint, urlOf } from './keys.js';
const SHOWN = ['c', 's', 'w', 'f'];
export class Urls {
  constructor(h) { this.h = h; }
  async make(kind, { name = null, can = null, ref = null } = {}) {
    const { token, hash } = await mint(await this.h.mark(), kind);
    this.h.run('INSERT INTO url (hash, kind, token, name, can, ref, created) VALUES (?, ?, ?, ?, ?, ?, ?)', hash, kind, SHOWN.includes(kind) ? token : null, name, can, ref, Date.now());
    return { id: hash.slice(0, 12), url: urlOf(this.h.env, token) };
  }
  find = (hash, kind) => this.h.one('SELECT * FROM url WHERE hash = ? AND kind = ?', hash, kind);
  of(kind, ref) { const u = this.h.one('SELECT token FROM url WHERE kind = ? AND ref = ?', kind, ref); return u ? urlOf(this.h.env, u.token) : null; }
  list = (kind) => this.h.all('SELECT * FROM url WHERE kind = ? ORDER BY created', kind).map((u) => ({ id: u.hash.slice(0, 12), name: u.name, can: u.can, created: u.created, ...(u.token ? { url: urlOf(this.h.env, u.token) } : {}) }));
  drop(kind, ref) { this.h.run('DELETE FROM url WHERE kind = ? AND ref = ?', kind, ref); }
  remove(kind, id) { if (!this.h.one('DELETE FROM url WHERE kind = ? AND substr(hash, 1, 12) = ? RETURNING hash', kind, String(id))) throw new Bad('no such URL', 404); }
}
