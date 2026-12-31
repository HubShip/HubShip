// ガイドの図を作る。node site/figures.mjs → docs/guide/img/fig-*.svg（英語）と fig-*.ja.svg（日本語）
// 文は日本語で書き、英語は lang/figures.mjs の対応表から。図の中の言葉が全部そろったものだけ、英語でも作る
// 絵柄は icons.svg と同じ。GitHub の上でも見えるように、1枚ずつの SVG にする。スマホで読めるよう、幅 600 に大きめの字
import { readFileSync as read, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import EN from './lang/figures.mjs';
const here = dirname(fileURLToPath(import.meta.url)), out = process.env.FIG_OUT || join(here, '../docs/guide/img');
const symbols = Object.fromEntries([...(read(join(here, 'icons.svg'), 'utf8') + read(join(here, 'more-icons.svg'), 'utf8')).matchAll(/<symbol id="i-(\w+)"[\s\S]*?<\/symbol>/g)].map(m => [m[1], m[0]]));
const own = (id, body) => { symbols[id] = `<symbol id="i-${id}" viewBox="0 0 64 64">${body}</symbol>`; };
own('hubship', read(join(here, 'logo.svg'), 'utf8').replace(/^<svg[^>]*>|<\/svg>\s*$/g, ''));

const INK = '#20242c', SUB = '#4a515c', SKY = '#d8f1fa', RED = '#c6340f', BLUE = '#1b7199', SUN = '#ffd23f', LINE = '#b9c0c8';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const W = 600;
let body, used, H, en = false, lack;
const usedWords = new Set();
/** 図の言葉。英語のときは、対応表から。英語だけ言い方を分けたいときは、後ろに @ と名前を付ける（日本語では、消える） */
const say = t => { const s = String(t); if (!en) return s.replace(/@\w+$/, ''); if ( !/[\u3040-\u30ff\u4e00-\u9fff]/.test(s)) return s; if (!Object.hasOwn(EN, s)) { lack.push(s); return s; } usedWords.add(s); return EN[s]; };
const add = s => { body += s; };
const text = (x, y, s, { size = 19, w = 400, a = 'start', c = INK } = {}) => say(s).split('\n').forEach((l, i) => add(`<text x="${x}" y="${y + i * size * 1.4}" font-size="${size}"${w > 400 ? ' font-weight="700"' : ''}${a === 'start' ? '' : ` text-anchor="${a}"`} fill="${c}">${esc(l)}</text>`));
const mid = (x, y, s, o = {}) => text(x, y, s, { a: 'middle', ...o });
const icon = (n, x, y, s = 64) => { if (!symbols[n]) throw new Error('絵がない: ' + n); used.add(n); add(`<use href="#i-${n}" x="${x}" y="${y}" width="${s}" height="${s}"/>`); };
const box = (x, y, w, h, c = '#fff', r = 14) => add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`);
const path = (d, c = INK, w = 3, x = '') => add(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${x}/>`);
function arrow(x1, y1, x2, y2, c = INK, w = 4) {
  const a = Math.atan2(y2 - y1, x2 - x1), p = (r, t) => `${(x2 - r * Math.cos(a + t)).toFixed(1)} ${(y2 - r * Math.sin(a + t)).toFixed(1)}`;
  path(`M${x1} ${y1}L${p(8, 0)}`, c, w); add(`<path fill="${c}" d="M${x2} ${y2}L${p(17, .48)}L${p(17, -.48)}z"/>`);
}
const names = new Set();
function fig(name, h, alt, draw, bg = SKY) {
  for (const e of [false, true]) {
    en = e; lack = []; body = ''; used = new Set(); H = typeof h === 'function' ? h() : h; const title = say(alt); draw();
    if (lack.length) { if (Object.hasOwn(EN, alt)) throw new Error(`fig-${name}: lang/figures.mjs にない言葉: ${lack.join(' | ')}`); continue; }
    const file = `fig-${name}${e ? '' : '.ja'}.svg`;
    const defs = [...used].map(n => symbols[n]).join('');
    writeFileSync(join(out, file), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" font-family="'Hiragino Sans','Noto Sans JP','Noto Sans CJK JP','Yu Gothic',Meiryo,sans-serif"><title>${esc(title)}</title>${defs ? `<defs>${defs}</defs>` : ''}<rect width="${W}" height="${H}" rx="20" fill="${bg}"/>${body}</svg>\n`);
    names.add(file);
  }
}
// やりとりの図。who: [絵, 名前][]、rows: {from,to,t,sub} 矢印 / {at,t} その場ですること / {gap} 時間がたつ / {sleep}/{wake} 眠る、起きる
function talk(name, alt, who, rows) {
  const X = who.length === 2 ? [96, 504] : [78, 300, 522], top = 116;
  const lay = () => { // 高さと幅は、その言葉で決まる
    let y = top + 14; const plan = rows.map(r0 => { const r = { ...r0 }; for (const k of ['t', 'gap', 'sub']) if (r[k]) r[k] = say(r[k]); const n = (r.t ?? r.gap ?? '').split('\n').length, h = r.gap ? 50 : r.sleep !== undefined || r.wake !== undefined ? 6 : r.at !== undefined ? 24 + n * 25 : 22 + n * 26 + (r.sub ? 22 : 0); const at = y; y += h; return { ...r, y: at, h, n }; });
    return { plan, end: y + 14 };
  };
  fig(name, () => lay().end + 12, alt, () => {
    const { plan, end } = lay();
    who.forEach(([, ,], i) => path(`M${X[i]} ${top}V${end}`, LINE, 4));
    const z = {}; const night = (i, a, b) => box(X[i] - 11, a, 22, b - a, '#6d7a8a', 11);
    for (const r of plan) { if (r.sleep !== undefined) z[r.sleep] = r.y; if (r.wake !== undefined) { night(r.wake, z[r.wake], r.y); delete z[r.wake]; } }
    for (const i in z) night(+i, z[i], end);
    who.forEach(([ic, t], i) => { icon(ic, X[i] - 32, 14, 64); mid(X[i], 104, t, { size: 18, w: 700 }); });
    for (const r of plan) {
      if (r.gap) { box(60, r.y + 8, W - 120, 32, '#fff3c4', 16); mid(W / 2, r.y + 31, r.gap, { size: 17 }); }
      else if (r.at !== undefined) {
        const w = Math.max(...r.t.split('\n').map(l => wide(l, 17))) + 28, l = r.at === 0 ? X[0] - 14 : r.at === who.length - 1 ? X[r.at] + 14 - w : X[r.at] - w / 2;
        box(Math.max(8, Math.min(W - 8 - w, l)), r.y + 5, w, r.n * 25 + 10, '#fff', 10); text(Math.max(8, Math.min(W - 8 - w, l)) + 14, r.y + 29, r.t, { size: 17 });
      } else if (r.to !== undefined) {
        const a = X[r.from], b = X[r.to], d = Math.sign(b - a), yy = r.y + r.n * 26 + 8, c = r.to > r.from ? BLUE : RED;
        mid((a + b) / 2, r.y + 21, r.t, { size: 18 }); arrow(a + d * 14, yy, b - d * 14, yy, c); if (r.sub) mid((a + b) / 2, yy + 22, r.sub, { size: 16, c: SUB });
      }
    }
  });
}
const wide = (s, z) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? .58 : 1) * z, 0);
const D = 'デバイス', S = 'HubShip';

