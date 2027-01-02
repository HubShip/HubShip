// The guides are written twice: x.md (English) and x.ja.md (Japanese). When only one of them is changed, this finds it.
// It compares what does not depend on the language: chapters, tables, pictures, links between the pages, programs.
// Not compared: links to other sites (shops and laws differ by country), and drawings in text, which wrap differently.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const english = ['README', ...['docs', 'docs/guide', 'site'].flatMap((d) => readdirSync(join(root, d)).filter((f) => /^[\w-]+\.md$/.test(f)).map((f) => `${d}/${f.slice(0, -3)}`))];
/** What stays the same in every language, in the order of the page. */
function shape(text) {
  const out = { chapters: [], rows: [], pictures: [], links: [], programs: [] }; let program = null, chapter = '';
  for (const line of text.split('\n')) {
    const fence = line.match(/^\s*```(\w*)/);
    if (fence) { if (program) { out.programs.push(program); program = null; } else program = { kind: fence[1], lines: 0 }; continue; }
    if (program) { program.lines++; continue; }
    const head = line.match(/^#{1,4} (?:(\d+(?:[.-]\d+)?)\.? )?/); if (head) { chapter = head[1] ?? 'without a number'; out.chapters.push(chapter); }
    if (line.startsWith('|')) out.rows.push(`${chapter}: ${line.replace(/\\\|/g, '').split('|').length - 2} columns`);
    for (const [, , to] of line.matchAll(/(!?)\[(?:[^\]\\]|\\.)*\]\(([^)\s]+)\)/g)) {
      const plain = to.replace(/\.ja(\.\w+)/, '$1').replace('/HubShip/ja/', '/HubShip/').replace(/#.*/, '');
      if (plain && !/^https?:/.test(plain)) (/\.(png|svg)$/.test(plain) ? out.pictures : out.links).push(plain);
    }
  }
  return out;
}
const count = (list) => { const n = {}; for (const x of list) n[x] = (n[x] ?? 0) + 1; return n; };
const only = (a, b) => { const n = count(b); return a.filter((x) => !(n[x]-- > 0)); };

for (const page of english) test(`${page}: the English and the Japanese have the same parts`, () => {
  if (!existsSync(join(root, `${page}.ja.md`))) assert.fail(`${page}.ja.md is missing`);
  const [en, ja] = ['.md', '.ja.md'].map((e) => shape(readFileSync(join(root, page + e), 'utf8'))), said = [];
  for (const part of ['chapters', 'rows', 'pictures', 'links']) { const [a, b] = [en[part], ja[part]].map((l) => part === 'links' ? [...new Set(l)] : l), [e, j] = [only(a, b), only(b, a)]; if (e.length) said.push(`${part} only in English: ${e.join(', ')}`); if (j.length) said.push(`${part} only in Japanese: ${j.join(', ')}`); }
  const [e, j] = [en, ja].map((s) => s.programs.filter((p) => p.kind !== 'text').map((p) => `${p.kind}:${p.lines}`).join(' ')); if (e !== j) said.push(`programs (kind:lines): ${e} / ${j}`);
  assert.equal(said.join('\n'), '');
});

// Every heading of a guide has its number (4., 4-1.), so that one sees where a part belongs. The index, the first page and a page without headings have none.
test('the headings of the guides are numbered in order', () => {
  const said = [];
  for (const f of readdirSync(join(root, 'docs/guide')).filter((x) => x.endsWith('.md') && !/^(README|before)\./.test(x))) {
    let a = 0, b = 0, program = false;
    for (const line of readFileSync(join(root, 'docs/guide', f), 'utf8').split('\n')) {
      if (/^\s*```/.test(line)) program = !program; const m = !program && line.match(/^(###?) (.*)/); if (!m) continue;
      if (m[1] === '##') { a++; b = 0; } else b++; const want = m[1] === '##' ? `${a}. ` : `${a}-${b}. `; if (!m[2].startsWith(want)) said.push(`${f}: "${m[2]}" begins with "${want}"`);
    }
  }
  assert.equal(said.join('\n'), '');
});
