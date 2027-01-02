// Markdown を HTML にする。ガイドで使っている書き方だけ。外のライブラリは使わない
import { color } from './color.mjs';
export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// GitHub の見出しのアンカーと同じ付け方
export const slug = s => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');

export function inline(s, link) {
  const keep = [];
  const hold = h => `\u0000${keep.push(h) - 1}\u0000`;
  s = s.replace(/(`+)(.+?)\1/g, (_, q, c) => hold(`<code>${esc(c.replace(/^ (.*) $/, '$1'))}</code>`));
  s = s.replace(/<(https?:[^>\s]+)>/g, (_, u) => hold(`<a href="${esc(u)}">${esc(u)}</a>`)).replace(/<br\s*\/?>/g, () => hold('<br>'));
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|<>])/g, (_, c) => hold(esc(c)));
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, u) => hold(`<img src="${link(u, true)}" alt="${a}" loading="lazy">`));
  s = s.replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (_, t, u) => `${hold(`<a href="${link(u, false)}">`)}${t}${hold('</a>')}`);
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
  while (/\u0000\d+\u0000/.test(s)) s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[i]);
  return s;
}
export const cells = r => { const o = ['']; let q = false; const t = r.trim().replace(/^\|/, '').replace(/\|$/, ''); for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === '\\' && t[i + 1] === '|') { o[o.length - 1] += '|'; i++; } else if (c === '`') { q = !q; o[o.length - 1] += c; } else if (c === '|' && !q) o.push(''); else o[o.length - 1] += c; } return o.map(x => x.trim()); };

export function render(text, link) {
  const heads = [], used = {};
  const id = t => { const s = slug(t); const n = used[s] = (used[s] ?? -1) + 1; return n ? `${s}-${n}` : s; };
  const isTable = (L, i) => L[i].trim().startsWith('|') && /^\s*\|?\s*:?-+/.test(L[i + 1] ?? '');
  const LI = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
  function blocks(L) {
    let out = '', i = 0;
    while (i < L.length) {
      const l = L[i]; let m;
      if (!l.trim()) { i++; continue; }
      if ((m = l.match(/^\s*(```+|~~~+)\s*(\S*)/))) {
        const ind = l.match(/^\s*/)[0].length, code = []; i++;
        while (i < L.length && !L[i].trim().startsWith(m[1])) { code.push(L[i].slice(Math.min(ind, L[i].match(/^\s*/)[0].length))); i++; }
        i++; const lang = m[2];
        out += `<div class="code${lang === 'text' || !lang ? ' plain' : ''}"><pre tabindex="0"><code>${color(code.join('\n'), lang)}</code></pre></div>`; continue;
      }
      if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { const a = id(m[2]), n = m[1].length; heads.push({ n, id: a, text: m[2] }); out += `<h${n} id="${a}">${inline(m[2], link)}</h${n}>`; i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out += '<hr>'; i++; continue; }
      if (isTable(L, i)) {
        const h = cells(l); i += 2; const rows = [];
        while (i < L.length && L[i].trim().startsWith('|')) rows.push(cells(L[i++]));
        out += `<div class="table" tabindex="0"><table${h.length > 2 ? ' class="stack"' : ''}><thead><tr>${h.map(c => `<th>${inline(c, link)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${h.map((c, k) => `<td data-l="${esc(c.replace(/[*`]/g, ''))}">${inline(r[k] ?? '', link)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; continue;
      }
      if (/^\s*>/.test(l)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*> ?/, '')); out += `<blockquote>${blocks(q)}</blockquote>`; continue; }
      if ((m = l.match(LI))) {
        const base = m[1].length, ol = /\d/.test(m[2]), start = ol ? parseInt(m[2]) : 1; let items = '';
        while (i < L.length && (m = L[i].match(LI)) && m[1].length === base && /\d/.test(m[2]) === ol) {
          const w = L[i].length - m[3].length, sub = [m[3]]; i++;
          while (i < L.length) {
            if (!L[i].trim()) { let j = i; while (j < L.length && !L[j].trim()) j++; if (j < L.length && L[j].match(/^\s*/)[0].length > base) { sub.push(''); i++; continue; } break; }
            const ind = L[i].match(/^\s*/)[0].length;
            if (ind <= base) break;
            sub.push(L[i].slice(Math.min(ind, w))); i++;
          }
          const inner = blocks(sub); const one = inner.replace(/^<p>([\s\S]*?)<\/p>/, '$1'), tick = one.match(/^\[[ x]\] ([\s\S]*)$/); items += tick ? `<li class="tick"><label><input type="checkbox"><span>${tick[1]}</span></label></li>` : `<li>${one}</li>`;
          let j = i; while (j < L.length && !L[j].trim()) j++;
          const nx = L[j]?.match(LI); if (nx && nx[1].length === base && /\d/.test(nx[2]) === ol) i = j;
        }
        out += ol ? `<ol${start > 1 ? ` start="${start}"` : ''}>${items}</ol>` : `<ul>${items}</ul>`; continue;
      }
      const p = [];
      while (i < L.length && L[i].trim() && !(p.length && (/^\s*(```|~~~|>|#{1,6}\s)/.test(L[i]) || LI.test(L[i]) || isTable(L, i)))) p.push(L[i++].trim());
      const body = inline(p.join('\n'), link);
      out += /^<img [^>]*>$/.test(body) ? `<figure>${body}</figure>` : `<p>${body}</p>`;
    }
    return out;
  }
  const html = blocks(text.replace(/\r/g, '').split('\n'));
  return { html, heads };
}