/* ---- はじめての HubShip ---- */
fig('whole', 430, 'デバイスと人は、直接はつながらない。どちらも、あいだにある HubShip につなぐ', () => {
  icon('temp', 30, 22, 60); icon('fan', 108, 22, 60); icon('screen', 186, 22, 60); mid(138, 112, 'デバイス@many', { w: 700 });
  icon('person', 362, 22, 60); icon('phone', 436, 22, 60); icon('pc', 508, 22, 60); mid(465, 112, '人', { w: 700 });
  arrow(40, 128, 40, 238, BLUE); text(52, 190, '値を送る', { size: 17 }); arrow(140, 238, 140, 128, RED); text(152, 190, 'コマンドを受け取る', { size: 17 });
  arrow(336, 128, 336, 238, BLUE); text(348, 190, '見る、決める', { size: 17 }); arrow(470, 238, 470, 128, RED); text(482, 190, '通知が来る', { size: 17 });
  box(24, 246, 552, 160); icon('hubship', 46, 272, 76); text(144, 288, 'HubShip', { size: 24, w: 700 }); text(144, 316, '自分の Cloudflare のアカウントの中', { size: 17, c: SUB });
  text(144, 350, '値をためる　渡すものを預かる\nオートメーションを動かす', { size: 19 });
});
/* ---- はじめての HubShip: なぜ、この形か ---- */
fig('mailbox', 396, '外から、家の中のデバイスは呼べない。デバイスのほうから HubShip へつなぐと、返事にコマンドが入っている', () => {
  const home = (y, c) => { add(`<path fill="${c}" d="M392 ${y + 62}L472 ${y + 14}l80 48v84H392z"/>`); add(`<path fill="#c6340f" d="M472 ${y + 4}l-92 54 8 12 84-50 84 50 8-12z"/>`); };
  box(14, 14, 572, 178); text(32, 46, '外から呼ぶと', { w: 700, size: 20 }); home(28, '#e8dfd0'); icon('fan', 442, 92, 60); icon('phone', 34, 76, 62); arrow(112, 106, 352, 106, SUB, 4); add('<circle cx="366" cy="106" r="22" fill="#fff"/>'); path('M356 96l20 20M376 96l-20 20', RED, 8); text(120, 148, '家の入口で、止められる', { size: 17 });
  box(14, 204, 572, 178); text(32, 236, 'デバイスからつなぐと', { w: 700, size: 20 }); home(218, '#e8dfd0'); icon('fan', 442, 282, 60); icon('hubship', 34, 266, 62); arrow(384, 284, 112, 284, BLUE); mid(246, 274, '「34度です」', { size: 17 }); arrow(112, 322, 384, 322, RED); mid(246, 350, '返事に「回して」', { size: 17 });
});
fig('own-room', 356, '運営されたサービスは、みんなの記録が会社の中にある。HubShip は、自分の記録が自分の場所にある。その代わり、世話も自分でする', () => {
  const col = (x, t, rows, c) => { box(x, 14, 280, 328, c); mid(x + 140, 44, t, { w: 700, size: 19 }); rows.forEach((r, i) => text(x + 18, 232 + i * 38, r, { size: 17 })); };
  col(14, '運営されたサービス', ['みんなの記録が、会社に', '会社がやめたら、終わり', '世話は、会社がする'], '#fff'); col(306, 'HubShip', ['自分の記録が、自分の所に', '置いたものは、動き続ける', '世話は、自分でする'], '#fff3c4');
  box(64, 62, 180, 140, '#8e98a3', 6); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { box(76 + c * 42, 72 + r * 42, 32, 32, '#fff', 4); path(`M${81 + c * 42} ${96 + r * 42}l7-${6 + (r + c) % 3 * 3} 7 4 8-${8 + c % 2 * 4}`, BLUE, 3); }
  box(376, 72, 140, 130, '#fff', 8); path('M376 72h140v130H376z', INK, 5); path('M392 172l22-22 20 12 26-42 20 8', BLUE, 6); icon('key', 486, 146, 62);
});
fig('three-words', 318, 'ワークスペースの中に、デバイスと、データセットがある。デバイスが送った値は、データセットに入る。デバイスを替えても、グラフは続く', () => {
  box(14, 14, 572, 290, '#fff'); path('M30 14H570a16 16 0 0 1 16 16V288a16 16 0 0 1-16 16H30a16 16 0 0 1-16-16V30a16 16 0 0 1 16-16z', INK, 4); text(34, 50, 'ワークスペース', { w: 700, size: 21 }); text(204, 50, '例: 1号ハウス', { size: 18, c: SUB });
  box(36, 70, 214, 212, SKY); text(54, 102, 'デバイス', { w: 700, size: 20 }); icon('temp', 50, 122, 60); text(118, 160, '温度計', { size: 18 }); icon('fan', 50, 202, 60); text(118, 240, '換気扇', { size: 18 });
  arrow(234, 152, 330, 152, BLUE); mid(290, 136, '値', { size: 17 });
  box(338, 70, 226, 212, '#fff3c4'); text(356, 102, 'データセット', { w: 700, size: 20 }); path('M362 122V222H544', LINE, 4); path('M368 206l24-14 20 8 26-44 24-14 22 16 26 30 24 6', BLUE, 5); text(356, 254, '1号ハウスの温度', { size: 17 });
});
fig('own-key', 266, 'デバイスごとに、専用の URL が1つ。1つが漏れても、開くのはそのデバイスの扉だけ', () => {
  [['temp', '温度計@short', 0], ['fan', '換気扇', 1], ['screen', '画面', 0]].forEach(([ic, t, lost], i) => {
    const x = 18 + i * 192; box(x, 14, 180, 238, lost ? '#ffe3da' : '#fff'); icon(ic, x + 20, 28, 58); text(x + 88, 64, t, { w: 700, size: 18 }); icon('key', x + 26, 104, 48); arrow(x + 80, 128, x + 112, 128, INK, 4);
    add(`<path fill="${lost ? '#ffd23f' : '#7c4a2d'}" d="M${x + 122} 98h44v66h-44z"/><circle cx="${x + 157}" cy="132" r="4" fill="${lost ? INK : '#ffd23f'}"/>`); mid(x + 90, 200, lost ? '漏れたら、\nここだけ再生成' : 'ほかの URL では、\n開かない', { size: 16 });
  });
});
fig('pace', 300, '送る間隔を長くすると、電池は長くもち、置ける数は増える。1分ごとで約6日と20台ほど、10分ごとで約52日と200台ほど', () => {
  text(24, 42, '送る間隔', { w: 700, size: 18 }); text(170, 42, '電池がもつ日数', { w: 700, size: 18 }); text(400, 42, '無料で置ける数', { w: 700, size: 18 });
  [['1分ごと', '約6日', 1, '20台ほど', 1], ['10分ごと@short', '約52日', 4, '200台ほど', 6]].forEach(([t, d, n, c, m], i) => { const y = 58 + i * 116; box(14, y, 572, 104); text(28, y + 58, t, { w: 700, size: 20 }); for (let k = 0; k < n; k++) icon('battery', 166 + k * 46, y + 14, 42); text(170, y + 84, d, { size: 18 }); for (let k = 0; k < m; k++) icon('temp', 396 + k * 28, y + 14, 42); text(400, y + 84, c, { size: 18 }); });
}, '#fff3c4');
fig('note-bell', 330, '貼り紙は、眠っていたデバイスが起きたときに読める。呼び鈴は、期限までに起きなければ、鳴ったことにならない', () => {
  const row = (y, t, s, c, r) => { box(14, y, 572, 146); text(30, y + 32, t, { w: 700, size: 20 }); text(30, y + 58, s, { size: 16, c: SUB }); box(40, y + 96, 330, 24, '#6d7a8a', 12); mid(150, y + 114, '眠っている', { size: 15, c: '#fff' }); box(374, y + 96, 190, 24, SUN, 12); mid(420, y + 114, '起きた', { size: 15 }); mid(478, y + 82, r, { size: 17, w: 700, c }); };
  row(14, '貼り紙: 目標の状態', '例: 換気扇は、回っていてほしい', '#1f7a3a', '読んで、回す'); add('<path fill="#ffd23f" stroke="#20242c" stroke-width="3" d="M262 84h34v34h-34z"/>'); path('M268 95h22M268 105h14', INK, 3); path('M300 98H384', '#1f7a3a', 4, ' stroke-dasharray="1 9"');
  row(170, '呼び鈴: 1回だけ、して', '例: ブザーを、1回鳴らして', RED, '期限切れ。しない'); icon('sound', 256, 234, 46); path('M308 254H340', RED, 4, ' stroke-dasharray="1 9"'); path('M346 246l14 14M360 246l-14 14', RED, 5);
});
/* ---- 裏側 ---- */
fig('room-inside', 330, '部屋には、自分のノート、目覚まし時計、つないだままの電話線がある。用がなければ、線をつないだまま眠る', () => {
  box(120, 14, 466, 302, '#fff'); path('M136 14H570a16 16 0 0 1 16 16V300a16 16 0 0 1-16 16H136a16 16 0 0 1-16-16V30a16 16 0 0 1 16-16z', INK, 4); text(142, 48, '部屋（ワークスペース1つに、1つ）', { w: 700, size: 19 });
  [['book', 'ノート', '値、イベント、\nオートメーション'], ['clock', '目覚まし', '「15分後に、\n起こして」']].forEach(([ic, t, s], i) => { const x = 146 + i * 216; box(x, 66, 204, 130, '#fff3c4'); icon(ic, x + 12, 80, 60); text(x + 82, 104, t, { w: 700, size: 18 }); text(x + 82, 132, s, { size: 14, c: SUB }); });
  box(146, 210, 420, 88, '#6d7a8a'); mid(356, 246, 'することがなければ、眠る', { w: 700, size: 18, c: '#fff' }); mid(356, 276, '線はつないだまま。眠る間は、数えない', { size: 16, c: '#fff' });
  ['temp', 'fan', 'pc'].forEach((ic, i) => { icon(ic, 14, 60 + i * 84, 54); path(`M72 ${88 + i * 84}H120`, BLUE, 6); add(`<circle cx="120" cy="${88 + i * 84}" r="8" fill="${BLUE}"/>`); });
});
fig('allowance', 264, '温度計が20台、1分ごとに線で送るとき。1日に使えるうち、部屋への要求は約1.4パーセント、ノートに書く行は約2.9パーセントを使う', () => {
  text(24, 42, '温度計20台で、1日に使う量', { w: 700, size: 20 });
  [['部屋への要求', 1440, '1,440 / 100,000回'], ['ノートに書く行', 2900, '2,900 / 100,000行']].forEach(([t, n, l], i) => { const y = 60 + i * 96; box(14, y, 572, 84); text(28, y + 32, t, { w: 700, size: 18 }); text(572, y + 32, l, { size: 17, a: 'end' }); box(28, y + 46, 544, 22, '#d9dde2', 6); add(`<rect x="28" y="${y + 46}" width="${(544 * n / 1e5).toFixed(1)}" height="22" fill="${RED}"/>`); });
}, '#fff3c4');
/* ---- 決める前に ---- */
fig('needs', 372, '要るもの。もうあるもの、無料のもの、買うもの、自分でやること', () => {
  [['もうある', [['phone', 'スマホかパソコン'], ['antenna', 'Wi-Fi'], ['battery', '電源か、電池']], '#fff'], ['無料', [['hubship', 'HubShip'], ['files', 'Cloudflare への登録']], '#fff'], ['買う', [['board', '小さなコンピューター'], ['temp', '測る部品'], ['fan', '動かす部品']], '#fff3c4'], ['自分でやる', [['key', '線でつなぐ、書きこむ'], ['book', 'オートメーションを作る']], '#fff3c4']].forEach(([t, l, c], i) => { const x = 14 + i % 2 * 290, y = 14 + (i >> 1) * 176; box(x, y, 282, 168, c); text(x + 16, y + 32, t, { w: 700, size: 20 }); l.forEach(([ic, n], k) => { icon(ic, x + 16, y + 44 + k * 40, 34); text(x + 60, y + 68 + k * 40, n, { size: 17 }); }); });
});
fig('stairs', 330, '自分でやることの、4つの段。1 画面で欄を埋める。2 見本のプログラムを書きこむ。3 部品を線でつなぐ。4 プログラムを書く', () => {
  [['pc', '画面で、\n欄を埋める', '知識は\n要らない'], ['board', '見本を\n書きこむ', 'ケーブル\n1本で'], ['temp', '線で\nつなぐ', '電子工作の\nはじめ'], ['files', 'プログラム\nを書く', '見本が\nないときだけ']].forEach(([ic, t, s], i) => { const x = 14 + i * 144, y = 116 - i * 34, h = 330 - y; box(x, y, 138, h + 20, i < 3 ? SUN : '#fff', 12); icon(ic, x + 12, y + 12, 46); text(x + 14, y + 86, t, { w: 700, size: 18 }); text(x + 14, y + 142, s, { size: 15, c: INK }); });
});
fig('road', 210, 'はじめから終わりまでの道。デプロイする、つなぐ、見る、通知を受ける、動かす、増やす、やめる', () => {
  path('M52 78H548', SUN, 18); [['hubship', 'デプロイ'], ['board', 'つなぐ@road'], ['screen', '見る'], ['phone', '通知'], ['fan', '動かす'], ['temp', '増やす'], ['files', 'やめる']].forEach(([ic, t], i) => { const x = 52 + i * 82.6; add(`<circle cx="${x}" cy="78" r="36" fill="#fff" stroke="${INK}" stroke-width="4"/>`); icon(ic, x - 22, 56, 44); mid(x, 144, t, { w: 700, size: 17 }); });
  mid(300, 188, 'どこでやめても、よい', { size: 17, c: SUB });
});
fig('two-ways', 372, 'つないだままのデバイスには、コマンドがすぐ届く。ときどき来るデバイスには、次に来たときに届く', () => {
  const row = (y, ic, t, s) => { box(16, y, 568, 166); icon(ic, 30, y + 14, 46); text(88, y + 34, t, { w: 700, size: 20 }); text(88, y + 60, s, { size: 17, c: SUB }); };
  row(14, 'fan', 'つないだまま', '電源のあるデバイス。動かされるデバイス'); path('M50 118H550', BLUE, 12); arrow(300, 84, 300, 110, RED); text(312, 100, 'コマンド', { size: 17 }); add(`<circle cx="312" cy="118" r="9" fill="${SUN}" stroke="${INK}" stroke-width="3"/>`); mid(330, 156, 'すぐ届く（1秒ほど）', { size: 18, w: 700 });
  row(192, 'battery', 'ときどき', '電池で眠るデバイス。測るだけのデバイス'); path('M50 296H550', LINE, 5, ' stroke-dasharray="2 12"'); for (const x of [70, 230, 390, 550]) add(`<circle cx="${x}" cy="296" r="10" fill="${BLUE}"/>`); arrow(300, 262, 300, 288, RED); text(312, 278, 'コマンド', { size: 17 }); add(`<circle cx="390" cy="296" r="9" fill="${SUN}" stroke="${INK}" stroke-width="3"/>`); mid(390, 334, '次に来たときに届く', { size: 18, w: 700 });
});

