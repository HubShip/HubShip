// A mail as it came (RFC 5322, MIME): who sent it, the subject and the text. Files that came with it are not looked at.
const bin = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return s; };
const raw = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const words = (s, charset = 'utf-8') => { let d; try { d = new TextDecoder(charset.trim().toLowerCase()); } catch { d = new TextDecoder(); } return d.decode(raw(s)); };
const base64 = (s) => { const t = s.replace(/[^A-Za-z0-9+/]/g, ''); try { return atob(t.slice(0, t.length - (t.length % 4 === 1 ? 1 : 0))); } catch { return ''; } };
const quoted = (s) => s.replace(/[ \t]+(?=\r?\n|$)/g, '').replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

/** "=?utf-8?B?…?=" in a subject or a name. Pieces that follow each other in the same character set are joined first: a letter may be cut in two. */
function plain(s) {
  const out = []; let end = 0;
  for (const m of s.matchAll(/=\?([^?*\s]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi)) {
    const between = s.slice(end, m.index), last = out.at(-1), bytes = m[2].toLowerCase() === 'b' ? base64(m[3]) : quoted(m[3].replaceAll('_', ' ')); end = m.index + m[0].length;
    if (last?.set && !between.trim()) { if (last.set === m[1].toLowerCase()) { last.s += bytes; continue; } } else if (between) out.push({ s: between });
    out.push({ s: bytes, set: m[1].toLowerCase() });
  }
  out.push({ s: s.slice(end) });
  return out.map((p) => words(p.s, p.set)).join('');
}
function split(s) {
  const at = /\r?\n\r?\n/.exec(s), cut = at ? at.index : s.length, heads = [];
  for (const l of s.slice(0, cut).split(/\r?\n/)) if (/^[ \t]/.test(l) && heads.length) heads.at(-1)[1] += ' ' + l.trim(); else { const i = l.indexOf(':'); if (i > 0) heads.push([l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]); }
  return { heads, one: (k) => heads.find((h) => h[0] === k)?.[1] ?? '', body: at ? s.slice(cut + at[0].length) : '' };
}
const param = (v, k) => { const m = new RegExp(`;\\s*${k}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i').exec(v); return m ? m[1] ?? m[2] : undefined; };
const bare = (html) => html.replace(/<(style|script|head)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/\s+/g, ' ').replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|nbsp|apos));/gi, (_, d, x, n) => (n ? { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', apos: "'" }[n.toLowerCase()] : ((c) => (c <= 0x10ffff ? String.fromCodePoint(c) : ''))(d ? Number(d) : parseInt(x, 16))));

/** The words of it: a plain part if there is one, else what the HTML says. */
function texts(part, deep = 0) {
  const type = part.one('content-type') || 'text/plain', kind = type.split(';')[0].trim().toLowerCase();
  if (/^attachment/i.test(part.one('content-disposition')) || deep > 8) return {};
  if (kind.startsWith('multipart/')) {
    const mark = param(type, 'boundary'); if (!mark) return {}; const found = {};
    for (const p of part.body.split(new RegExp(`(?:^|\\r?\\n)--${mark.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:--)?[ \\t]*(?=\\r?\\n|$)`)).slice(1)) { const t = texts(split(p.replace(/^\r?\n/, '')), deep + 1); found.text ??= t.text; found.html ??= t.html; }
    return found;
  }
  if (kind !== 'text/plain' && kind !== 'text/html') return {};
  const how = part.one('content-transfer-encoding').toLowerCase(), t = words(how === 'base64' ? base64(part.body) : how === 'quoted-printable' ? quoted(part.body) : part.body, param(type, 'charset'));
  return kind === 'text/html' ? { html: bare(t) } : { text: t };
}
const domain = (a) => a.slice(a.lastIndexOf('@') + 1).toLowerCase();

/** proven: Cloudflare found that the mail really comes from the domain it names. It writes that on top; a line of the same name further down may be from anybody. */
export function readMail(bytes) {
  const m = split(bin(bytes)), froms = m.heads.filter((h) => h[0] === 'from'), line = froms[0]?.[1] ?? '', from = (/<([^<>\s]+@[^<>\s]+)>\s*$/.exec(line)?.[1] ?? /[^\s<>,;"]+@[^\s<>,;"]+/.exec(line)?.[0] ?? '').toLowerCase();
  const said = m.one('authentication-results').toLowerCase(), its = domain(from), { text, html } = texts(m);
  const proven = froms.length === 1 && Boolean(its) && said.startsWith('mx.cloudflare.net;') && said.split(';').some((x) => (/\bdmarc=pass\b/.test(x) && new RegExp(`header\\.from=${its.replace(/[.]/g, '\\.')}(\\s|$)`).test(x)) || (/\bspf=pass\b/.test(x) && domain(/smtp\.mailfrom=(\S+)/.exec(x)?.[1] ?? '') === its));
  return { from, name: plain(line.replace(/<[^<>]*>\s*$/, '')).trim().replace(/^"(.*)"$/, '$1') || from, subject: plain(m.one('subject')), text: (text ?? html ?? '').replaceAll('\r\n', '\n').trim(), proven };
}
/** Is this sender one of these? An address, or a domain with all that is in it. */
export const among = (list, from) => list.some((x) => (x.includes('@') ? x === from : domain(from) === x));
