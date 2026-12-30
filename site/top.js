/* The moving pictures of the landing page. They talk to nobody */
{
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';
const on = (el, yes) => el.classList.toggle('on', yes);

/* ---- One day ---- */
// minute, where it happens (x, y), the line below, the notice
const EVENTS = [
  [280, 330, 600, 'Before dawn, cold enough for frost. You are told.', ['Frost is likely', 'Outside greenhouse 1, 2.1°C']],
  [420, 850, 680, '7 in the morning. The lights at home come on by themselves.'],
  [540, 1280, 700, 'The shop opens. Its screen changes for the day.'],
  [680, 210, 610, 'The greenhouse passes 32°C. The fan starts.', ['Greenhouse 1 is hot', '32.4°C. The fan is on']],
  [785, 210, 610, 'Cooler now. The fan stops.', ['Back to normal', 'Greenhouse 1, 27.8°C']],
  [930, 580, 670, 'A thermometer lost its power. Silence is noticed too.', ['The thermometer is silent', 'Greenhouse 1. Check its power']],
  [1090, 850, 680, 'The sun is down. The lights at home come on before you get back.'],
  [1290, 1440, 740, 'After closing, a door has been open for 10 minutes.', ['The shop door is open', 'For 10 minutes now']],
  [1380, 850, 680, 'One press at the bedside. Every light in the house goes out.'],
];
const TEMP = [[0, 6], [280, 2.1], [420, 7], [560, 19], [680, 32.4], [720, 32], [785, 27.8], [920, 26], [1080, 18], [1260, 11], [1440, 6]];
const temp = m => { const i = TEMP.findIndex(p => p[0] > m), a = TEMP[i - 1], b = TEMP[i]; return a[1] + (b[1] - a[1]) * (m - a[0]) / (b[0] - a[0]); };
const hm = m => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const hero = $('hero'), scene = $('scene');
let seen = -2;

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
  $('now').textContent = i < 0 ? 'Everyone is asleep. Temperatures are still being kept.' : e[3];
  camera(e[1]);
  const told = EVENTS.slice(0, i + 1).filter(x => x[4]).reverse().slice(0, 3);
  $('told').innerHTML = told.map((x, k) => `<li class="${k === 0 && x === e && forward ? 'new' : ''}"><b>${x[4][0]}</b><span>${x[4][1]}</span><time>${hm(x[0])}</time></li>`).join('');
  if (forward && i >= 0) { const r = $('ring'); r.setAttribute('cx', e[1]); r.setAttribute('cy', e[2]); r.classList.remove('hit'); void r.getBoundingClientRect(); r.classList.add('hit'); }
}
let min = 684, playing = false, last = 0, visible = true;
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

/* ---- Hot, so the fan turns ---- */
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

/* ---- The distant lamp ---- */
$('push').onclick = () => { const lit = $('far').classList.toggle('lit'); $('stB').textContent = lit ? 'The lamp is on.' : 'The lamp is off.'; };

/* ---- Left open ---- */
let left = 0, timer = 0;
$('door').onclick = () => {
  const open = $('toyD').classList.toggle('open');
  clearInterval(timer); $('popD').hidden = true; $('door').textContent = open ? 'Close the door' : 'Open the door';
  if (!open) { $('stD').textContent = 'It is closed.'; return; }
  left = 0; $('stD').textContent = 'It is open.';
  timer = setInterval(() => { left += 1; $('stD').textContent = `Open for ${left} min.`; if (left >= 10) { clearInterval(timer); $('popD').hidden = false; $('stD').textContent = '10 minutes. You have been told.'; } }, 500);
};

/* ---- The screen that reorders ---- */
const shops = [['Station', 42], ['Harbour', 38], ['Hillside', 35], ['Main St.', 29]];
$('rank').innerHTML = shops.map(s => `<li><span>${s[0]}</span><div class="bar"></div></li>`).join('');
$('adds').innerHTML = shops.map((s, i) => `<button class="btn two" type="button" data-i="${i}">${s[0]} +3</button>`).join('');
function rank() {
  const max = Math.max(...shops.map(s => s[1])), order = shops.map((s, i) => i).sort((a, b) => shops[b][1] - shops[a][1]);
  order.forEach((i, k) => { const li = $('rank').children[i], bar = li.querySelector('.bar'); li.style.transform = `translateY(${k * 67}px)`; li.className = k ? '' : 'first'; bar.style.width = shops[i][1] / max * 100 + '%'; bar.textContent = shops[i][1]; });
}
$('adds').onclick = e => { const b = e.target.closest('button'); if (b) { shops[b.dataset.i][1] += 3; rank(); } };
rank();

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
}
// a surprise is picked from the pairs that make sense
const GOOD = [[0, 1], [0, 0], [0, 4], [1, 3], [1, 0], [2, 0], [2, 2], [2, 5], [3, 2], [3, 6], [3, 5], [4, 7], [4, 0], [5, 1], [5, 0], [6, 0], [6, 5], [6, 8], [7, 2], [7, 6], [7, 4], [8, 0], [8, 5]];
$('dice').onclick = () => { let g; do g = GOOD[Math.floor(Math.random() * GOOD.length)]; while (g[0] === w && g[1] === d); [w, d] = g; mix(); };
mix();
}
