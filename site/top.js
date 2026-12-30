/* はじめのページの、動く絵。通信はしない */
{
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';
const on = (el, yes) => el.classList.toggle('on', yes);

/* ---- 1日 ---- */
// 分、起きる所(x,y)、下の文、知らせ
const EVENTS = [
  [280, 330, 600, '明け方、霜がおりそうな寒さ。知らせが来る。', ['霜がおりそうです', '1号ハウスの外、2.1度']],
  [420, 850, 680, '朝7時。家の照明が、ひとりでに点く。'],
  [540, 1280, 700, '店が開く時刻。画面が、昼の表示に替わる。'],
  [680, 210, 610, 'ハウスが32度をこえた。換気扇が回りはじめる。', ['1号ハウスが暑い', '32.4度。換気扇を回しました']],
  [785, 210, 610, '涼しくなった。換気扇が止まる。', ['治まりました', '1号ハウス、27.8度']],
  [930, 580, 670, '温度計の電源が抜けた。黙ったことにも、気づける。', ['温度計が答えません', '1号ハウス。電源を見てください']],
  [1090, 850, 680, '日が暮れた。帰る前に、家の照明が点く。'],
  [1290, 1440, 740, '閉店のあと、扉が開いたまま10分。', ['店の扉が開いたまま', '10分たちました']],
  [1380, 850, 680, '枕元のボタンを1回。家じゅうの照明が消える。'],
];
const TEMP = [[0, 6], [280, 2.1], [420, 7], [560, 19], [680, 32.4], [720, 32], [785, 27.8], [920, 26], [1080, 18], [1260, 11], [1440, 6]];
const temp = m => { const i = TEMP.findIndex(p => p[0] > m), a = TEMP[i - 1], b = TEMP[i]; return a[1] + (b[1] - a[1]) * (m - a[0]) / (b[0] - a[0]); };
const hm = m => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const hero = $('hero'), scene = $('scene');
let seen = -2;

$('stars').innerHTML = Array.from({ length: 80 }, (_, i) => [(i * 353) % 1600, (i * 137) % 320, 1.6 + i % 3]).filter(([x, y]) => x > 960 || y < 36).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');   // 字のうしろには置かない
$('crops').innerHTML = Array.from({ length: 17 }, (_, i) => `<path d="M${14 + i * 34} 834q-16-4-14-22 14 2 14 16 0-16 14-18 2 20-14 24z"/><path d="M${28 + i * 34} 873q-18-4-16-25 16 2 16 18 0-18 16-20 2 22-16 27z"/>`).join('');
$('ticks').innerHTML = EVENTS.map(e => `<i style="left:${e[0] / 14.39}%"></i>`).join('');

function camera(x) {   // 幅がせまいときは、起きている所を映す
  const w = $('stage').clientWidth, sw = scene.clientWidth;
  scene.style.transform = sw > w + 2 ? `translateX(${-Math.max(0, Math.min(sw - w, x / 1600 * sw - w / 2))}px)` : '';
}
function show(m) {
  const sky = m < 270 || m >= 1125 ? 'night' : m < 390 ? 'dawn' : m < 1000 ? 'day' : 'dusk';
  if (hero.dataset.sky !== sky) hero.dataset.sky = sky;
  const d = (m - 270) / 855, n = ((m + 1440 - 1125) % 1440) / 585;
  $('sun').setAttribute('transform', `translate(${100 + d * 1400} ${620 - Math.sin(Math.max(0, Math.min(1, d)) * Math.PI) * 480})`);
  $('sun').style.opacity = d > 0 && d < 1 ? 1 : 0;
  $('moon').setAttribute('transform', `translate(${1000 + n * 110} ${330 - Math.sin(n * Math.PI) * 170})`);
  $('fan').classList.toggle('run', m >= 680 && m < 785);
  const dead = m >= 930 && m < 960;
  $('temp').textContent = dead ? '- -' : temp(m).toFixed(1) + '°';
  $('temp').setAttribute('fill', dead || (m >= 680 && m < 785) ? '#ff8b70' : temp(m) < 3 ? '#9ed8ee' : '#fff');
  on($('lamps'), (m >= 420 && m < 510) || (m >= 1090 && m < 1380));
  on($('shoplight'), m >= 540 && m < 1260);
  const open = m >= 1275 && m < 1315;
  on($('doorlight'), open); $('shopdoor').style.opacity = open ? 0 : 1;
  $('clock').textContent = $('pclock').textContent = hm(m);
  $('hour').setAttribute('aria-valuetext', hm(m));
  let i = -1; EVENTS.forEach((e, k) => { if (e[0] <= m) i = k; });
  if (i === seen) return;
  const forward = i === seen + 1; seen = i;
  const e = EVENTS[i < 0 ? EVENTS.length - 1 : i];
  $('now').textContent = i < 0 ? 'みんな寝ている。温度は、ためつづけている。' : e[3];
  camera(e[1]);
  const told = EVENTS.slice(0, i + 1).filter(x => x[4]).reverse().slice(0, 3);
  $('told').innerHTML = told.map((x, k) => `<li class="${k === 0 && x === e && forward ? 'new' : ''}"><b>${x[4][0]}</b><span>${x[4][1]}</span><time>${hm(x[0])}</time></li>`).join('');
  if (forward && i >= 0) { const r = $('ring'); r.setAttribute('cx', e[1]); r.setAttribute('cy', e[2]); r.classList.remove('hit'); void r.getBoundingClientRect(); r.classList.add('hit'); }
}
let min = 684, playing = false, last = 0, visible = true;
const SPEED = 1440 / 75;   // 75秒で1日
function frame(t) {
  if (!playing) return;
  if (visible && last) { min = (min + Math.min(.1, (t - last) / 1000) * SPEED) % 1440; $('hour').value = min; show(min); }
  last = t; requestAnimationFrame(frame);
}
function play(yes) {
  if (yes === playing) return;
  playing = yes; last = 0; $('playicon').setAttribute('d', yes ? 'M6 4h5v16H6zM14 4h5v16h-5z' : 'M7 4l13 8-13 8z');
  if (yes) requestAnimationFrame(frame);
}
$('play').onclick = () => play(!playing);
$('hour').oninput = e => { play(false); min = +e.target.value; show(min); };
const watch = new IntersectionObserver(es => { visible = es[0].isIntersecting; }); watch.observe(hero);
const sized = new ResizeObserver(() => camera(EVENTS[Math.max(0, seen)][1])); sized.observe($('stage'));
show(min); if (!still) setTimeout(() => play(true), 1800);

/* ---- 暑くなったら、回る ---- */
let fanA = false;
function heat() {
  const t = +$('deg').value, l = +$('lim').value;
  fanA = t > l || (fanA && t > l - 2);
  $('degv').textContent = t.toFixed(1) + '度'; $('limv').textContent = l + '度'; $('tA').textContent = t.toFixed(1) + '°';
  $('fanA').classList.toggle('run', fanA); $('wind').style.opacity = fanA ? 1 : 0;
  $('wall').style.fill = t > 30 ? '#f58a57' : t > 24 ? '#f7b267' : t > 19 ? '#f6d998' : '#a9d9e6';
  $('popA').hidden = !fanA; $('popA').querySelector('span').textContent = `${t.toFixed(1)}度。換気扇を回しました`;
  $('stA').textContent = fanA ? `換気扇が、回っています。${l - 2}度まで下がると止まります。` : '換気扇は、止まっています。';
}
$('deg').oninput = $('lim').oninput = heat; heat();

/* ---- 離れたランプ ---- */
$('push').onclick = () => { const lit = $('far').classList.toggle('lit'); $('stB').textContent = lit ? 'ランプが、点きました。' : 'ランプは、消えています。'; };

/* ---- 開けっぱなし ---- */
let left = 0, timer = 0;
$('door').onclick = () => {
  const open = $('toyD').classList.toggle('open');
  clearInterval(timer); $('popD').hidden = true; $('door').textContent = open ? '扉を閉める' : '扉を開ける';
  if (!open) { $('stD').textContent = '閉まっています。'; return; }
  left = 0; $('stD').textContent = '開いています。';
  timer = setInterval(() => { left += 1; $('stD').textContent = `開いて、${left}分。`; if (left >= 10) { clearInterval(timer); $('popD').hidden = false; $('stD').textContent = '10分たちました。知らせが来ました。'; } }, 500);
};

/* ---- 並び替わる画面 ---- */
const shops = [['駅前', 42], ['港', 38], ['山手', 35], ['本町', 29]];
$('rank').innerHTML = shops.map(s => `<li><span>${s[0]}</span><div class="bar"></div></li>`).join('');
$('adds').innerHTML = shops.map((s, i) => `<button class="btn two" type="button" data-i="${i}">${s[0]}に3人</button>`).join('');
function rank() {
  const max = Math.max(...shops.map(s => s[1])), order = shops.map((s, i) => i).sort((a, b) => shops[b][1] - shops[a][1]);
  order.forEach((i, k) => { const li = $('rank').children[i], bar = li.querySelector('.bar'); li.style.transform = `translateY(${k * 67}px)`; li.className = k ? '' : 'first'; bar.style.width = shops[i][1] / max * 100 + '%'; bar.textContent = shops[i][1]; });
}
$('adds').onclick = e => { const b = e.target.closest('button'); if (b) { shops[b.dataset.i][1] += 3; rank(); } };
rank();

/* ---- 組み合わせ ---- */
const WHEN = [['temp', '暑くなったら', '温湿度センサー'], ['soil', '土が乾いたら', '土の水分センサー'], ['door', '扉が開いたら', '磁石のスイッチ'], ['button', 'ボタンが押されたら', '押しボタン'], ['water', '水もれしたら', '水もれセンサー'], ['co2', '空気がこもったら', 'CO2 センサー'], ['level', '川の水が増えたら', '水位のセンサー'], ['clock', '朝7時になったら', '要らない（時刻で始まる）'], ['silent', '機器が黙ったら', '要らない（来ないことで気づく）']];
const DO = [['phone', 'スマホに知らせる', 'いつものスマホ'], ['fan', '換気扇を回す', '換気扇を入り切りする部品'], ['lamp', '照明を点ける', '照明を入り切りする部品'], ['valve', '水を出す', '水の弁かポンプ'], ['aircon', 'エアコンを入れる', 'リモコンのまねをする赤外線の LED'], ['sound', '音で呼ぶ', 'ブザー'], ['screen', '画面を替える', 'ブラウザーが動く画面'], ['valve2', '水を止める', '電動の弁'], ['book', '記録に残す', '要らない']];
let w = 1, d = 3;
const chips = (box, list, pick) => { box.innerHTML = list.map((x, i) => `<button type="button" data-i="${i}"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${x[0].replace('2', x[0] === 'co2' ? '2' : '')}"/></svg>${x[1]}</button>`).join(''); box.onclick = e => { const b = e.target.closest('button'); if (b) { pick(+b.dataset.i); mix(); } }; };
chips($('whens'), WHEN, i => { w = i; }); chips($('dos'), DO, i => { d = i; });
const use = (svg, k) => svg.firstElementChild.setAttribute('href', '#i-' + (k === 'valve2' ? 'valve' : k));
function mix() {
  [...$('whens').children].forEach((b, i) => b.setAttribute('aria-pressed', i === w)); [...$('dos').children].forEach((b, i) => b.setAttribute('aria-pressed', i === d));
  use($('wi'), WHEN[w][0]); use($('di'), DO[d][0]);
  $('sentence').textContent = `${WHEN[w][1]}、${DO[d][1]}。`; $('wp').textContent = WHEN[w][2]; $('dp').textContent = DO[d][2];
}
// おまかせは、意味の通る組だけから選ぶ
const GOOD = [[0, 1], [0, 0], [0, 4], [1, 3], [1, 0], [2, 0], [2, 2], [2, 5], [3, 2], [3, 6], [3, 5], [4, 7], [4, 0], [5, 1], [5, 0], [6, 0], [6, 5], [6, 8], [7, 2], [7, 6], [7, 4], [8, 0], [8, 5]];
$('dice').onclick = () => { let g; do g = GOOD[Math.floor(Math.random() * GOOD.length)]; while (g[0] === w && g[1] === d); [w, d] = g; mix(); };
mix();
}
