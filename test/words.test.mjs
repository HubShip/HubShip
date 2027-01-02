// The words of the console: the same in both languages, each one used, and none missing. And its script is a script.
// (The console itself is tried in a real browser: console-browser.test.mjs.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { APP_JS, SW_JS } from '../core/src/screen.js';
import { app } from '../core/src/screen/app.js';
import { CHARS } from '../core/src/screen/font.js';
import { graph } from '../core/src/screen/graph.js';
import { store } from '../core/src/screen/store.js';
import { WORDS } from '../core/src/screen/words.js';

test('every word is there in both languages, and none is empty', () => {
  assert.deepEqual(Object.keys(WORDS.ja).sort(), Object.keys(WORDS.en).sort());
  for (const k of Object.keys(WORDS.en)) { assert.equal(typeof WORDS.ja[k], typeof WORDS.en[k], k); assert.ok(WORDS.en[k] && WORDS.ja[k], k); }
});
test('no word is written twice: the later one would silently win', () => {
  const [, en, ja] = readFileSync(new URL('../core/src/screen/words.js', import.meta.url), 'utf8').split(/^  (?:en|ja): \{$/m);
  for (const part of [en, ja]) { const keys = [...part.replace(/'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, "''").replace(/\{[^{}]*\}/g, '').matchAll(/(?:^|[,\s])([a-zA-Z_]\w*): /g)].map((m) => m[1]); assert.ok(keys.length > 100); assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []); }
});
test('every word the console asks for is there, and none is left over', () => {
  const code = String(app) + String(graph) + String(store), asked = new Set([...code.matchAll(/\bt\.([a-zA-Z_]\w*)/g)].map((m) => m[1]));
  const starts = [...code.matchAll(/\bt\[(?:'(\w+_)' \+|`(\w+_)\$)/g)].map((m) => m[1] ?? m[2]); // t['a_' + x]: a family of words
  assert.deepEqual([...asked].filter((k) => !(k in WORDS.en)), []);
  assert.deepEqual(Object.keys(WORDS.en).filter((k) => !asked.has(k) && !starts.some((s) => k.startsWith(s)) && !new RegExp(`'${k}'`).test(code)), []);
});
test('the round letters hold every letter of the words, so that no heading is written in two kinds', () => { const have = new Set(CHARS), all = (x) => (typeof x === 'object' ? Object.values(x).flatMap(all) : [...String(x)]); assert.equal([...new Set(all(WORDS.ja))].filter((c) => c > '~' && !have.has(c) && !'°℃💰'.includes(c)).join(''), ''); });
test('the scripts are scripts', () => { for (const js of [APP_JS, SW_JS]) assert.doesNotThrow(() => new Function(js)); });
