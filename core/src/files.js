// Files for devices: a program to install, a picture to show. Each has a URL of its own; a device fetches it by that alone.
import { Bad } from './data.js';
import { sha256hex } from './bytes.js';
const PART = 1_000_000; // a row holds at most 2 MB
export class Files {
  constructor(h) { this.h = h; }
  list = () => this.h.all('SELECT id, name, type, size, created FROM file ORDER BY id DESC').map((f) => ({ ...f, url: this.h.urls.of('f', f.id) }));
  async add(name, type, body) {
    const bytes = new Uint8Array(body); if (!bytes.length) throw new Bad('the file is empty');
    const hash = await sha256hex(bytes);
    const id = this.h.ctx.storage.transactionSync(() => {
      const f = this.h.one('INSERT INTO file (name, type, size, hash, created) VALUES (?, ?, ?, ?, ?) RETURNING id', String(name || 'file'), type || 'application/octet-stream', bytes.length, hash, Date.now());
      for (let i = 0; i * PART < bytes.length; i++) this.h.run('INSERT INTO part (file, n, bytes) VALUES (?, ?, ?)', f.id, i, bytes.slice(i * PART, (i + 1) * PART));
      return f.id;
    });
    await this.h.urls.make('f', { ref: id });
    return { id, url: this.h.urls.of('f', id) };
  }
  remove(id) { this.h.run('DELETE FROM part WHERE file = ?', id); this.h.run('DELETE FROM file WHERE id = ?', id); this.h.urls.drop('f', id); }
  serve(id) {
    const f = this.h.one('SELECT * FROM file WHERE id = ?', id); if (!f) throw new Bad('not found', 404);
    const h = this.h; let n = 0;
    const body = new ReadableStream({ pull(c) { const p = h.one('SELECT bytes FROM part WHERE file = ? AND n = ?', id, n++); if (p) c.enqueue(new Uint8Array(p.bytes)); else c.close(); } });
    // The length goes first: a board needs it to know how much is coming.
    return new Response(body.pipeThrough(new FixedLengthStream(f.size)), { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(f.size), ETag: `"${f.hash}"`, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'attachment' } });
  }
}