/* ---- 裏側は、どう動いているのか ---- */
fig('on-demand', 330, '借りたサーバーは、用がなくてもずっと動いている。Cloudflare に置いたプログラムは、用があるときだけ動く', () => {
  box(16, 14, 568, 144); text(36, 48, 'サーバーを借りる', { w: 700, size: 20 }); box(36, 70, 528, 34, RED, 8); mid(300, 94, 'ずっと動いている', { c: '#fff', size: 18, w: 700 }); text(36, 138, '使わない時間のぶんも、払う', { size: 18 });
  box(16, 172, 568, 144); text(36, 206, 'Cloudflare に置く', { w: 700, size: 20 }); box(36, 228, 528, 34, '#eef1f4', 8); for (let i = 0; i < 9; i++) box(52 + i * 61, 228, 9, 34, BLUE, 3); text(36, 296, 'デバイスが送信した一瞬だけ動く。あとは止まっている', { size: 18 });
});
fig('parts', 470, 'デバイス、ブラウザー、外のサービスは、受付に来る。受付が URL を見て、ワークスペースごとの部屋へ通す。画面のファイルは、棚から渡す', () => {
  [['temp', 'デバイス@many'], ['pc', 'ブラウザー'], ['phone', 'スマホ、外']].forEach(([ic, t], i) => { const x = 100 + i * 200; icon(ic, x - 28, 14, 56); mid(x, 94, t, { size: 18 }); arrow(x, 104, 300 + (i - 1) * 90, 148); });
  box(110, 152, 380, 82, SUN); mid(300, 186, '受付（Worker）', { w: 700, size: 21 }); mid(300, 215, 'URL が正しいものだけを、通す', { size: 17 });
  arrow(110, 234, 90, 290); arrow(300, 234, 300, 290); arrow(490, 234, 510, 290);
  box(14, 294, 160, 158); icon('files', 66, 306, 56); mid(94, 388, '棚のファイル', { w: 700, size: 18 }); mid(94, 414, '画面そのもの\n（静的アセット）', { size: 15 });
  box(186, 294, 228, 158); icon('temp', 206, 306, 48); icon('clock', 276, 306, 48); icon('book', 346, 306, 48); mid(300, 384, 'ワークスペースごとの部屋', { w: 700, size: 16 }); mid(300, 410, '家、畑、店に1つずつ\n（Durable Object）', { size: 15 });
  box(426, 294, 160, 158); icon('key', 478, 306, 56); mid(506, 388, '全体の部屋', { w: 700, size: 18 }); mid(506, 414, '入ってよい人、\n設定、秘密', { size: 15 });
});
fig('hourly', 330, '温度計は1分ごとに値を送り、部屋はそのたびに一瞬だけ起きて、また眠る。ノートに書くのは、1時間に1回', () => {
  icon('temp', 14, 26, 54); text(80, 46, '温度計は、1分ごとに送る', { w: 700, size: 18 }); for (let i = 0; i < 60; i++) add(`<circle cx="${84 + i * 8.36}" cy="70" r="3" fill="${BLUE}"/>`);
  icon('hubship', 14, 118, 54); text(80, 136, '部屋は、そのたびに一瞬起きて、また眠る', { w: 700, size: 18 }); box(80, 150, 500, 30, '#6d7a8a', 8); for (let i = 0; i < 60; i++) box(82.500 + i * 8.36, 150, 3, 30, SUN, 1);
  icon('book', 14, 214, 54); text(80, 234, 'ノートに書くのは、1時間に1回', { w: 700, size: 18 }); box(80, 248, 500, 30, '#fff', 8); box(556, 248, 24, 30, RED, 5);
  text(80, 308, '0分', { size: 16, c: SUB }); text(580, 308, '60分', { size: 16, c: SUB, a: 'end' });
});
fig('alarm', 350, '32度をこえると、部屋は目覚ましを15分後に合わせて眠る。15分後もこえていれば、換気扇を回し、通知する', () => {
  path('M60 262H570', LINE, 3); path('M60 122H570', RED, 3, ' stroke-dasharray="4 9"'); text(60, 110, 'しきい値 32度', { size: 17 });
  box(212, 122, 186, 140, '#fff', 0); path('M60 122H570', RED, 3, ' stroke-dasharray="4 9"'); path('M60 214C130 208 170 150 212 122S310 74 398 78S480 100 570 162', BLUE, 6);
  for (const [x, y] of [[212, 122], [398, 78]]) add(`<circle cx="${x}" cy="${y}" r="9" fill="${SUN}" stroke="${INK}" stroke-width="3"/>`);
  icon('clock', 279, 158, 52); mid(305, 244, '15分、眠って待つ', { size: 18, w: 700 }); icon('fan', 416, 176, 52); icon('phone', 474, 176, 52);
  mid(180, 294, 'こえた\n目覚ましを合わせる', { size: 17 }); mid(440, 294, 'まだこえている\n回す、通知する', { size: 17 });
  text(20, 34, '温度（見本）', { size: 16, c: SUB });
});

