/* HubShip at a glance: the picture follows the chapter being read. It talks to nobody */
{
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const small = matchMedia('(max-width:900px)');
const show = (id, yes) => $(id).classList.toggle('off', !yes);
const arts = [...document.querySelectorAll('.steps article')];
const deg = t => t.toFixed(1) + '°';
let ch = 0, temp = 34, limit = 32, cut = false, fan = false, told = false, lost = false, held = 0, note = [], timer = 0, two = false, night = 0;

/* ---- A number that travels along a line ---- */
const LINES = { up: [[358, 398], [396, 330], [374, 264]], fan: [[302, 264], [276, 340], [310, 420]], phone: [[650, 190], [694, 220], [690, 270]] };
function ball(line, label, then) {
  if (still) { then?.(); return; }
  const [a, b, c] = LINES[line], g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.innerHTML = label ? '<rect x="-46" y="-23" width="92" height="46" rx="23" fill="#20242c"/><text y="10" text-anchor="middle" font-size="27" font-weight="800" fill="#fff"></text>' : '<circle r="13" fill="#f04e2e" stroke="#fff" stroke-width="5"/>';
  if (label) g.lastElementChild.textContent = label;
  $('wballs').append(g); let t0 = 0;
  const step = t => {
    t0 ||= t; const k = Math.min(1, (t - t0) / 900), q = i => (1 - k) ** 2 * a[i] + 2 * k * (1 - k) * b[i] + k * k * c[i];
    g.setAttribute('transform', `translate(${q(0)} ${q(1)})`);
    if (k < 1) requestAnimationFrame(step); else { g.remove(); then?.(); }
  };
  requestAnimationFrame(step);
}

/* ---- The picture as it is now ---- */
const Y = t => 222 - (Math.max(20, Math.min(40, t)) - 20) / 20 * 116;
function draw() {
  $('wtemp').textContent = deg(temp); $('wtemp').setAttribute('fill', temp > 32 ? '#ff8b70' : '#fff');
  $('wheat').setAttribute('opacity', Math.max(0, Math.min(.6, (temp - 26) / 16)));
  $('wsky').setAttribute('fill', night ? '#3d4c8c' : temp > 32 ? '#ffd9b0' : '#a9def2'); $('wsun').setAttribute('fill', night ? '#fff6d6' : '#ffd23f');
  const n = note.slice(-10);
  $('wdots').innerHTML = n.map((t, i) => t === null ? '' : `<circle cx="${252 + i * 15}" cy="${Y(t).toFixed(1)}" r="6"/>`).join('');
  $('wlimit').setAttribute('d', `M244 ${Y(limit).toFixed(1)}h148`); $('wlimit').style.opacity = ch >= 6 ? 1 : 0;
  $('wrule').textContent = `over ${limit}°`;
  $('wcard').setAttribute('fill', ch >= 6 && !cut && temp > limit ? '#ff9b7d' : '#ffe88f');
  $('wn1b').textContent = ch === 6 ? deg(temp) : 'Fan is on';
  $('wfan').classList.toggle('run', fan && ch >= 7); $('wn1').classList.toggle('off', !told); $('wn2').classList.toggle('off', !lost);
  $('wcut').classList.toggle('off', !cut);
  $('wheld').innerHTML = Array.from({ length: held }, (_, i) => `<circle cx="${302 + i * 20}" cy="510" r="9"/>`).join('');
}
const arrive = t => { note.push(t); draw(); };
function answer() {   // compare, then tell and move
  if (cut) return;
  const on = temp > limit || (fan && temp > limit - 2);
  if (on === fan) { draw(); return; }
  fan = on; if (on) { ball('phone', '', () => { told = fan; draw(); }); if (ch >= 7) ball('fan', '', draw); } else told = false;
  draw();
}

/* ---- Chapters ---- */
function enter(n) {
  if (n === ch) return;
  const before = ch; ch = n; clearInterval(timer); $('wballs').replaceChildren();
  show('gClose', n === 2); show('gDevice', n >= 2); show('gTemp', n >= 2); show('gLine', n >= 3); show('gCloud', n >= 3); $('wnet').classList.toggle('off', n > 3);
  show('gName', n >= 4); show('gNote', n >= 4); show('gRule', n >= 6); show('gWire', n >= 7); $('wdo').textContent = n >= 7 ? 'fan, phone' : 'your phone'; show('gFanline', n >= 7); show('gPhoneline', n >= 5); show('gPhone', n >= 5); show('glook', n === 5);
  show('gTown', n === 1); show('gAsk', n === 1); show('gPerson', n === 1 || n >= 5);
  if (n < 8 && cut) mend();
  if (n < 6) fan = told = lost = false;
  if (n === 6 && before >= 7) { fan = false; told = false; }
  if (n < 4) note = [];
  if (n >= 4 && note.length < 5) note = [27, 29, 30, 31.5, 33, 34];
  if (n < 7) temp = 34;
  night = 0;
  if (n === 1) { night = 1; temp = 20; if (!still) timer = setInterval(() => { night = 1 - night; temp = night ? 20 : 34; draw(); }, 2600); }   // night and day go by unseen
  if (n === 6) setTimeout(() => { if (ch === 6) answer(); }, still ? 0 : 500);
  if (n === 7) { temp = +$('tp').value; if (fan) ball('fan', ''); setTimeout(() => { if (ch === 7) heat(); }, still ? 0 : 500); }
  if (n === 8) { temp = 34; $('tp').value = 34; heat(); }
  draw();
}
function which() {   // the chapter that crosses the reading line
  const at = innerHeight * (small.matches ? .68 : .55); let n = 1;
  arts.forEach((a, i) => { if (a.getBoundingClientRect().top < at) n = i + 1; });
  enter(n);
}
addEventListener('scroll', which, { passive: true }); addEventListener('resize', which);

/* 2: the parts */
const PART = { m: 'It feels the temperature. With another part it can feel dry soil, an open door, or a leak.', c: 'It reads the number and sends it over Wi-Fi. It is only a few centimetres long.', p: 'A socket or a battery. On a battery it sleeps most of the time.' };
$('parts').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  for (const x of $('parts').children) x.setAttribute('aria-pressed', x === b);
  $('gClose').classList.add('lit'); for (const x of document.querySelectorAll('.part')) x.classList.toggle('on', x.dataset.part === b.dataset.p);
  $('partsay').textContent = PART[b.dataset.p];
};
/* 3: sending */
$('send').onclick = () => { $('sent').textContent = 'On its way.'; ball('up', '34°', () => { $('sent').textContent = 'It arrived. The next one goes in a minute.'; }); };
/* 4: receiving */
$('more').onclick = () => { [34.5, 34, 33.5].forEach((t, i) => setTimeout(() => ball('up', '', () => arrive(t)), still ? 0 : i * 500)); };
/* 5: looking back */
const DAY = [[0, 6], [280, 2.1], [420, 7], [560, 19], [680, 32.4], [720, 32.4], [785, 27.8], [920, 26], [1080, 18], [1260, 11], [1440, 6]];
const DAY2 = [[0, 8.5], [300, 5.2], [430, 8], [570, 16], [700, 26.5], [780, 28.6], [930, 24], [1080, 18.5], [1260, 12.8], [1440, 9]];
const val = (D, m) => {
  const i = Math.max(1, D.findIndex(p => p[0] >= m)), s = j => (D[j + 1][1] - D[j][1]) / (D[j + 1][0] - D[j][0]);
  const at = j => { if (j < 1 || j > D.length - 2) return 0; const a = s(j - 1), b = s(j); return a * b > 0 ? 2 * a * b / (a + b) : 0; };   // smooth, and never past a point
  const h = D[i][0] - D[i - 1][0], t = (m - D[i - 1][0]) / h;
  return D[i - 1][1] * (1 + 2 * t) * (1 - t) ** 2 + h * at(i - 1) * t * (1 - t) ** 2 + D[i][1] * t * t * (3 - 2 * t) + h * at(i) * t * t * (t - 1);
};
const PX = m => 592 + m / 1440 * 164, PY = t => 514 - t / 36 * 112, path = D => Array.from({ length: 73 }, (_, i) => `${i ? 'L' : 'M'}${PX(i * 20).toFixed(1)} ${PY(val(D, i * 20)).toFixed(1)}`).join('');
$('lk1').setAttribute('d', path(DAY)); $('lk2').setAttribute('d', path(DAY2));
function look() {
  const m = +$('lk').value, t = val(DAY, m), d = Math.abs(t - val(DAY2, m)).toFixed(1), hm = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  $('lkv').textContent = hm; $('lk').setAttribute('aria-valuetext', hm); $('lkt').textContent = deg(t); $('lk2').style.opacity = two ? 1 : 0;
  $('lkl').setAttribute('d', `M${PX(m)} 402V514`); $('lkc').setAttribute('cx', PX(m)); $('lkc').setAttribute('cy', PY(t));
  $('lks').textContent = two ? (t > val(DAY2, m) ? `${deg(t)}. Greenhouse 2 was ${d}° colder.` : `${deg(t)}. Greenhouse 2 was ${d}° warmer.`) : m === 280 ? '2.1°. The coldest of the night.' : m >= 680 && m <= 720 ? '32.4°. The hottest of the day.' : `It was ${deg(t)}.`;
}
$('lk').oninput = look; $('two').onclick = () => { two = !two; $('two').setAttribute('aria-pressed', two); look(); };
/* 6: the rule */
$('rl').oninput = e => {
  limit = +e.target.value; $('rlv').textContent = `over ${limit}°`; const yes = temp > limit;
  $('rls').textContent = yes ? `${deg(temp)} is over ${limit}°. Your phone tells you.` : `${deg(temp)} is not over ${limit}°. Nothing happens.`;
  $('tps').textContent = 'Change the temperature.'; if (ch >= 6) answer(); draw();
};
/* 7: moving */
function heat() {
  const was = fan; temp = +$('tp').value; $('tpv').textContent = deg(temp); note[note.length - 1] = temp; answer();
  $('tps').textContent = fan ? 'Over the line. The fan runs, and your phone tells you.' : was ? 'It has cooled down. The fan stops.' : 'Not over the line. Nothing happens.';
}
$('tp').oninput = heat;
/* 8: the line is cut */
function mend() {
  cut = lost = false; clearInterval(timer); $('cut').textContent = 'Cut the line';
  const n = held; held = 0; if (n) { note = note.filter(t => t !== null); for (let i = 0; i < n; i++) note.push(34); ball('up', ''); }
  $('cuts').textContent = n ? 'Connected again. The numbers it kept have all arrived.' : 'It is connected.'; draw();
}
$('cut').onclick = () => {
  if (cut) { mend(); return; }
  cut = true; $('cut').textContent = 'Connect it again'; $('cuts').textContent = 'The device keeps its numbers.'; draw();
  timer = setInterval(() => {
    if (held < 5) { held++; note.push(null); }
    if (held === 3) { lost = true; $('cuts').textContent = 'HubShip noticed the silence and can tell you. The device goes on keeping its numbers.'; }
    if (held === 5) clearInterval(timer);
    draw();
  }, still ? 60 : 800);
};
look(); which();

/* ---- What you need ---- */
const boxes = [...document.querySelectorAll('#desk input')];
$('desk').onchange = () => {
  const left = boxes.filter(b => !b.checked).map(b => b.closest('label').querySelector('b').textContent);
  $('sum').textContent = left.length === 0 ? 'You have everything.' : left.length === boxes.length ? 'Mark what you have, and what is left shows here.' : `Still to get: ${left.join(', ')}`;
};
/* ---- How much do I do myself? ---- */
const CLIMB = ['', 'One step. Someone else has made the device, and you use the screen.', 'Two steps. Many of these boards have a button on them from the start.', 'Three steps. There are samples and pictures of the wiring.', 'Four steps. You write how it measures or moves; the rest is ready-made.'];
const climb = l => { [...$('stairs').children].forEach((s, i) => s.classList.toggle('on', i < l)); $('climb').textContent = CLIMB[l]; };
$('goals').onclick = e => { const b = e.target.closest('button'); if (!b) return; for (const x of $('goals').children) x.setAttribute('aria-pressed', x === b); climb(+b.dataset.l); };
climb(3);
}
