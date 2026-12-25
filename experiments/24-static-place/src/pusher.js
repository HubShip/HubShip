// Check 24, the part that plays the hub: a worker that writes into a Git repository on the same account, speaking
// the Git protocol itself. It holds no account key: the repository comes through a binding, and the binding hands
// out a short-lived key for that one repository.
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const sha1 = async (bytes) => hex(await crypto.subtle.digest('SHA-1', bytes));
const object = async (type, body) => ({ type, body, id: await sha1(cat(enc.encode(`${type} ${body.length}\0`), body)) });
const deflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const u32 = (n) => Uint8Array.from([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const ZERO = '0'.repeat(40);

// Folders become trees inside trees. Git wants the names sorted, a folder as if its name ended in "/".
async function tree(entries, made) {
  const here = new Map();
  for (const [path, id] of entries) {
    const cut = path.indexOf('/');
    if (cut < 0) here.set(path, { mode: '100644', id });
    else { const name = path.slice(0, cut); if (!here.has(name)) here.set(name, { mode: '40000', inside: [] }); here.get(name).inside.push([path.slice(cut + 1), id]); }
  }
  const rows = [];
  for (const [name, e] of here) { if (e.inside) e.id = (await tree(e.inside, made)).id; rows.push({ name, sortAs: name + (e.inside ? '/' : ''), mode: e.mode, id: e.id }); }
  rows.sort((a, b) => (a.sortAs < b.sortAs ? -1 : a.sortAs > b.sortAs ? 1 : 0));
  const t = await object('tree', cat(...rows.map((r) => cat(enc.encode(`${r.mode} ${r.name}\0`), unhex(r.id)))));
  made.push(t);
  return t;
}
const sizeHead = (type, size) => { // the type and the length, seven bits at a time
  const out = []; let b = ({ commit: 1, tree: 2, blob: 3 }[type] << 4) | (size & 15); size = Math.floor(size / 16);
  while (size > 0) { out.push(b | 0x80); b = size & 0x7f; size = Math.floor(size / 128); }
  out.push(b); return Uint8Array.from(out);
};
async function pack(objects) {
  const parts = [enc.encode('PACK'), u32(2), u32(objects.length)];
  for (const o of objects) parts.push(sizeHead(o.type, o.body.length), await deflate(o.body));
  const body = cat(...parts);
  return cat(body, unhex(await sha1(body)));
}
const firstAddress = (x) => Object.values(x || {}).find((v) => typeof v === 'string' && v.startsWith('https://'));
const keyOf = (t) => (typeof t === 'string' ? t : t?.plaintext || t?.token || t?.secret || Object.values(t || {}).find((v) => typeof v === 'string' && v.length > 30));
// What a thing from the binding looks like, without what is in it: the names of its parts only.
const shape = (x) => (x && typeof x === 'object' ? (Array.isArray(x) ? [x.length, shape(x[0])] : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'object' && v ? shape(v) : typeof v]))) : typeof x);

async function push(env, { repo: name, files = {}, keep = {}, message = 'values' }) {
  const t0 = Date.now(), repo = await env.GIT.get(name), info = await repo.info();
  const remote = firstAddress(info)?.replace(/\/$/, '');
  if (!remote) return { ok: false, why: 'the binding gave no address', info: shape(info) };
  const key = keyOf(await repo.createToken('write', 600));
  const auth = { Authorization: `Bearer ${key}` };
  const refs = await fetch(`${remote}/info/refs?service=git-receive-pack`, { headers: auth });
  const refsText = await refs.text();
  if (!refs.ok) return { ok: false, why: 'asking what is there', status: refs.status, text: refsText.slice(0, 200) };
  const old = /([0-9a-f]{40}) refs\/heads\/main/.exec(refsText)?.[1] || ZERO;
  const made = [], ids = { ...keep };
  for (const [path, text] of Object.entries(files)) { const b = await object('blob', enc.encode(text)); made.push(b); ids[path] = b.id; }
  const top = await tree(Object.entries(ids), made);
  const now = Math.floor(Date.now() / 1000), who = `check <check@example.com> ${now} +0000`;
  const commit = await object('commit', enc.encode(`tree ${top.id}\n${old === ZERO ? '' : `parent ${old}\n`}author ${who}\ncommitter ${who}\n\n${message}\n`));
  made.push(commit);
  const packed = await pack(made);
  const line = `${old} ${commit.id} refs/heads/main\0 report-status agent=check-24\n`;
  const body = cat(enc.encode((line.length + 4).toString(16).padStart(4, '0') + line + '0000'), packed);
  const sent = await fetch(`${remote}/git-receive-pack`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/x-git-receive-pack-request', Accept: 'application/x-git-receive-pack-result' }, body });
  const report = dec.decode(await sent.arrayBuffer()).replace(/[^\x20-\x7e\n]/g, ' ');
  return { ok: sent.ok && /unpack ok/.test(report) && /ok refs\/heads\/main/.test(report), status: sent.status, report: report.slice(0, 200), before: old === ZERO ? 'nothing' : 'a commit', commit: commit.id, ids,
    objectsSent: made.length, packBytes: packed.length, plainBytes: made.reduce((n, o) => n + o.body.length, 0), tookMs: Date.now() - t0 };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.headers.get('Authorization') !== `Bearer ${env.CHECK_KEY}`) return new Response('not found', { status: 404 });
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    const answer = (x) => Response.json(x, { headers: { 'Cache-Control': 'no-store' } });
    try {
      if (url.pathname === '/make') return answer({ made: shape(await env.GIT.create(body.repo)) });
      if (url.pathname === '/push') return answer(await push(env, body));
      if (url.pathname === '/look') { const repo = await env.GIT.get(body.repo); return answer({ info: shape(await repo.info()), refs: await repo.listRefs().catch((e) => `failed: ${e.message}`), log: shape(await repo.log().catch((e) => `failed: ${e.message}`)) }); }
      if (url.pathname === '/read') {
        const repo = await env.GIT.get(body.repo), tried = [];
        for (const args of [{ path: body.path }, { path: body.path, ref: 'main' }, { path: body.path, branch: 'main' }]) {
          try { const got = await repo.readFile(args); const text = typeof got === 'string' ? got : got?.content ?? got?.text ?? (got?.body ? await new Response(got.body).text() : null); return answer({ ok: true, with: Object.keys(args), shape: shape(got), bytes: text?.length, mark: /"mark":"([^"]+)"/.exec(text || '')?.[1] }); }
          catch (e) { tried.push(`${Object.keys(args)}: ${e.message}`.slice(0, 160)); }
        }
        return answer({ ok: false, tried });
      }
      if (url.pathname === '/reader') { const repo = await env.GIT.get(body.repo); return answer({ remote: firstAddress(await repo.info()), key: keyOf(await repo.createToken('read', 600)) }); }
      if (url.pathname === '/drop') return answer({ dropped: shape(await env.GIT.delete(body.repo)) });
    } catch (e) { return answer({ ok: false, failed: String(e.message).slice(0, 300) }); }
    return new Response('not found', { status: 404 });
  },
};
