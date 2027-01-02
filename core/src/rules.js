// Small questions about values: does it fit, and what does this calculation give. Nothing written by a person is ever run as a program.
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : typeof v === 'boolean' ? Number(v) : null);
export const OPS = ['>', '>=', '<', '<=', '=', '!=', 'has'];
/** { op, value } against a value. What is not there fits nothing. */
export function fits(v, { op, value }) {
  if (v === undefined || v === null) return false;
  const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : typeof v === 'boolean' ? Number(v) : null); // once more, because the browser is handed this function alone
  const a = num(v), b = num(value), numbers = a !== null && b !== null && !(typeof v === 'boolean' && typeof value === 'string' && !/^[01]$/.test(value));
  const text = typeof v === 'object' ? JSON.stringify(v) : String(v), same = numbers ? a === b : text === String(value);
  if (op === '=') return same;
  if (op === '!=') return !same;
  if (op === 'has') return text.toLowerCase().includes(String(value).toLowerCase());
  if (!numbers) return false;
  return op === '>' ? a > b : op === '>=' ? a >= b : op === '<' ? a < b : op === '<=' ? a <= b : false;
}

/** + - * / ( ) numbers and names of fields. null when a part is missing. try_: only look whether it can be read. */
export function calc(text, data, try_ = false) {
  const parts = String(text).match(/\s*([\d.]+|[\p{L}_][\p{L}\p{N}_]*|[-+*/()]|\S)/gu)?.map((p) => p.trim()) ?? []; let i = 0;
  const fail = () => { throw Object.assign(new Error('the calculation cannot be read'), { status: 400 }); };
  const one = () => {
    const p = parts[i++];
    if (p === '(') { const v = sum(); if (parts[i++] !== ')') fail(); return v; }
    if (p === '-') { const v = one(); return v === null ? null : -v; }
    if (p !== undefined && /^[\d.]+$/.test(p) && Number.isFinite(Number(p))) return Number(p);
    if (p !== undefined && /^[\p{L}_]/u.test(p)) return num(data[p]);
    return fail();
  };
  const both = (a, b, f) => { const v = a === null || b === null ? null : f(a, b); return Number.isFinite(v) ? v : null; };
  const times = () => { let v = one(); while (parts[i] === '*' || parts[i] === '/') { const o = parts[i++], w = one(); v = both(v, w, (a, b) => (o === '*' ? a * b : a / b)); } return v; };
  const sum = () => { let v = times(); while (parts[i] === '+' || parts[i] === '-') { const o = parts[i++], w = times(); v = both(v, w, (a, b) => (o === '+' ? a + b : a - b)); } return v; };
  const v = sum(); if (i < parts.length) fail();
  return try_ || v === null ? v : Number(v.toPrecision(12));
}
