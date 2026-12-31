// The words of the screen: the same in both languages, each one used, and none missing. And the script of the screen is
// a script. (The screen itself is tried in a real browser: browser.test.mjs.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { APP_JS, VIEW_JS } from '../core/src/screen.js';
import { app } from '../core/src/screen/app.js';
import { graph } from '../core/src/screen/graph.js';
import { EVENTS, HUB, SAYS } from '../core/src/screen/says.js';
import { view } from '../core/src/screen/view.js';
import { VIEW, WORDS } from '../core/src/screen/words.js';

test('every word is there in both languages', () => {
  assert.deepEqual(Object.keys(WORDS.ja).sort(), Object.keys(WORDS.en).sort());
  for (const l of ['en', 'ja']) assert.deepEqual(Object.entries(WORDS[l]).filter(([, v]) => typeof v !== 'string' || !v).map(([k]) => k), [], l);
});
test('what the hub tells about itself is there in both languages', () => { assert.deepEqual(Object.keys(HUB.ja), Object.keys(HUB.en)); for (const k of Object.keys(HUB.en)) assert.deepEqual(HUB.ja[k].match(/\{\d\}/g)?.sort(), HUB.en[k].match(/\{\d\}/g)?.sort(), k); });
test('every word the screen asks for is there, and none is left over', () => {
  const code = String(app) + String(graph), asked = new Set([...code.matchAll(/\bt\.([a-zA-Z_]\w*)/g)].map((m) => m[1]));
  assert.deepEqual([...asked].filter((k) => !(k in WORDS.en)), []);
  const named = (k) => asked.has(k) || code.includes(`'${k}'`) || new RegExp(`\\b${k}: \\{ blanks`).test(code) || k.startsWith('run_') || ['security', 'feature'].includes(k);
  assert.deepEqual(Object.keys(WORDS.en).filter((k) => !named(k)), []);
});
test("the hub's own sentences can be read in Japanese", () => {
  const say = (x) => SAYS.ja.reduce((s, [a, b]) => s.replace(new RegExp(a), b), x);
  for (const [was, is] of [['told', '通知した'], ['what started it: long is true: then', '始めたものの long は true → そのとき（then）'], ['kept as 水位計3: level, battery', '水位計3 の値として入れた: level, battery'], ['set: 2 device(s), 1 connected; left alone, set by hand a moment ago: 扇', '設定した: 2台（いま届いた 1台）。少し前に人が操作したので、そのままにした: 扇'], ['窓: door is "open": went on', '窓: door は "open" → 先へ'], ['temp is 21.5: stopped', 'temp は 21.5 → 止めた'], ['the limit passed: went on', '待つ時間が過ぎた → 先へ'], ['allow the host api.example.com first', '先に、ホスト api.example.com を許可してください（全体の設定 → ほかのサービス）'], ['the export does not fit: rows are missing', '復元できません: 行が足りません'], ['a sentence nobody foresaw', 'a sentence nobody foresaw']]) assert.equal(say(was), is);
  // Every kind of event the place writes has its word.
  const code = ['place.js', 'api.js', 'flows.js'].map((f) => readFileSync(new URL(`../core/src/place/${f}`, import.meta.url), 'utf8')).join('\n');
  const written = new Set([...code.matchAll(/\bevent\((?:[^,()]|\([^()]*\))+, ((?:[^,']*'[a-z ]+')+)/g)].flatMap((m) => [...m[1].matchAll(/'([a-z ]+)'/g)].map((x) => x[1])));
  assert.ok(written.size > 20, [...written].join());
  assert.deepEqual([...written].filter((w) => !(w in EVENTS.ja)), []);
});
test('the script of the screen is a script', () => { assert.doesNotThrow(() => new Function(APP_JS)); });
test('the page for looking at values has its words too, in both languages, and none is left over', () => {
  assert.deepEqual(Object.keys(VIEW.ja).sort(), Object.keys(VIEW.en).sort());
  for (const l of ['en', 'ja']) assert.deepEqual(Object.entries(VIEW[l]).filter(([, v]) => typeof v !== 'string' || !v).map(([k]) => k), [], l);
  const asked = new Set([...(String(view) + String(graph)).matchAll(/\bt\.([a-zA-Z_]\w*)/g)].map((m) => m[1]));
  assert.deepEqual([...asked].filter((k) => !(k in VIEW.en)), []); assert.deepEqual(Object.keys(VIEW.en).filter((k) => !asked.has(k)), []);
  assert.doesNotThrow(() => new Function(VIEW_JS));
});