/* ---- つながり方 ---- */
fig('round-trip', 376, 'デバイスは、値、報告された状態、イベント、済ませたコマンドを送る。返事には、どこまで受信済みか、時計と送信間隔、目標の状態、まだのコマンドが入る', () => {
  icon('board', 100, 14, 64); mid(132, 104, D, { w: 700 }); icon('hubship', 436, 14, 64); mid(468, 104, S, { w: 700 });
  arrow(186, 40, 414, 40, BLUE, 5); arrow(414, 68, 186, 68, RED, 5);
  const list = (x, t, c, l) => { box(x, 122, 280, 236); box(x, 122, 280, 40, c); mid(x + 140, 149, t, { c: '#fff', w: 700, size: 18 }); l.forEach((s, i) => text(x + 16, 194 + i * 44, s, { size: 17 })); };
  list(14, '持って行くもの', BLUE, ['値（何秒前に、いくつ）', '報告された状態（state）', '起きたこと（イベント）', '済ませたコマンドの結果']);
  list(306, '持ち帰るもの', RED, ['ここまで受信済み、保存済み', '時計と、送信間隔', '目標の状態', 'まだしていないコマンド']);
});
talk('stay', 'つないだままのデバイス。つなぐと、時計、送信間隔、目標の状態、待っていたコマンドが届く。60秒ごとに値を送る。画面で変えたことは、1秒ほどで届く', [['fan', D], ['hubship', S]], [
  { from: 0, to: 1, t: 'つなぐ' }, { from: 1, to: 0, t: '時計、送信間隔60秒、\ndesired の全部、待っていたコマンド' }, { from: 0, to: 1, t: '値、状態', sub: '60秒ごと' }, { from: 1, to: 0, t: 'ここまで受信済み' },
  { gap: '線は、つながったまま' }, { at: 1, t: '人が、画面で「fan を on に」' }, { from: 1, to: 0, t: 'desired: {"fan": "on"}', sub: 'すぐ。1秒ほど' }, { from: 0, to: 1, t: 'state: {"fan": "on"}' }, { gap: '何も送らない間も、線を確かめる' }, { from: 0, to: 1, t: 'ping' }, { from: 1, to: 0, t: 'pong' }]);
