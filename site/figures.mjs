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
  arrow(40, 128, 40, 238, BLUE); text(52, 190, '値を送る', { size: 17 }); arrow(140, 238, 140, 128, RED); text(152, 190, '操作を受け取る', { size: 17 });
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
fig('note-bell', 330, '貼り紙は、眠っていたデバイスが起きたときに読める。呼び鈴は、期限までに起きなければ、鳴ったことにならない', () => {
  const row = (y, t, s, c, r) => { box(14, y, 572, 146); text(30, y + 32, t, { w: 700, size: 20 }); text(30, y + 58, s, { size: 16, c: SUB }); box(40, y + 96, 330, 24, '#6d7a8a', 12); mid(150, y + 114, '眠っている', { size: 15, c: '#fff' }); box(374, y + 96, 190, 24, SUN, 12); mid(420, y + 114, '起きた', { size: 15 }); mid(478, y + 82, r, { size: 17, w: 700, c }); };
  row(14, '貼り紙: 設定', '例: 換気扇は、回っていてほしい', '#1f7a3a', '読んで、回す'); add('<path fill="#ffd23f" stroke="#20242c" stroke-width="3" d="M262 84h34v34h-34z"/>'); path('M268 95h22M268 105h14', INK, 3); path('M300 98H384', '#1f7a3a', 4, ' stroke-dasharray="1 9"');
  row(170, '呼び鈴: コマンド', '例: ブザーを、1回鳴らして', RED, 'タイムアウト。鳴らない'); icon('sound', 256, 234, 46); path('M308 254H340', RED, 4, ' stroke-dasharray="1 9"'); path('M346 246l14 14M360 246l-14 14', RED, 5);
});
/* ---- 裏側 ---- */
fig('room-inside', 330, '部屋には、自分のノート、目覚まし時計、つないだままの電話線がある。用がなければ、線をつないだまま眠る', () => {
  box(120, 14, 466, 302, '#fff'); path('M136 14H570a16 16 0 0 1 16 16V300a16 16 0 0 1-16 16H136a16 16 0 0 1-16-16V30a16 16 0 0 1 16-16z', INK, 4); text(142, 48, '部屋（HubShip 1つに、1つ）', { w: 700, size: 19 });
  [['book', 'ノート', 'レコード、設定、\nオートメーション'], ['clock', '目覚まし', '「15分後に、\n起こして」']].forEach(([ic, t, s], i) => { const x = 146 + i * 216; box(x, 66, 204, 130, '#fff3c4'); icon(ic, x + 12, 80, 60); text(x + 82, 104, t, { w: 700, size: 18 }); text(x + 82, 132, s, { size: 14, c: SUB }); });
  box(146, 210, 420, 88, '#6d7a8a'); mid(356, 246, 'することがなければ、眠る', { w: 700, size: 18, c: '#fff' }); mid(356, 276, '線はつないだまま。眠る間は、数えない', { size: 16, c: '#fff' });
  ['temp', 'fan', 'pc'].forEach((ic, i) => { icon(ic, 14, 60 + i * 84, 54); path(`M72 ${88 + i * 84}H120`, BLUE, 6); add(`<circle cx="120" cy="${88 + i * 84}" r="8" fill="${BLUE}"/>`); });
});

