/* The moving pictures of the landing page. They talk to nobody */
{
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';
const on = (el, yes) => el.classList.toggle('on', yes);

/* ---- One day ---- */
// minute, where it happens (x, y), the line below, the notice
const EVENTS = [
  [280, 330, 600, 'The coldest of the night, 2.1°. Nobody was up, and it is on the record.'],
  [420, 850, 680, '7 in the morning. Over breakfast you see how cold the night was.'],
  [540, 1280, 560, 'The shop opens. Each visitor is counted.'],
  [680, 580, 670, 'The highest of the day, 32.4°. Yesterday it was 27° at this time.'],
  [705, 210, 610, 'If you want, add a rule: when it is hot, tell me and run the fan.', ['Greenhouse 1 is hot', '32.4°C. The fan is on']],
  [785, 210, 610, 'Cooler now. The fan stops.'],
  [900, 1280, 560, '53 visitors so far. You can see that from anywhere.'],
  [1090, 850, 680, 'The sun is down. The lights at home can come on by themselves, too.'],
  [1200, 850, 680, 'After dinner, you put today beside yesterday.'],
  [1290, 1440, 740, 'After closing, a door has been open for 10 minutes.', ['The shop door is open', 'For 10 minutes now']],
  [1380, 850, 680, 'The house is dark, and the numbers go on being kept.'],
];
// a day as points, joined smoothly: greenhouse 1, the day before, greenhouse 2, a week before, the house, visitors
const DAY = {
  now: [[0, 6], [280, 2.1], [420, 7], [560, 19], [680, 32.4], [720, 32.4], [785, 27.8], [920, 26], [1080, 18], [1260, 11], [1440, 6]],
  yes: [[0, 8], [300, 4.6], [420, 8], [560, 17], [680, 27], [760, 28.4], [900, 24], [1080, 16], [1260, 9.5], [1440, 6]],
  g2: [[0, 8.5], [300, 5.2], [430, 8], [570, 16], [700, 26.5], [780, 28.6], [930, 24], [1080, 18.5], [1260, 12.8], [1440, 9]],
  wk: [[0, 10], [310, 7.4], [430, 10], [570, 16.5], [720, 23], [800, 24.2], [930, 21], [1080, 15.5], [1260, 12], [1440, 10.5]],
  home: [[0, 18.5], [360, 16.2], [480, 20], [720, 21.5], [900, 22.6], [1140, 21.8], [1440, 18.5]],
  shop: [[0, 0], [540, 0], [690, 44], [780, 49], [900, 53], [1050, 84], [1230, 101], [1440, 101]],
};
const val = (k, m) => {
  const D = DAY[k], i = Math.max(1, D.findIndex(p => p[0] >= m)), s = j => (D[j + 1][1] - D[j][1]) / (D[j + 1][0] - D[j][0]);
  const at = j => { if (j < 1 || j > D.length - 2) return 0; const a = s(j - 1), b = s(j); return a * b > 0 ? 2 * a * b / (a + b) : 0; };   // smooth, and never past a point
  const h = D[i][0] - D[i - 1][0], t = (m - D[i - 1][0]) / h;
  return D[i - 1][1] * (1 + 2 * t) * (1 - t) ** 2 + h * at(i - 1) * t * (1 - t) ** 2 + D[i][1] * t * t * (3 - 2 * t) + h * at(i) * t * t * (t - 1);
};
const temp = m => val('now', m);
// the line of a day in a box of w × h, from 0° at the bottom to 36° at the top
const line = (k, w, h, to = 1440, left = 0) => { let d = ''; for (let m = 0; m <= to; m += 10) d += `${m ? 'L' : 'M'}${(left + m / 1440 * w).toFixed(1)} ${(h - val(k, m) / 36 * h).toFixed(1)}`; return d; };
const hm = m => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const hero = $('hero'), scene = $('scene');
let seen = -2, sent = -999, playing = false;
$('gyes').setAttribute('d', line('yes', 240, 94));

$('stars').innerHTML = Array.from({ length: 80 }, (_, i) => [(i * 353) % 1600, (i * 137) % 320, 1.6 + i % 3]).filter(([x, y]) => x > 960 || y < 36).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');   // none behind the words
$('crops').innerHTML = Array.from({ length: 17 }, (_, i) => `<path d="M${14 + i * 34} 834q-16-4-14-22 14 2 14 16 0-16 14-18 2 20-14 24z"/><path d="M${28 + i * 34} 873q-18-4-16-25 16 2 16 18 0-18 16-20 2 22-16 27z"/>`).join('');
$('ticks').innerHTML = EVENTS.map(e => `<i style="left:${e[0] / 14.39}%"></i>`).join('');

function camera(x) {   // on a narrow screen, look at where it happens
  const w = $('stage').clientWidth, sw = scene.clientWidth;
  scene.style.transform = sw > w + 2 ? `translateX(${-Math.max(0, Math.min(sw - w, x / 1600 * sw - w / 2))}px)` : '';
}
function show(m) {
  const sky = m < 270 || m >= 1125 ? 'night' : m < 390 ? 'dawn' : m < 1000 ? 'day' : 'dusk';
  if (hero.dataset.sky !== sky) hero.dataset.sky = sky;
  const d = (m - 270) / 855, n = ((m + 1440 - 1125) % 1440) / 585;
  $('sun').setAttribute('transform', `translate(${880 + d * 640} ${620 - Math.sin(Math.max(0, Math.min(1, d)) * Math.PI) * 440})`);
  $('sun').style.opacity = d > 0 && d < 1 ? 1 : 0;
  $('moon').setAttribute('transform', `translate(${1000 + n * 110} ${330 - Math.sin(n * Math.PI) * 170})`);
  $('fan').classList.toggle('run', m >= 705 && m < 785);
  const now = temp(m).toFixed(1) + '°', home = val('home', m).toFixed(1) + '°', people = Math.round(val('shop', m));
  $('temp').textContent = $('gnow').textContent = now; $('homet').textContent = $('hnow').textContent = home;
  $('visits').textContent = `${people} people`; $('snow').textContent = people;
  $('temp').setAttribute('fill', temp(m) > 32 ? '#ff8b70' : temp(m) < 3 ? '#9ed8ee' : '#fff');
  $('gtod').setAttribute('d', line('now', 240, 94, m)); $('gdot').setAttribute('cx', m / 6); $('gdot').setAttribute('cy', 94 - temp(m) / 36 * 94);
  if (m - sent > 75 || m < sent) { sent = m; [now, home, people].forEach((t, i) => { const g = $('ups').children[i]; g.lastElementChild.textContent = t; if (playing) { g.classList.remove('go'); void g.getBoundingClientRect(); g.classList.add('go'); } }); }
  on($('lamps'), (m >= 420 && m < 510) || (m >= 1090 && m < 1380));
  on($('shoplight'), m >= 540 && m < 1260);
  const open = m >= 1275 && m < 1315;
  on($('doorlight'), open); $('shopdoor').style.opacity = open ? 0 : 1;
  $('clock').textContent = hm(m);
  $('hour').setAttribute('aria-valuetext', hm(m));
  let i = -1; EVENTS.forEach((e, k) => { if (e[0] <= m) i = k; });
  if (i === seen) return;
  const forward = i === seen + 1; seen = i;
  const e = EVENTS[i < 0 ? EVENTS.length - 1 : i];
  $('now').textContent = i < 0 ? 'Everyone is asleep. The numbers are still being kept.' : e[3];
  camera(e[1]);
  const x = e[4] && i >= 0 ? e : null;   // a notice stays until the next thing happens
  $('told').innerHTML = x ? `<li class="${forward ? 'new' : ''}"><b>${x[4][0]}</b><span>${x[4][1]}</span><time>${hm(x[0])}</time></li>` : '';
  if (forward && i >= 0) { const r = $('ring'); r.setAttribute('cx', e[1]); r.setAttribute('cy', e[2]); r.classList.remove('hit'); void r.getBoundingClientRect(); r.classList.add('hit'); }
}
let min = 684, last = 0, visible = true;
const SPEED = 1440 / 75;   // a day in 75 seconds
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

/* ---- 1 Collect: look back, and compare ---- */
{
  const L = 44, W = 580, H = 340, T = 16, X = m => L + m / 1440 * W, Y = t => T + H - t / 36 * H;
  $('gaxis').innerHTML = [0, 10, 20, 30].map(t => `<path stroke="#d9dde2" stroke-width="2" d="M${L} ${Y(t)}h${W}"/><text x="${L - 8}" y="${Y(t) + 7}" text-anchor="end">${t}°</text>`).join('') + [0, 6, 12, 18, 24].map(h => `<text x="${X(h * 60)}" y="${T + H + 30}" text-anchor="${h === 24 ? 'end' : h ? 'middle' : 'start'}">${h}:00</text>`).join('');
  for (const id of ['g1', 'g2']) $(id).setAttribute('transform', `translate(0 ${T})`);
  $('g1').setAttribute('d', line('now', W, H, 1440, L));
  const NAME = { g2: 'Greenhouse 2, yesterday', wk: 'Greenhouse 1, a week before' };
  let beside = '';
  const read = () => {
    const m = +$('when').value, a = temp(m); $('whenv').textContent = hm(m); $('when').setAttribute('aria-valuetext', hm(m));
    $('gline').setAttribute('d', `M${X(m)} ${T}V${T + H}`); $('c1').setAttribute('cx', X(m)); $('c1').setAttribute('cy', Y(a));
    $('g2').style.display = $('c2').style.display = beside ? '' : 'none'; $('k2').hidden = !beside;
    if (!beside) { $('stG').textContent = m === 280 ? 'At 4:40 it was 2.1°. The coldest of the day.' : m >= 680 && m <= 720 ? `At ${hm(m)} it was 32.4°. The hottest of the day.` : `At ${hm(m)} it was ${a.toFixed(1)}°.`; return; }
    const b = val(beside, m), d = Math.abs(a - b).toFixed(1); $('g2').setAttribute('d', line(beside, W, H, 1440, L)); $('c2').setAttribute('cx', X(m)); $('c2').setAttribute('cy', Y(b)); $('k2').textContent = NAME[beside];
    $('stG').textContent = beside === 'g2' ? (a > b ? `At ${hm(m)} greenhouse 1 was ${d}° warmer.` : `At ${hm(m)} greenhouse 2 was ${d}° warmer.`) : a > b ? `At ${hm(m)} it was ${d}° warmer than a week before.` : `At ${hm(m)} it was ${d}° colder than a week before.`;
  };
  $('when').oninput = read;
  $('beside').onclick = e => { const b = e.target.closest('button'); if (!b) return; beside = b.dataset.b; for (const x of $('beside').children) x.setAttribute('aria-pressed', x === b); read(); };
  const point = e => { if (e.type === 'pointerdown' || e.pointerType === 'mouse') { const r = $('gpic').getBoundingClientRect(), m = ((e.clientX - r.left) / r.width * 640 - L) / W * 1440; $('when').value = Math.max(0, Math.min(1430, m)); read(); } };
  $('gpic').onpointermove = $('gpic').onpointerdown = point;
  read();
}

/* ---- 3 Hot, so the fan turns ---- */
let fanA = false;
function heat() {
  const t = +$('deg').value, l = +$('lim').value;
  fanA = t > l || (fanA && t > l - 2);
  $('degv').textContent = t.toFixed(1) + '°C'; $('limv').textContent = l + '°C'; $('tA').textContent = t.toFixed(1) + '°';
  $('fanA').classList.toggle('run', fanA); $('wind').style.opacity = fanA ? 1 : 0;
  $('wall').style.fill = t > 30 ? '#f58a57' : t > 24 ? '#f7b267' : t > 19 ? '#f6d998' : '#a9d9e6';
  $('popA').hidden = !fanA; $('popA').querySelector('span').textContent = `${t.toFixed(1)}°C. The fan is on`;
  $('stA').textContent = fanA ? `The fan is on. It stops at ${l - 2}°C.` : 'The fan is off.';
}
$('deg').oninput = $('lim').oninput = heat; heat();

/* ---- 4 The distant lamp ---- */
$('push').onclick = () => { const lit = $('far').classList.toggle('lit'); $('stB').textContent = lit ? 'The lamp is on.' : 'The lamp is off.'; };

/* ---- 2 Left open ---- */
let left = 0, timer = 0;
$('door').onclick = () => {
  const open = $('toyD').classList.toggle('open');
  clearInterval(timer); $('popD').hidden = true; $('door').textContent = open ? 'Close the door' : 'Open the door';
  if (!open) { $('stD').textContent = 'It is closed.'; return; }
  left = 0; $('stD').textContent = 'It is open.';
  timer = setInterval(() => { left += 1; $('stD').textContent = `Open for ${left} min.`; if (left >= 10) { clearInterval(timer); $('popD').hidden = false; $('stD').textContent = '10 minutes. You have been told.'; } }, 500);
};

/* ---- 5 The screen that reorders ---- */
const shops = [['Station', 42], ['Harbour', 38], ['Hillside', 35], ['Main St.', 29]];
$('rank').innerHTML = shops.map(s => `<li><span>${s[0]}</span><div class="bar"></div></li>`).join('');
$('adds').innerHTML = shops.map((s, i) => `<button class="btn two" type="button" data-i="${i}">${s[0]} +3 visitors</button>`).join('');
function rank() {
  const max = Math.max(...shops.map(s => s[1])), order = shops.map((s, i) => i).sort((a, b) => shops[b][1] - shops[a][1]);
  order.forEach((i, k) => { const li = $('rank').children[i], bar = li.querySelector('.bar'); li.style.transform = `translateY(${k * 54}px)`; li.className = k ? '' : 'first'; bar.style.width = shops[i][1] / max * 100 + '%'; bar.textContent = shops[i][1]; });
}
$('adds').onclick = e => { const b = e.target.closest('button'); if (b) { shops[b.dataset.i][1] += 3; rank(); } };
rank();

/* ---- 6 Which one has stopped ---- */
const devs = [['temp', 'Greenhouse 1', '24.6°'], ['temp', 'Greenhouse 2', '23.1°'], ['soil', 'The south field', '31%'], ['lamp', 'Lights at home', 'On'], ['temp', 'Shop fridge', '3.8°'], ['screen', 'Screen in the shop', 'Showing']];
const off = new Set();
$('devs').innerHTML = devs.map(([k, n, v], i) => `<li><button type="button" data-i="${i}" aria-pressed="false"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${k}"/></svg><b>${n}</b><span>${v}</span></button></li>`).join('');
$('devs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i;
  off.has(i) ? off.delete(i) : off.add(i); b.setAttribute('aria-pressed', off.has(i)); b.lastElementChild.textContent = off.has(i) ? 'No answer' : devs[i][2];
  $('stM').textContent = off.size ? `No answer from: ${[...off].map(k => devs[k][1]).join(', ')}` : 'All six are running.';
};

/* ---- Combinations ---- */
const WHEN = [['temp', 'When it gets hot', 'Temperature and humidity sensor'], ['soil', 'When the soil dries out', 'Soil moisture sensor'], ['door', 'When a door opens', 'Magnetic switch'], ['button', 'When a button is pressed', 'Push button'], ['water', 'When water leaks', 'Leak sensor'], ['co2', 'When the air is stale', 'CO2 sensor'], ['level', 'When the river rises', 'Water level sensor'], ['clock', 'When it is 7 a.m.', 'Nothing (the clock starts it)'], ['silent', 'When a device goes silent', 'Nothing (its silence is the sign)']];
const DO = [['phone', 'Tell my phone', 'The phone you have'], ['fan', 'Run the fan', 'A part that switches the fan'], ['lamp', 'Turn the light on', 'A part that switches the light'], ['valve', 'Turn the water on', 'Water valve or pump'], ['aircon', 'Start the air conditioner', 'Infrared LED that acts as the remote'], ['sound', 'Sound a buzzer', 'Buzzer'], ['screen', 'Change the screen', 'Any screen with a browser'], ['valve2', 'Shut the water off', 'Motorised valve'], ['book', 'Keep a record', 'Nothing']];
let w = 1, d = 3;
const chips = (box, list, pick) => { box.innerHTML = list.map((x, i) => `<button type="button" data-i="${i}"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#i-${x[0].replace('2', x[0] === 'co2' ? '2' : '')}"/></svg>${x[1]}</button>`).join(''); box.onclick = e => { const b = e.target.closest('button'); if (b) { pick(+b.dataset.i); mix(); } }; };
chips($('whens'), WHEN, i => { w = i; }); chips($('dos'), DO, i => { d = i; });
const use = (svg, k) => svg.firstElementChild.setAttribute('href', '#i-' + (k === 'valve2' ? 'valve' : k));
function mix() {
  [...$('whens').children].forEach((b, i) => b.setAttribute('aria-pressed', i === w)); [...$('dos').children].forEach((b, i) => b.setAttribute('aria-pressed', i === d));
  use($('wi'), WHEN[w][0]); use($('di'), DO[d][0]);
  $('sentence').textContent = `${WHEN[w][1]}, ${DO[d][1].toLowerCase()}.`; $('wp').textContent = WHEN[w][2]; $('dp').textContent = DO[d][2];
  $('np').textContent = ['None to add', 'One', 'Two. One will do if they are close together'][(w < 7) + !['phone', 'screen', 'book'].includes(DO[d][0])];
}
// a surprise is picked from the pairs that make sense
const GOOD = [[0, 1], [0, 0], [0, 4], [1, 3], [1, 0], [2, 0], [2, 2], [2, 5], [3, 2], [3, 6], [3, 5], [4, 7], [4, 0], [5, 1], [5, 0], [6, 0], [6, 5], [6, 8], [7, 2], [7, 6], [7, 4], [8, 0], [8, 5]];
$('dice').onclick = () => { let g; do g = GOOD[Math.floor(Math.random() * GOOD.length)]; while (g[0] === w && g[1] === d); [w, d] = g; mix(); };
mix();
}