talk('visit', 'ときどき来るデバイス。眠っている間に画面で変えたことは、残して待つ。10分ごとに起きて値を送ると、返事で届く。結果を報告するのは、その次に起きたとき', [['battery', D], ['hubship', S]], [
  { sleep: 0 }, { at: 1, t: '人が、画面で「fan を on に」\n残して、待つ' }, { gap: '10分ごとに起きる' }, { wake: 0 }, { from: 0, to: 1, t: '値（10個）、状態' }, { from: 1, to: 0, t: '受信済み、保存済み、時計、送信間隔、\ndesired: {"fan": "on"}' }, { at: 0, t: '換気扇を回す' }, { sleep: 0 }, { gap: 'また眠る' }, { wake: 0 }, { from: 0, to: 1, t: '値、state: {"fan": "on"}', sub: '次に起きたとき' }]);
talk('kept', '値41番を送ると、受信済みは41、保存済みは40と返る。1時間たってまとめて保存すると、100番まで保存済みと返り、デバイスは100番までを手放す', [['board', D], ['hubship', S]], [
  { from: 0, to: 1, t: '値 41番' }, { at: 1, t: '手元にためる' }, { from: 1, to: 0, t: '受信済み: 41　保存済み: 40' }, { from: 0, to: 1, t: '値 42番' }, { from: 1, to: 0, t: '受信済み: 42　保存済み: 40' }, { gap: '1時間たった。まとめて保存する' }, { from: 0, to: 1, t: '値 100番' }, { from: 1, to: 0, t: '受信済み: 100　保存済み: 100' }, { at: 0, t: '100番までを、手放す' }]);

/* ---- 動かし方の使い分け ---- */
fig('four', 424, 'デバイスへは、目標の状態とコマンド。デバイスからは、報告された状態とイベント', () => {
  icon('person', 40, 12, 60); mid(70, 98, '人、\nオートメーション', { w: 700, size: 14 }); icon('lamp', 500, 12, 60); mid(530, 98, D, { w: 700, size: 17 });
  [['目標の状態', '「照明は、点いていてほしい」', 1], ['報告された状態', '「いま、点いている」', 0], ['コマンド', '「ブザーを、1回鳴らして」', 1], ['イベント', '「ボタンが押された」', 0]].forEach(([t, s, to], i) => {
    const y = 14 + i * 101; box(130, y, 340, 92); mid(300, y + 28, t, { w: 700, size: 19 }); mid(300, y + 54, s, { size: 17 }); to ? arrow(150, y + 74, 450, y + 74, BLUE) : arrow(450, y + 74, 150, y + 74, RED); });
});
fig('choose', 536, 'デバイスへ伝えたいとき、何度届いても同じ結果でよければ、目標の状態。よくなければコマンド。デバイスから伝えたいとき、いまのことなら報告された状態、起きたことならイベント、続けて変わる数なら値', () => {
  const ans = (x, y, w, q, t, s, c) => { mid(x + w / 2, y - 12, q, { size: 17, w: 700 }); box(x, y, w, 96, '#fff'); box(x, y, w, 8, c, 4); mid(x + w / 2, y + 36, t, { w: 700, size: 18 }); mid(x + w / 2, y + 62, s, { size: 15, c: SUB }); };
  box(14, 14, 572, 84, SUN); mid(300, 46, 'デバイスへ伝えたい', { w: 700, size: 20 }); mid(300, 78, '何度届いても、同じ結果でよい？', { size: 18 });
  ans(14, 138, 280, 'はい', '目標の状態', '照明、換気扇、設定、\n映す絵、プログラム', BLUE); ans(306, 138, 280, 'いいえ', 'コマンド', 'ブザー、弁を5分開ける、\n動き直す、写真を撮る', RED);
  box(14, 274, 572, 84, SUN); mid(300, 306, 'デバイスから伝えたい', { w: 700, size: 20 }); mid(300, 338, 'どんなこと？', { size: 18 });
  ans(14, 404, 184, 'いまの様子', '報告された状態', '窓は開いている、\nバージョンは 1.2', BLUE); ans(208, 404, 184, '起きたこと', 'イベント', 'ボタンが押された、\n動き直した', RED); ans(402, 404, 184, '続けて変わる数', '値', '温度、電力', INK);
});
talk('desired', '画面で fan を on にすると、HubShip が残す。眠っていたデバイスがつなぎに来たときに渡し、デバイスが回して、状態を報告すると、画面に、同期済みと出る', [['pc', '画面'], ['hubship', S], ['fan', D]], [
  { sleep: 2 }, { from: 0, to: 1, t: 'fan を on に' }, { at: 1, t: '残す' }, { from: 1, to: 0, t: 'まだ、同期して\nいない' }, { gap: 'デバイスが起きて、つなぎに来る' }, { wake: 2 }, { from: 2, to: 1, t: '値、状態' }, { from: 1, to: 2, t: 'desired:\n{"fan": "on"}' }, { at: 2, t: '換気扇を回す' }, { from: 2, to: 1, t: 'state:\n{"fan": "on"}' }, { from: 1, to: 0, t: '同期済み' }]);
talk('command', '画面から、弁を5秒開けるコマンドを出すと、HubShip が番号と期限を付けて渡す。デバイスが1回だけして、結果を返す', [['pc', '画面'], ['hubship', S], ['valve', D]], [
  { from: 0, to: 1, t: 'open（5秒）' }, { at: 1, t: '番号3、期限60秒で残す' }, { from: 1, to: 2, t: 'commands:\n[{id:3, open}]' }, { at: 2, t: '弁を開ける' }, { from: 2, to: 1, t: 'done:\n[{id:3, "opened"}]' }, { from: 1, to: 0, t: '済んだ' }]);

/* ---- 実機、増やす、ゲートウェイ ---- */
talk('board', 'ESP32 がつなぐと、時計と送信間隔と desired が返る。温度を送ると、開いている画面のグラフに点が付く。画面で led を on にすると、ESP32 に届き、点けて、同期済みと画面に出る', [['board', 'ESP32'], ['hubship', S], ['pc', '画面']], [
  { from: 0, to: 1, t: 'つなぐ', sub: 'デバイス用の URL で' }, { from: 1, to: 0, t: '時計、送信間隔60秒、\ndesired' }, { from: 0, to: 1, t: 'temp: 41.2' }, { from: 1, to: 2, t: '開いている画面へ' }, { at: 2, t: 'グラフに点' }, { from: 1, to: 0, t: '受信済み' }, { gap: '人が、画面で押す' }, { from: 2, to: 1, t: 'led を on に' }, { from: 1, to: 0, t: 'desired:\n{"led": "on"}' }, { at: 0, t: 'LED を点ける' }, { from: 0, to: 1, t: 'state:\n{"led": "on"}' }, { from: 1, to: 2, t: '同期済み' }]);
