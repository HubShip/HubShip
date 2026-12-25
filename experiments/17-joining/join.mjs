// Ways for devices to get in, on paper: the entrance (which may wake nothing for a stranger) and the place behind it.
// Keys are made as the prototype makes them (core/src/door.js): <id>.<nonce>.<mark>, the mark by a secret of the place.
import { createHash, createHmac, randomBytes } from 'node:crypto';
const secret = randomBytes(32), b64 = (b) => b.toString('base64url');
const mark = (text) => b64(createHmac('sha256', secret).update(text).digest().subarray(0, 16));
const hash = (key) => createHash('sha256').update(key).digest('hex');
export const mint = (id) => { const nonce = b64(randomBytes(12)); return `${id}.${nonce}.${mark(`${id}.${nonce}`)}`; };
const genuine = (key) => { const [id, nonce, m] = String(key).split('.'); return m && mark(`${id}.${nonce}`) === m ? id : null; };

export class Place {
  devices = new Map();   // id -> { name, chip, key (hash), fresh (hash: a new key not used yet), tags, joined, waiting }
  joins = new Map();     // id of a join key -> { left, until, ask, tags }
  woken = 0; steps = 0;  // Objects woken by strangers; things the owner had to do
  now = 0;

  /** One by one: the owner types a name and copies the key into the sketch. */
  add(name, tags = []) { this.steps += 2; const id = `d${b64(randomBytes(12))}`, key = mint(id); this.devices.set(id, { name, key: hash(key), tags }); return key; }
  /** Many at once: a list of names in, a list of names and keys out (for a labelled batch). Each sketch still gets its own. */
  addMany(names, tags = []) { this.steps += 1; return names.map((name) => { const id = `d${b64(randomBytes(12))}`, key = mint(id); this.devices.set(id, { name, key: hash(key), tags }); return [name, key]; }); }
  /** One key for a whole batch of the same program. It can only be used to ask for a key of one's own. */
  joinKey({ many = 20, hours = 24, ask = false, tags = [] } = {}) { this.steps += 1; const id = `j${b64(randomBytes(12))}`; this.joins.set(id, { left: many, until: this.now + hours * 3600, ask, tags }); return mint(id); }

  /** A device that has no key of its own yet. chip: what it says it is (its hardware address: anyone can say that). */
  join(key, chip) {
    const id = genuine(key);
    if (!id) return { no: 'nothing here' };          // turned away at the entrance, nothing is woken
    this.woken++;
    const j = this.joins.get(id);
    if (!j || j.until < this.now) return { no: 'nothing here' };
    const known = [...this.devices].find(([, d]) => d.chip === chip);
    if (known) {
      // It says it is one we have. Perhaps it was wiped; perhaps someone lies. The one we have keeps working until the owner agrees.
      known[1].returned = true; return { wait: 'the owner is asked' };
    }
    if (j.left <= 0) return { no: 'nothing here' };
    j.left--;
    const did = `d${b64(randomBytes(12))}`, own = mint(did);
    this.devices.set(did, { name: `new ${chip.slice(-4)}`, chip, key: hash(own), tags: j.tags, waiting: j.ask });
    return { key: own };
  }
  /** The owner agrees that it is the same one, or puts another machine in its place: same entry, new key. */
  rekey(id) { this.steps += 1; const d = this.devices.get(id), key = mint(id); d.key = hash(key); d.returned = false; d.chip = null; return key; }
  approve(ids) { this.steps += 1; for (const id of ids) this.devices.get(id).waiting = false; }
  /** Does a message with this key get through, and to which entry? */
  speaks(key) { const id = genuine(key); if (!id) return null; this.woken++; const d = this.devices.get(id); return d && d.key === hash(key) && !d.waiting ? id : null; }
}
