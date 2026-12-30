// The words of a page, found in its source: what a reader sees or hears, and links that differ by language.
// A page is written in English; another language is a table from the English to its own words (lang/<code>.mjs).
const HTML = /<!--[\s\S]*?-->|(>)([^<>]*[\p{L}][^<>]*)(?=<)|(\s(?:content|aria-label|alt|title|href|id)=")([^"]*)(?=")/gu;
const JS = /\/\*[\s\S]*?\*\/|(?:^|(?<=\s))\/\/.*$|(['"`])((?:(?!\1)[^\\]|\\[\s\S])*)\1/gm;

const each = (source, isJs, change) => source.replace(isJs ? JS : HTML, (all, a, b, c, d) => {
  const [open, word] = isJs ? [a, b] : a ? [a, b] : [c, d];
  if (word === undefined || !word.trim()) return all;
  const [, before, inner, after] = word.match(/^(\s*)([\s\S]*?)(\s*)$/);
  return open + before + change(inner) + after + (isJs ? open : '');
});
export const wordsIn = (source, isJs) => { const out = []; each(source, isJs, w => { out.push(w); return w; }); return out; };
/** The same page in the words of the table. What is not in the table stays, and is reported to `left`. */
export const translate = (source, isJs, table, used, left) => each(source, isJs, w => {
  if (Object.hasOwn(table, w)) { used.add(w); return table[w]; }
  left.push(w); return w;
});