talk('join', 'はじめて動いたデバイスが、プロビジョニング用 URL に名乗ると、HubShip は台数と期限を見て、そのデバイス用の URL を渡す。デバイスは URL を覚え、次からは自分の URL でつなぐ', [['board', '新しいデバイス'], ['hubship', S]], [
  { from: 0, to: 1, t: '「自分は、このボード」', sub: 'プロビジョニング用 URL に' }, { at: 1, t: '台数と期限を見る' }, { from: 1, to: 0, t: 'このデバイス用の URL' }, { at: 1, t: '一覧に足す。決めたタグを付ける' }, { at: 0, t: 'URL を、消えない所に覚える' }, { from: 0, to: 1, t: '自分の URL で、つなぐ' }]);
talk('relay', '子デバイス shed と gate のメッセージを、ゲートウェイが1通にまとめて HubShip に送る。返事は、名前ごとに分けて、それぞれに返す', [['antenna', '子デバイス'], ['board', 'ゲートウェイ'], ['hubship', S]], [
  { from: 0, to: 1, t: 'shed: temp 5.2' }, { from: 0, to: 1, t: 'gate: open', sub: 'BLE、LoRa、線' }, { at: 1, t: 'まとめて、1通に' }, { from: 1, to: 2, t: 'from: {shed: {…},\ngate: {…}}' }, { from: 2, to: 1, t: 'from: {shed: {…},\ngate: {…}}' }, { at: 1, t: '名前ごとに、返す' }, { from: 1, to: 0, t: 'shed: led on' }]);

/* ---- 作ってみる ---- */
fig('make-room', 452, '温度センサーの値を ESP32 が送り、HubShip がためる。グラフで見る。ここまでで完成。ほしければ、28度を5分こえたらスマホに通知し、ESP32 につないだ fan を on にする', () => {
  icon('temp', 14, 26, 76); mid(52, 128, 'センサー', { size: 16 }); arrow(94, 64, 126, 64); icon('board', 130, 26, 76); mid(168, 128, 'ESP32', { size: 17, w: 700 });
  arrow(212, 64, 296, 64, BLUE); mid(252, 48, 'temp, hum', { size: 16 }); icon('hubship', 302, 26, 76); mid(340, 128, S, { size: 17, w: 700 });
  arrow(384, 64, 416, 64, BLUE); box(422, 14, 164, 100); path('M436 100H572', LINE, 2); path('M436 84C456 98 470 92 484 60S516 24 532 40S556 74 572 78', '#e59b00', 5); mid(504, 134, 'あとから、見る', { size: 17, w: 700 });
  box(14, 154, 572, 54, SUN); mid(300, 188, 'ここまでで、完成', { w: 700, size: 21 });
  add(`<rect x="14" y="230" width="572" height="206" rx="14" fill="#fff" fill-opacity=".55" stroke="${INK}" stroke-width="2.5" stroke-dasharray="9 8"/>`); text(32, 262, 'ほしければ、足す', { w: 700, size: 19 });
  text(32, 296, '28度を5分こえたら', { size: 18 });
  arrow(48, 352, 96, 352, RED); icon('phone', 106, 314, 76); text(190, 358, '通知する', { size: 17 }); arrow(302, 352, 350, 352, RED); icon('fan', 360, 314, 76); text(444, 358, 'fan を on に', { size: 17 });
  text(32, 418, '治まったら、fan を off に', { size: 17 });
});
fig('make-button', 330, 'ボタンが押されると、入口の ESP32 がイベントを送り、HubShip が照明の led を反対にする。扉が10分開いたままなら、スマホに通知する', () => {
  const r = (y, a, an, l, b, bn, m) => { box(14, y, 572, 146); icon(a, 24, y + 14, 58); mid(53, y + 94, an, { size: 16 }); arrow(86, y + 44, 112, y + 44); icon('board', 116, y + 14, 58); mid(145, y + 94, '「入口」', { size: 16 }); arrow(180, y + 44, 296, y + 44, BLUE); mid(236, y + 30, l, { size: 15 }); icon('hubship', 302, y + 14, 58); mid(331, y + 94, S, { size: 16 }); arrow(366, y + 44, 500, y + 44, RED); icon(b, 510, y + 14, 58); mid(539, y + 94, bn, { size: 16 }); mid(300, y + 128, m, { size: 17, w: 700 }); };
  r(14, 'button', 'ボタン', 'press', 'lamp', '「照明」', '押されたら、led を反対に'); r(170, 'door', '扉', 'door: open', 'phone', '通知する', '10分、開いたままなら、通知する');
});
fig('make-screen', 270, '1号店と2号店が、客の数を HubShip に送る。店の画面には、多い順に並んで出る', () => {
  const st = (y, t, n) => { box(14, y, 128, 60); mid(78, y + 27, t, { w: 700, size: 18 }); mid(78, y + 49, `guests: ${n}`, { size: 15 }); };
  st(40, '1号店', 12); st(146, '2号店', 20); arrow(148, 72, 206, 110, BLUE); arrow(148, 174, 206, 140, BLUE); icon('hubship', 212, 84, 80); mid(252, 190, S, { w: 700, size: 17 }); arrow(300, 124, 340, 124, RED);
  box(346, 28, 240, 172, INK); box(356, 38, 220, 152, SKY, 6); text(370, 72, '2号店', { size: 18, w: 700 }); text(562, 72, 20, { size: 22, w: 700, a: 'end' }); box(370, 82, 192, 14, BLUE, 4); text(370, 132, '1号店', { size: 18, w: 700 }); text(562, 132, 12, { size: 22, w: 700, a: 'end' }); box(370, 142, 115, 14, BLUE, 4);
  box(448, 200, 36, 18, INK, 0); box(416, 216, 100, 10, INK, 4); mid(466, 254, '店の画面（何台でも）', { size: 17 });
}, '#fff3c4');

