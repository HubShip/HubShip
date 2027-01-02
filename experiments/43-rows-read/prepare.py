"""Makes a copy of core/ that tells how many rows were read: python3 experiments/43-rows-read/prepare.py <an empty folder>. core/ itself is not touched."""
import os, shutil, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here)); out = sys.argv[1]
os.makedirs(f'{out}/test')
shutil.copytree(f'{root}/core', f'{out}/core', ignore=shutil.ignore_patterns('.wrangler'))
for f in ('package.json', 'version.json'):
    if os.path.exists(f'{root}/{f}'): shutil.copy(f'{root}/{f}', out)
shutil.copy(f'{root}/test/local.mjs', f'{out}/test')
for f in ('rows.mjs', 'open-page.mjs'): shutil.copy(f'{here}/{f}', out)
os.symlink(f'{root}/node_modules', f'{out}/node_modules')
p = f'{out}/core/src/hubship.js'; t = open(p).read()
def put(a, b):
    global t
    assert t.count(a) == 1, a
    t = t.replace(a, b)
put("    this.sql = ctx.storage.sql;\n", """    this.cursors = []; this.asked = []; const real = this.real = ctx.storage.sql, all = this.cursors;
    this.sql = { exec: (...a) => { const c = real.exec(...a); all.push(c); return c; }, get databaseSize() { return real.databaseSize; } };
""")
put("    this.#rows = { rowsWritten: 0, rowsRead: 0 }; let device = 0;\n    try {\n", """    this.#rows = { rowsWritten: 0, rowsRead: 0 }; let device = 0;
    if (url.pathname.endsWith('/debug/take')) { const o = { read: 0, written: 0, asked: this.asked.splice(0) }; for (const c of this.cursors.splice(0)) { o.read += c.rowsRead; o.written += c.rowsWritten; } return Response.json(o); }
    if (url.pathname.endsWith('/debug/sql')) { const { sql, args = [] } = await request.json(); const c = this.real.exec(sql, ...args); let n = 0; for (const _ of c) n++; return Response.json({ rows: n, read: c.rowsRead, written: c.rowsWritten }); }
    this.asked.push(request.method + ' ' + rest.slice(1).join('/') + (url.search ? '?' + url.searchParams.get('period') : ''));
    try {
""")
open(p, 'w').write(t)
