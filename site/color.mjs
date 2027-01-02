// コード例に色を付ける。組み立てるときに済ませるので、ページに読み込むものは増えない。外のライブラリは使わない
import { esc } from './md.mjs';
const words = s => new RegExp(`(?:${s.split(' ').join('|')})\\b`, 'y');
const STR = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/y, NUM = /(?:0x[\da-fA-F]+|\d[\d_]*(?:\.\d+)?[a-zA-Z]*)\b/y, CALL = /[A-Za-z_]\w*(?=\s*\()/y, NAME = /[A-Za-z_$][\w$]*/y, HASH = /#.*/y, SLASH = /\/\/.*|\/\*[\s\S]*?\*\//y;
const JS = [['c', SLASH], ['s', /`(?:\\.|[^`\\])*`/y], ['s', STR], ['n', NUM], ['k', words('const let var function return if else for of in while new class import from export async await true false null undefined try catch throw')], ['f', CALL], ['', NAME]];
// 種類: c 注釈、s 文字列、n 数、k 決まった言葉、f 呼び出しや名前
const RULES = {
  js: JS, json: [['f', /"(?:\\.|[^"\\\n])*"(?=\s*:)/y], ['s', STR], ['n', /-?\d+(?:\.\d+)?/y], ['k', words('true false null')]],
  cpp: [['c', SLASH], ['k', /#\w+/y], ['s', /(?<=#include\s*)<[^>\n]+>/y], ['s', STR], ['n', NUM], ['k', words('const constexpr static void int float double bool char long unsigned auto struct return if else for while switch case break true false nullptr uint8_t uint16_t uint32_t int32_t size_t RTC_DATA_ATTR String JsonObjectConst JsonObject')], ['f', CALL], ['', NAME]],
  python: [['c', HASH], ['s', /[fbr]?(?:"""[\s\S]*?"""|'''[\s\S]*?''')/y], ['s', /[fbr]?(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/y], ['k', /@[\w.]+/y], ['n', NUM], ['k', words('import from def class return if elif else for in while with as try except finally raise yield lambda not and or is pass assert True False None async await')], ['f', CALL], ['', NAME]],
  sh: [['c', /(?<=^|\s)#.*/my], ['s', /"(?:\\.|[^"\\])*"|'[^']*'/y], ['k', /\$\w+|\$\{[^}]*\}/y], ['k', /(?<=\s)--?[A-Za-z][\w-]*/y], ['f', /(?<=(?:^|[|;&]\s*))[a-z][\w.-]*(?=\s)/my], ['', /[^\s"'$#|;&]+/y]],
  powershell: [['c', HASH], ['s', /"[^"]*"|'[^']*'/y], ['k', /\$\w+/y], ['f', /[A-Z][a-z]+-[A-Z]\w+/y], ['k', /(?<=\s)-[A-Za-z]\w*/y], ['', /[^\s"'$#]+/y]],
};
const mark = (k, t) => (k ? `<span class="t-${k}">${esc(t)}</span>` : esc(t));
export function color(code, lang) {
  if (lang === 'html') return html(code);
  const rules = RULES[lang]; if (!rules) return esc(code);
  let out = '', i = 0;
  next: while (i < code.length) {
    for (const [k, r] of rules) { r.lastIndex = i; const m = r.exec(code); if (m?.[0]) { out += mark(k, m[0]); i += m[0].length; continue next; } }
    out += esc(code[i++]);
  }
  return out;
}
/** タグと、その中の属性。script の中は JavaScript。 */
function html(code) {
  return code.split(/(<script\b[^>]*>[\s\S]*?<\/script>)/).map((part, n) => {
    const m = n % 2 && part.match(/^(<script\b[^>]*>)([\s\S]*?)(<\/script>)$/);
    return m ? tags(m[1]) + color(m[2], 'js') + tags(m[3]) : tags(part);
  }).join('');
}
const tags = s => s.split(/(<!--[\s\S]*?-->|<[^>]+>)/).map((t, n) => (!(n % 2) ? esc(t) : t.startsWith('<!--') ? mark('c', t)
  : t.split(/("[^"]*")/).map((x, k) => (k % 2 ? mark('s', x) : x.split(/(<[/!]?[\w-]+|>)/).map((y, j) => mark(j % 2 ? 'k' : '', y)).join(''))).join(''))).join('');