/* ---- 裏側は、どう動いているのか ---- */
fig('on-demand', 330, '借りたサーバーは、用がなくてもずっと動いている。Cloudflare に置いたプログラムは、用があるときだけ動く', () => {
  box(16, 14, 568, 144); text(36, 48, 'サーバーを借りる', { w: 700, size: 20 }); box(36, 70, 528, 34, RED, 8); mid(300, 94, 'ずっと動いている', { c: '#fff', size: 18, w: 700 }); text(36, 138, '使わない時間のぶんも、払う', { size: 18 });
  box(16, 172, 568, 144); text(36, 206, 'Cloudflare に置く', { w: 700, size: 20 }); box(36, 228, 528, 34, '#eef1f4', 8); for (let i = 0; i < 9; i++) box(52 + i * 61, 228, 9, 34, BLUE, 3); text(36, 296, 'デバイスが送信した一瞬だけ動く。あとは止まっている', { size: 18 });
});
fig('parts', 470, 'デバイス、ブラウザー、外のサービスは、受付に来る。受付が URL を見て、部屋へ通す。画面のファイルは、棚から渡す', () => {
  [['temp', 'デバイス@many'], ['pc', 'ブラウザー'], ['phone', 'スマホ、外']].forEach(([ic, t], i) => { const x = 100 + i * 200; icon(ic, x - 28, 14, 56); mid(x, 94, t, { size: 18 }); arrow(x, 104, 300 + (i - 1) * 90, 148); });
  box(110, 152, 380, 82, SUN); mid(300, 186, '受付（Worker）', { w: 700, size: 21 }); mid(300, 215, 'URL が正しいものだけを、通す', { size: 17 });
  arrow(110, 234, 90, 290); arrow(386, 234, 386, 290);
  box(14, 294, 160, 158); icon('files', 66, 306, 56); mid(94, 388, '棚のファイル', { w: 700, size: 18 }); mid(94, 414, '画面そのもの\n（静的アセット）', { size: 15 });
  box(186, 294, 400, 158); icon('temp', 257, 304, 48); icon('clock', 327, 304, 48); icon('book', 397, 304, 48); icon('key', 467, 304, 48); mid(386, 378, '部屋（Durable Object）', { w: 700, size: 18 }); mid(386, 406, 'デバイス、値、オートメーション、\n入ってよい人、秘密を、全部持つ', { size: 15 });
});
fig('alarm', 350, '32度をこえると、部屋は目覚ましを15分後に合わせて眠る。15分後もこえていれば、換気扇を回し、通知する', () => {
  path('M60 262H570', LINE, 3); path('M60 122H570', RED, 3, ' stroke-dasharray="4 9"'); text(60, 110, 'しきい値 32度', { size: 17 });
  box(212, 122, 186, 140, '#fff', 0); path('M60 122H570', RED, 3, ' stroke-dasharray="4 9"'); path('M60 214C130 208 170 150 212 122S310 74 398 78S480 100 570 162', BLUE, 6);
  for (const [x, y] of [[212, 122], [398, 78]]) add(`<circle cx="${x}" cy="${y}" r="9" fill="${SUN}" stroke="${INK}" stroke-width="3"/>`);
  icon('clock', 279, 158, 52); mid(305, 244, '15分、眠って待つ', { size: 18, w: 700 }); icon('fan', 416, 176, 52); icon('phone', 474, 176, 52);
  mid(180, 294, 'こえた\n目覚ましを合わせる', { size: 17 }); mid(440, 294, 'まだこえている\n回す、通知する', { size: 17 });
  text(20, 34, '温度（見本）', { size: 16, c: SUB });
});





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


/* ---- 電池、お金 ---- */
const bars = (rows, y0, max, x0 = 170) => rows.forEach(([t, v, l], i) => { const y = y0 + i * 58, w = Math.max(6, v / max * 300); text(x0 - 14, y + 26, t, { a: 'end', size: 18 }); add(`<path fill="${BLUE}" d="M${x0} ${y + 6}h${w - 4}q4 0 4 4v18q0 4-4 4h-${w - 4}z"/>`); text(x0 + w + 12, y + 26, l, { w: 700, size: 19 }); });




/* ---- 順に読む ---- */
fig('record', 330, 'URL の後ろの climate がチャネル。送った1回がレコードで、1行になる。temp と humidity がフィールド', () => {
  box(14, 14, 572, 62); text(32, 52, 'https://…/', { size: 19, c: SUB }); box(134, 28, 92, 34, SUN, 8); text(144, 52, 'climate', { size: 20, w: 700 }); arrow(290, 45, 236, 45, RED); text(300, 52, 'チャネル（種類）', { size: 18, w: 700 });
  box(14, 92, 572, 224); path('M30 196H440', LINE, 3); path('M30 244H440', LINE, 2); path('M30 292H440', LINE, 2);
  box(150, 148, 126, 38, '#d8f1fa', 8); box(290, 148, 136, 38, '#d8f1fa', 8); text(40, 174, '時刻', { size: 18, w: 700 }); mid(213, 174, 'temp', { size: 18, w: 700 }); mid(358, 174, 'humidity', { size: 18, w: 700 });
  mid(288, 126, 'フィールド（項目）', { size: 18, w: 700 });
  [['9:00', '23.5', '41'], ['9:01', '23.6', '41']].forEach((r, i) => { const y = 226 + i * 48; text(40, y, r[0], { size: 18 }); mid(213, y, r[1], { size: 18 }); mid(358, y, r[2], { size: 18 }); });
  path('M446 204V240', RED, 5); text(456, 218, 'レコード', { size: 18, w: 700 }); text(456, 242, '（1回の送信）', { size: 15 });
});
fig('split', 336, 'あなたのプログラムはセンサーと明かりを受け持ち、ライブラリは送る、ためる、やり直すを受け持ち、HubShip はためる、見せる、自動で動かすを受け持つ', () => {
  [['temp', 'あなた', ['測る', '点ける、鳴らす', 'Wi-Fi につなぐ'], SUN], ['files', 'ライブラリ', ['送る、受け取る', '切れたら、ためる', 'やり直す'], '#fff'], ['hubship', S, ['ためる', '見せる', '自動で動かす'], '#fff']].forEach(([ic, t, r, c], i) => {
    const x = 14 + i * 196; box(x, 14, 180, 236, c); icon(ic, x + 58, 26, 64); mid(x + 90, 120, t, { w: 700, size: 20 }); r.forEach((l, k) => mid(x + 90, 156 + k * 34, l, { size: 17 }));
  });
  for (const x of [176, 372]) { arrow(x, 48, x + 52, 48, BLUE); arrow(x + 52, 74, x, 74, RED); }
  box(14, 264, 572, 58, '#20242c'); mid(300, 300, 'ボードを替えたら、書き換えるのは「あなた」の所だけ', { size: 18, w: 700, c: '#fff' });
});
talk('connect', 'ライブラリは、接続用の URL に識別情報を送って専用の URL を受け取り、そのあとは専用の URL に送る。断られたら接続し直して、断られた分をもう一度送る', [['board', 'ライブラリ'], ['hubship', S]], [
  { from: 0, to: 1, t: '識別情報を、接続用の URL に' }, { from: 1, to: 0, t: '専用の URL と、いまの設定' }, { from: 0, to: 1, t: '値を、専用の URL に' }, { from: 1, to: 0, t: '受け取った。操作があれば、一緒に' },
  { gap: '1週間たって、専用の URL が切れる' }, { from: 0, to: 1, t: '値を、専用の URL に' }, { from: 1, to: 0, t: 'ない（404）' }, { from: 0, to: 1, t: '接続し直して、同じ値をもう一度' }, { from: 1, to: 0, t: '受け取った' }]);
