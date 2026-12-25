// node check.mjs   What people expect, use by use, against three rules for "who wins". On paper: no hub, no network.
import { last, lastKeeping, narrower } from './rules.mjs';
const D = (name, ...tags) => ({ name, tags });
const HOME = [D('居間の照明', '照明', '居間'), D('寝室の照明', '照明', '寝室'), D('居間の扇風機', '居間')];
const SHOPS = [D('画面1', '画面', '1号店'), D('画面2', '画面', '2号店'), D('冷蔵庫2', '冷蔵庫', '2号店')];
const LATE = D('新しい画面2', '画面', '2号店');
const MACHINES = [D('機械1', '機械'), D('機械2', '機械'), D('機械3', '機械')];
const HOUSE = [D('換気扇1', '1号', '換気扇'), D('換気扇2', '2号', '換気扇')];
const say = (at, to, value, more = {}) => ({ at, to, value, by: 'owner', ...more });
// [what happens, devices, order of tags, sayings, devices that come later, what is expected]
const CASES = [
  ['昨日、居間の照明だけ手で消した。今日、ボタンで照明を全部点ける', HOME, ['居間', '照明', '寝室'], [say(0, '居間の照明', 'off'), say(90000, ['照明'], 'on', { by: 'flow' })], [], { 居間の照明: 'on', 寝室の照明: 'on' }],
  ['照明を全部点けてから、居間を全部消す', HOME, ['居間', '照明', '寝室'], [say(0, ['照明'], 'on'), say(5000, ['居間'], 'off')], [], { 居間の照明: 'off', 寝室の照明: 'on', 居間の扇風機: 'off' }],
  ['居間を全部消してから、照明を全部点ける', HOME, ['照明', '居間', '寝室'], [say(0, ['居間'], 'off'), say(5000, ['照明'], 'on')], [], { 居間の照明: 'on', 寝室の照明: 'on', 居間の扇風機: 'off' }],
  ['居間を点けていた。寝るので、全部消す', HOME, ['照明', '居間', '寝室'], [say(0, ['居間'], 'on'), say(5000, 'all', 'off')], [], { 居間の照明: 'off', 寝室の照明: 'off', 居間の扇風機: 'off' }],
  ['2号店だけ「開店」。あとから全店を「夏」に。例外は残す', SHOPS, ['画面', '1号店', '2号店'], [say(0, ['画面', '2号店'], '開店'), say(5000, ['画面'], '夏', { keep: true })], [], { 画面1: '夏', 画面2: '開店' }],
  ['2号店だけ「開店」。あとから全店を「夏」に。全部そろえる', SHOPS, ['画面', '1号店', '2号店'], [say(0, ['画面', '2号店'], '開店'), say(5000, ['画面'], '夏')], [], { 画面1: '夏', 画面2: '夏' }],
  ['例外を残したあと、2号店に、画面が1台増える', SHOPS, ['画面', '1号店', '2号店'], [say(0, ['画面', '2号店'], '開店'), say(5000, ['画面'], '夏', { keep: true })], [LATE], { 画面1: '夏', 画面2: '開店', 新しい画面2: '開店' }],
  ['全部60秒、機械3だけ10秒。全部を120秒に。例外は残す', MACHINES, ['機械'], [say(0, 'all', 60), say(100, '機械3', 10), say(5000, 'all', 120, { keep: true })], [], { 機械1: 120, 機械2: 120, 機械3: 10 }],
  ['換気扇を手で止めた。10分後、自動が回そうとする', HOUSE, ['1号', '2号', '換気扇'], [say(0, ['1号', '換気扇'], 'on', { by: 'flow' }), say(5000, '換気扇1', 'off'), say(5600, ['1号', '換気扇'], 'on', { by: 'flow' })], [], { 換気扇1: 'off' }],
  ['換気扇を手で止めた。1時間後、自動が回そうとする', HOUSE, ['1号', '2号', '換気扇'], [say(0, ['1号', '換気扇'], 'on', { by: 'flow' }), say(5000, '換気扇1', 'off'), say(8600, ['1号', '換気扇'], 'on', { by: 'flow' })], [], { 換気扇1: 'on' }],
  ['あとから加わった端末も、まとまりの設定にそろう', SHOPS, ['画面', '1号店', '2号店'], [say(0, ['画面'], '夏')], [LATE], { 画面1: '夏', 新しい画面2: '夏' }],
];
const RULES = { '狭いほうが勝つ、まとまりは順番': narrower, 'あとから言ったほうが勝つ': last, 'あとから ＋ 例外を残せる ＋ 手が勝つ': lastKeeping };
const table = CASES.map(([what, devices, order, sayings, later, want]) => [what, ...Object.values(RULES).map((rule) => {
  let says = [];
  sayings.forEach((s, n) => { says = rule.set(says, { key: 'x', n, ...s }, devices); });
  const got = Object.fromEntries(Object.keys(want).map((name) => [name, rule.of(says, [...devices, ...later].find((d) => d.name === name), 'x', order)]));
  const off = Object.keys(want).filter((n) => got[n] !== want[n]);
  return off.length ? `NOT ${off.map((n) => `${n}=${got[n]}`).join(' ')}` : 'ok';
})]);
for (const r of table) console.log(`${r[0]}\n   ${Object.keys(RULES).map((n, i) => `${n}: ${r[i + 1]}`).join('\n   ')}`);
const sum = Object.keys(RULES).map((n, i) => [n, table.filter((r) => r[i + 1] === 'ok').length]);
console.log('\n' + sum.map(([n, k]) => `${n}: ${k} of ${CASES.length}`).join('\n'));
process.exit(sum.at(-1)[1] === CASES.length ? 0 : 1);