/* ---- 使い道ごとに ---- */
fig('node', 250, 'デバイスの中身は、測る部品、小さなコンピューター、つながり方、電源の4つ。HubShip につなぐ', () => {
  box(14, 14, 446, 222); text(34, 48, 'デバイス', { w: 700, size: 20 });
  [['temp', '測る部品', '温度、扉…'], ['board', 'コンピューター', 'ESP32 など'], ['antenna', 'つながり方', 'Wi-Fi…'], ['battery', '電源', 'USB、電池']].forEach(([ic, t, s], i) => { const x = 72 + i * 110; icon(ic, x - 34, 74, 68); mid(x, 174, t, { w: 700, size: 15 }); mid(x, 200, s, { size: 15, c: SUB }); });
  arrow(466, 110, 504, 110, BLUE, 5); icon('hubship', 512, 74, 72); mid(548, 174, S, { w: 700, size: 16 });
});
fig('node-types', 432, '置く所で、つなぎ方が決まる。コンセントと Wi-Fi があれば A。Wi-Fi だけなら B。どちらもなければ C。C には、Wi-Fi のある所にゲートウェイが1台要る', () => {
  const r = (y, k, t, s, l) => { box(14, y, 572, 128); box(28, y + 16, 40, 40, SUN, 20); mid(48, y + 44, k, { w: 700, size: 22 }); text(82, y + 34, t, { w: 700, size: 18 }); text(82, y + 58, s, { size: 16, c: SUB }); const at = [82, 82 + 158, 82 + 316, 82 + 440]; l.forEach(([ic, n], i) => { const x = l.length === 2 ? [82, 520][i] : [82, 280, 520][i]; icon(ic, x, y + 72, 46); if (i) arrow((l.length === 2 ? [82, 520] : [82, 280, 520])[i - 1] + 56, y + 95, x - 10, y + 95, BLUE, 4); if (n) mid((l.length === 2 ? 325 : i === 1 ? 210 : 420), y + 86, n, { size: 15 }); }); };
  r(14, 'A', 'コンセントも、Wi-Fi もある', 'つないだまま。すぐ動く', [['board'], ['hubship', 'Wi-Fi で、つないだまま']]);
  r(152, 'B', 'Wi-Fi だけ、届く', '電池で眠り、ときどき起きて送る', [['battery'], ['hubship', 'Wi-Fi で、ときどき']]);
  r(290, 'C', 'どちらも、ない', '遠くまで届く無線で、ゲートウェイへ', [['antenna'], ['board', '無線'], ['hubship', 'ゲートウェイから、Wi-Fi']]);
});

/* ---- オートメーション、値 ---- */
fig('workflow', 510, 'オートメーションは、トリガー、アクションの列、解除時、の順に進む。何をしたかは、実行履歴に残る', () => {
  [['clock', 'トリガー（when）', '値がしきい値をこえた、デバイスがオフライン、\nボタンが押された、朝7時になった', SUN], ['sound', 'アクションの列（steps）', '通知する、操作する、待つ、確かめる、\n分岐する、外のサービスを呼ぶ', '#fff'], ['fan', '解除時（after）', '通知する、元に戻す', '#fff'], ['book', '実行履歴', '何をしたか、なぜしなかったかが、\n1行ずつ残る', '#fff']].forEach(([ic, t, s, c], i) => { const y = 14 + i * 124; box(14, y, 572, 98, c); icon(ic, 32, y + 19, 60); text(114, y + 32, t, { w: 700, size: 20 }); text(114, y + 60, s, { size: 17 }); if (i < 3) arrow(62, y + 101, 62, y + 122); });
});
fig('for-calm', 400, '32度を15分こえ続けたときに始まる。31度を下回って5分そのままだったときに治まる', () => {
  const y = t => 250 - (t - 30) * 46; text(20, 34, '温度（見本）', { size: 16, c: SUB });
  box(170, 40, 120, 232, '#fff', 0); box(470, 40, 64, 232, '#fff', 0);
  for (const t of [30, 31, 32, 33, 34]) text(50, y(t) + 6, t, { size: 16, a: 'end', c: SUB });
  path(`M62 ${y(32)}H580`, RED, 3, ' stroke-dasharray="4 9"'); path(`M62 ${y(31)}H580`, BLUE, 3, ' stroke-dasharray="4 9"');
  path(`M62 ${y(30.1)}C110 ${y(30.2)} 140 ${y(31)} 170 ${y(32)}S230 ${y(33.3)} 270 ${y(33.8)}S380 ${y(34)} 400 ${y(33.3)}S450 ${y(31.6)} 470 ${y(31)}S510 ${y(30.4)} 580 ${y(30.2)}`, INK, 5);
  mid(230, 262, 'for', { w: 700 }); mid(502, 262, 'calm', { w: 700, size: 18 }); arrow(290, 322, 290, 280, RED); arrow(534, 322, 534, 280, BLUE);
  mid(230, 298, '15分', { size: 17 }); mid(496, 298, '5分', { size: 17 }); mid(290, 346, '始まる', { w: 700 }); mid(534, 346, '治まる', { w: 700 });
  path('M30 378H54', RED, 3, ' stroke-dasharray="4 9"'); text(62, 384, 'しきい値（above: 32）', { size: 16 }); path('M300 378H324', BLUE, 3, ' stroke-dasharray="4 9"'); text(332, 384, 'ヒステリシス（back: 1 → 31）', { size: 16 });
}, '#eef1f4');
fig('ago', 278, '届いた時刻だけで描くと、切れていた30分ぶんが1か所に重なり、縦の線になる。測った時刻で描くと、元どおりの曲線になる', () => {
  const g = (x, t, s) => { box(x, 14, 280, 250); mid(x + 140, 44, t, { w: 700, size: 17 }); path(`M${x + 24} 200H${x + 256}`, LINE, 3); text(x + 24, 226, '9:00', { size: 15, c: SUB }); text(x + 256, 226, '9:30', { size: 15, c: SUB, a: 'end' }); mid(x + 140, 250, s, { size: 16 }); };
  g(14, '届いた時刻で描くと', '30分ぶんが、1か所に'); path('M250 184V72', RED, 6); path('M38 176H60', BLUE, 6);
  g(306, '測った時刻で描くと', '切れていた間も、埋まる'); path('M330 176H352C390 176 410 76 440 76S490 130 542 118', BLUE, 6);
});
fig('batch', 266, '1分ごとに1個ずつ送ると、10分で10回送る。1分ごとに測って10個まとめて送ると、送るのは1回', () => {
  const r = (y, t, n, f) => { box(14, y, 572, 96); text(32, y + 32, t, { size: 18, w: 700 }); text(568, y + 32, n, { size: 18, a: 'end' }); for (let i = 0; i < 10; i++) f(i) ? box(34 + i * 54, y + 50, 34, 30, RED, 6) : add(`<circle cx="${51 + i * 54}" cy="${y + 65}" r="8" fill="none" stroke="${INK}" stroke-width="3"/>`); };
  r(14, '1分ごとに、1個ずつ送る', '10回送る', () => 1); r(118, '1分ごとに測り、まとめて送る', '1回送る', i => i === 9);
  add(`<circle cx="190" cy="240" r="8" fill="none" stroke="${INK}" stroke-width="3"/>`); text(208, 246, '測るだけ', { size: 17 }); box(320, 226, 32, 28, RED, 6); text(362, 246, '送る', { size: 17 });
});