fig('tca', 236, 'トリガーは、climate にレコードが届いた。判定は、temp が 30 より大きい。アクションは、light を on にして、通知する', () => {
  [['temp', 'トリガー', 'climate に\n届いた', '#fff'], ['level', '判定', 'temp > 30\nなら', '#fff'], ['lamp', 'アクション', 'light を on に\n通知する', SUN]].forEach(([ic, t, s, c], i) => { const x = 14 + i * 202; box(x, 14, 168, 208, c); icon(ic, x + 52, 24, 64); mid(x + 84, 120, t, { w: 700, size: 20 }); mid(x + 84, 156, s, { size: 18 }); if (i < 2) arrow(x + 170, 118, x + 200, 118); });
});
fig('band', 330, '30度をこえたら点け、28度を下回ったら消す。間の2度では、何も変わらない', () => {
  const y = t => 250 - (t - 26) * 38; box(64, y(30), 516, y(28) - y(30), '#fff', 0); mid(478, y(29) + 6, 'ここでは、変えない', { size: 17, c: SUB });
  for (const t of [28, 30]) text(54, y(t) + 6, t, { size: 18, a: 'end', w: 700 }); path(`M64 ${y(30)}H580`, RED, 3, ' stroke-dasharray="4 9"'); path(`M64 ${y(28)}H580`, BLUE, 3, ' stroke-dasharray="4 9"');
  path(`M66 ${y(26.6)}C110 ${y(27)} 140 ${y(29.4)} 176 ${y(30)}S210 ${y(30.7)} 236 ${y(30.3)}S262 ${y(29.5)} 284 ${y(29.7)}S318 ${y(30.5)} 344 ${y(30.2)}S384 ${y(28.4)} 408 ${y(28)}S470 ${y(26.8)} 578 ${y(26.6)}`, INK, 5);
  arrow(176, 296, 176, y(30) + 12, RED); arrow(408, 296, 408, y(28) + 12, BLUE); mid(176, 318, '点ける', { w: 700 }); mid(408, 318, '消す', { w: 700 }); text(20, 34, '温度（見本）', { size: 16, c: SUB });
}, '#eef1f4');
talk('test', 'テストが設定を on に変えると、ボードが光って、いまの値を返す。テストは、いまの値が on になるまで待ち、時間内に来なければ不合格にする', [['pc', 'テスト'], ['hubship', S], ['board', 'ボード']], [
  { from: 0, to: 1, t: 'light を on に' }, { from: 1, to: 2, t: '設定を渡す' }, { at: 2, t: '光らせる' }, { from: 2, to: 1, t: 'いまの値は on' }, { from: 1, to: 0, t: 'on になった' }, { at: 0, t: '同じなら、合格' }]);

const idle = Object.keys(EN).filter(w => !usedWords.has(w)); if (idle.length) throw new Error('lang/figures.mjs の、使われていない言葉: ' + idle.join(' | '));
for (const f of readdirSync(out)) if (/^fig-.*\.svg$/.test(f) && !names.has(f)) rmSync(join(out, f));
console.log(`図 ${names.size} 枚 → ${out}`);
