// Small files for devices: a picture for a screen, a sound, the program a device runs. The hub names a file after what
// is in it (its MD5: boards can work that out themselves, and here it only has to tell files apart). So the same file
// twice is one file, and a device can say which program it runs without having been told.
//   To give one to devices: say what they should be like, { "image": "x…" } or { "program": "x…" }, to one, a group, all.
// A device with an open line asks for it part by part, and goes on where it was if the line drops. One that visits now
// and then takes it with a GET of its own address and the name of the file. Which file a device may take is not
// checked: it has to know the name, and only who was told, or has the file, knows it.
import { hex } from '../bytes.js';

export const FILE = /^x[0-9a-f]{32}$/, LARGEST = 4_000_000, MOST = 50; // the program of a board with 4 MB fits
export const HANDED = 300_000, LAST = 10; // what a device hands in itself (a picture it took): so large at most, and of each name the last few stay
const ROW = 32_768, PART = 8000, PARTS = 16; // bytes in a row; bytes in a part, and parts for one question, at most

export class Files {
  constructor(place) { this.place = place; }
  load() { this.all = new Map(this.place.run('SELECT * FROM file ORDER BY created').map((f) => [f.id, f])); }
  /** src: the device that handed it in itself; null: a person put it here. */
  async add(name, bytes, src = null) {
    const id = `x${hex(await crypto.subtle.digest('MD5', bytes))}`, f = { id, name, size: bytes.byteLength, created: this.place.now(), src };
    if (!this.all.has(id)) for (let n = 0; n * ROW < f.size; n++) this.place.run('INSERT OR REPLACE INTO part (file, n, data) VALUES (?, ?, ?)', id, n, bytes.slice(n * ROW, (n + 1) * ROW));
    this.place.run('INSERT OR REPLACE INTO file (id, name, size, created, src) VALUES (?, ?, ?, ?, ?)', id, f.name, f.size, f.created, src);
    this.all.delete(id); // the newest is the last
    this.all.set(id, f);
    return f;
  }
  remove(id) { this.all.delete(id); this.place.run('DELETE FROM part WHERE file = ?', id); this.place.run('DELETE FROM file WHERE id = ?', id); }
  /** From a byte on, so many, but not past the end of the row it is in. */
  #from(id, from, size) { return new Uint8Array(this.place.run('SELECT substr(data, ?, ?) AS d FROM part WHERE file = ? AND n = ?', (from % ROW) + 1, size, id, Math.floor(from / ROW))[0]?.d ?? 0); }
  /** What a device on an open line asked for, { file, from, size, parts }, as so many parts that follow each other. */
  *parts({ file, from = 0, size = PART, parts = 1 }) {
    const f = this.all.get(file), whole = (v, most) => (Number.isInteger(v) && v > 0 ? Math.min(v, most) : most);
    if (!f || !Number.isInteger(from) || from < 0 || from >= f.size) { yield { file: String(file).slice(0, 40), gone: true }; return; }
    for (let i = whole(parts, PARTS), at = from; i > 0 && at < f.size; i--) {
      const d = this.#from(file, at, whole(size, PART));
      yield { file, from: at, of: f.size, data: btoa(String.fromCharCode(...d)) };
      at += d.length;
    }
  }
  /** All of it, from a byte on, a row at a time. */
  stream(id, from = 0) {
    const { size } = this.all.get(id); let at = from;
    return new ReadableStream({ type: 'bytes', pull: (c) => { const d = at < size ? this.#from(id, at, ROW) : []; at += d.length; if (d.length) c.enqueue(d); else { c.close(); c.byobRequest?.respond(0); } } });
  }
  /** What stands in the way of removing it: who is to have it, and the Workflows that would say so. */
  uses(id) { return [...this.place.said.list.filter((s) => s.value === id).map((s) => s.to), ...[...this.place.flows.all.values()].filter((f) => JSON.stringify(f.def).includes(id)).map((f) => f.id)]; }
  /** A value that looks like the name of a file, and none is here. */
  lost(set) { return Object.values(set).find((v) => typeof v === 'string' && FILE.test(v) && !this.all.has(v)); }
}
