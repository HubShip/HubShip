// A trial: a number worked out from other numbers, in a Workflow (the Step "calc"). What is written is read here, piece
// by piece; nothing of it is ever run as a program. It knows + - * / and brackets, numbers, a few functions, and names
// of what the run holds: "data.level" (what started it), "answer.mean" (what a Step before read or was answered).
const FUNCTIONS = { or: (...a) => a.find(Number.isFinite) ?? NaN, min: Math.min, max: Math.max, abs: Math.abs, round: Math.round, sqrt: Math.sqrt, exp: Math.exp, ln: Math.log, pow: Math.pow };
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|((?:data|answer)\.[\w.-]*\w)|([a-z]+)(?=\s*\()|([-+*/(),]))/y;

/** The pieces of what is written, or null where it cannot be read. */
function pieces(text) {
  const out = []; TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    if (/^\s*$/.test(text.slice(TOKEN.lastIndex))) break;
    const m = TOKEN.exec(text); if (!m) return null;
    out.push(m[1] !== undefined ? { n: Number(m[1]) } : m[2] !== undefined ? { name: m[2] } : m[3] !== undefined ? { f: m[3] } : { op: m[4] });
  }
  return out;
}
/** null if it can be worked out (given numbers), else what is wrong with it. */
export function calcWrong(text) { if (typeof text !== 'string' || text.length > 200) return 'a short sum'; try { work(text, () => 1); return null; } catch (e) { return e.message; } }
/** The number, or null when a part of it is missing or it comes to nothing a number can be (a division by zero). */
export function calc(text, find) { try { const v = work(text, (name) => { const x = find(name); return typeof x === 'number' || (typeof x === 'string' && x.trim() !== '') ? Number(x) : NaN; }); return Number.isFinite(v) ? v : null; } catch { return null; } }

function work(text, find) {
  const p = pieces(text); if (!p || !p.length) throw new Error('not a sum');
  let i = 0;
  const is = (op) => p[i]?.op === op, need = (op) => { if (!is(op)) throw new Error(`"${op}" is missing`); i++; };
  // What is left of two large numbers is as fine as they were: 12345680.1 - 12345679.2 is 0.9, and not 0.9000000003.
  const added = (a, b) => { const v = a + b, top = Math.max(Math.abs(a), Math.abs(b)); return Number.isFinite(v) && top > 0 ? Number(v.toFixed(Math.min(100, Math.max(0, 13 - Math.floor(Math.log10(top)))))) : v; };
  const sum = () => { let v = product(); while (is('+') || is('-')) v = p[i++].op === '+' ? added(v, product()) : added(v, -product()); return v; };
  const product = () => { let v = sign(); while (is('*') || is('/')) v = p[i++].op === '*' ? v * sign() : v / sign(); return v; };
  const sign = () => (is('-') ? (i++, -sign()) : one());
  const one = () => {
    const t = p[i++]; if (!t) throw new Error('it ends too soon');
    if (t.n !== undefined) return t.n;
    if (t.name !== undefined) return find(t.name);
    if (t.f !== undefined) { const f = FUNCTIONS[t.f]; if (!f) throw new Error(`no such function: ${t.f}`); need('('); const args = [sum()]; while (is(',')) { i++; args.push(sum()); } need(')'); if (args.length > 4) throw new Error('too many parts'); return f(...args); }
    if (t.op === '(') { const v = sum(); need(')'); return v; }
    throw new Error(`"${t.op}" is not expected there`);
  };
  const v = sum(); if (i < p.length) throw new Error('something is left over'); return v;
}