/* ---- 電池、お金 ---- */
const bars = (rows, y0, max, x0 = 170) => rows.forEach(([t, v, l], i) => { const y = y0 + i * 58, w = Math.max(6, v / max * 300); text(x0 - 14, y + 26, t, { a: 'end', size: 18 }); add(`<path fill="${BLUE}" d="M${x0} ${y + 6}h${w - 4}q4 0 4 4v18q0 4-4 4h-${w - 4}z"/>`); text(x0 + w + 12, y + 26, l, { w: 700, size: 19 }); });
fig('battery-days', 266, '2,000 mAh の電池でもつ日数の計算。1分ごとに送ると約6日、10分ごとで約52日、1時間ごとで約200日', () => {
  text(28, 44, '電池でもつ日数（計算）', { w: 700, size: 20 }); bars([['1分ごと', 6, '約6日'], ['10分ごと', 52, '約52日'], ['1時間ごと', 200, '約200日']], 62, 200); text(28, 248, '2,000 mAh。測るのは、どれも1分ごと。縦に並ぶのは、送る間隔', { size: 16, c: SUB });
}, '#eef1f4');
fig('free-count', 292, '値を2つ送るデバイスが、無料の枠に収まる目安。つないだままは600台ほど、10分ごとにまとめて送ると200台ほど、1分ごとに送ると20台ほど', () => {
  text(28, 44, '無料の枠に収まる台数の目安', { w: 700, size: 20 }); bars([['つないだまま', 600, '600台ほど'], ['10分ごと', 200, '200台ほど'], ['1分ごと', 20, '20台ほど']], 62, 600); text(28, 248, '値を2つ送るとき。どれも「書いた行」が先に当たる。\n目安の半分で使うと、あわてない', { size: 16, c: SUB });
}, '#eef1f4');
fig('limits', 296, '枠を使い切ると、値の受け取りもオートメーションも止まる。デバイスは値を持っておき、朝9時に枠が戻ると、送り直す', () => {
  box(28, 92, 330, 44, BLUE, 8); box(358, 92, 128, 44, '#6d7a8a', 8); box(486, 92, 86, 44, BLUE, 8); mid(193, 121, '動いている', { c: '#fff', w: 700, size: 18 }); mid(422, 121, '止まる', { c: '#fff', w: 700, size: 18 }); mid(529, 121, '動く', { c: '#fff', w: 700, size: 18 });
  mid(358, 44, '枠を使い切る', { size: 17 }); arrow(358, 54, 358, 88, RED); mid(502, 44, '朝9時に戻る', { size: 17 }); arrow(486, 54, 486, 88, INK);
  box(28, 162, 544, 112); icon('board', 44, 186, 62); text(126, 196, '止まっている間、値はデバイスが持っておく', { size: 18, w: 700 }); text(126, 226, '戻ったら、送り直す。入りきらない分は、\nなくなる。お金は、取られない', { size: 17 });
});

/* ---- デバイスのプログラムを配る、壊れにくくする ---- */
fig('slots', 486, '区画 A で動きながら、区画 B に新しいプログラムを受け取る。B で動き直し、HubShip につながったら本採用。つながらなければ A に自分で戻る', () => {
  box(14, 14, 270, 98); mid(149, 50, '区画 A', { w: 700, size: 20 }); mid(149, 82, '1.0 で、動いている', { size: 18 }); box(316, 14, 270, 98); mid(451, 50, '区画 B', { w: 700, size: 20 }); mid(451, 82, '1.1 を、受け取る', { size: 18 });
  text(28, 146, '途中で切れたら、続きから。そろって、壊れていなければ', { size: 17 }); arrow(451, 160, 451, 186);
  box(14, 190, 572, 76, SUN); mid(300, 222, 'B の 1.1 で、動き直す（仮の採用）', { w: 700, size: 19 }); mid(300, 250, 'HubShip に、つながるか？', { size: 18 });
  arrow(149, 270, 149, 322, BLUE); text(164, 304, 'つながった', { size: 18, w: 700 }); arrow(451, 270, 451, 322, RED); text(436, 290, '止まった、\n5分つながらない', { size: 15, w: 700, a: 'end' });
  box(14, 326, 270, 144); mid(149, 362, '本採用', { w: 700, size: 20 }); mid(149, 394, '次からも、B で動く', { size: 17 }); box(316, 326, 270, 144); mid(451, 362, 'A の 1.0 に、自分で戻る', { w: 700, size: 18 }); mid(451, 394, 'program-failed を残す。\n同じものは、もう試さない', { size: 16 });
});
fig('backoff', 246, 'やり直す間は、1秒、2秒、4秒、8秒と延ばす。すぐやり直しを繰り返すと、枠を使い切る', () => {
  const r = (y, t, xs, c) => { text(28, y, t, { w: 700, size: 18 }); path(`M28 ${y + 38}H572`, LINE, 4); xs.forEach(x => add(`<circle cx="${x}" cy="${y + 38}" r="8" fill="${c}"/>`)); };
  r(42, '間を延ばす', [36, 66, 126, 246, 486], BLUE); [['1秒', 51], ['2秒', 96], ['4秒', 186], ['8秒', 366]].forEach(([t, x]) => mid(x, 110, t, { size: 16 }));
  r(158, 'すぐ、やり直しつづける', Array.from({ length: 27 }, (_, i) => 36 + i * 20.3), RED); text(28, 230, '断られているときにすると、枠を自分で使い切る', { size: 17 });
});

/* ---- 自分のプログラムから ---- */
fig('app', 288, 'プログラムは HubShip に「fan を on に」と設定する。HubShip が残して、デバイスが来たときに届ける。同期済みかは、報告された状態と比べてわかる', () => {
  [['pc', 70, '自分の\nプログラム'], ['hubship', 300, S], ['fan', 530, D]].forEach(([ic, x, t]) => { icon(ic, x - 38, 24, 76); mid(x, 128, t, { w: 700, size: 17 }); });
  arrow(116, 50, 254, 50, BLUE); mid(185, 36, 'fan を on に', { size: 16 }); arrow(254, 82, 116, 82, RED); mid(185, 108, '同期済み', { size: 16 }); arrow(346, 50, 484, 50, BLUE); mid(415, 36, '来たら、渡す', { size: 16 }); arrow(484, 82, 346, 82, RED); mid(415, 108, '報告された状態', { size: 16 });
  box(20, 184, 560, 84); mid(300, 217, 'デバイスがいま起きているかは、気にしなくてよい', { w: 700, size: 18 }); mid(300, 248, 'HubShip が残して、次に来たときに届ける', { size: 17 });
});
fig('library', 372, '自分のプログラムは、測る、動かす、状態を報告する、コマンドを実行する。ライブラリは、ためる、番号を付ける、つなぐ、送る、つなぎ直す、変わった分だけ送る、1回だけ呼ぶ', () => {
  mid(140, 40, '自分のプログラム', { w: 700, size: 19 }); mid(450, 40, 'ライブラリ', { w: 700, size: 19 });
  [['測る（センサーを読む）', 'ためる、番号を付ける、\n何秒前かを数える', 1], ['動かす（リレー、LED）', 'つなぐ、送る、受け取る、\nつなぎ直す', 0], ['状態を、報告する', '変わった分だけ、送る', 1], ['コマンドを、実行する', '1回だけ呼ぶ。結果を、\n届くまで持つ', 0]].forEach(([a, b, to], i) => { const y = 58 + i * 76; box(14, y, 244, 66); text(28, y + 40, a, { size: 17 }); box(316, y, 270, 66, SUN); text(332, y + (b.includes('\n') ? 28 : 40), b, { size: 17 }); to ? arrow(264, y + 33, 310, y + 33, BLUE) : arrow(310, y + 33, 264, y + 33, RED); });
});

const idle = Object.keys(EN).filter(w => !usedWords.has(w)); if (idle.length) throw new Error('lang/figures.mjs の、使われていない言葉: ' + idle.join(' | '));
for (const f of readdirSync(out)) if (/^fig-.*\.svg$/.test(f) && !names.has(f)) rmSync(join(out, f));
console.log(`図 ${names.size} 枚 → ${out}`);
