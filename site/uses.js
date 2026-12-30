/* The page of uses: choosing a type of node, and narrowing the list */
{
const $ = id => document.getElementById(id);
const TYPE = {
  11: ['Power and Wi-Fi', 'It stays connected, so it acts at once. Good for anything that moves something.'],
  '01': ['Battery and Wi-Fi', 'It sleeps, wakes now and then, and sends. By calculation, a 2,000 mAh battery lasts about 200 days when it sends every hour.'],
  '00': ['Battery and a long-range radio', 'For the far end of a field, or a hill. One relay goes where there is Wi-Fi. Choose a radio that is certified for your country.'],
  10: ['Power and a long-range radio', 'One relay goes where there is Wi-Fi. Choose a radio that is certified for your country.'],
};
let p = 1, w = 1;
const node = () => {
  for (const [id, on] of [['p1', p], ['p0', !p], ['w1', w], ['w0', !w]]) $(id).setAttribute('aria-pressed', !!on);
  $('nodepic').dataset.p = p; $('nodepic').dataset.w = w;
  [$('ans').textContent, $('why').textContent] = TYPE[`${p}${w}`];
};
$('p1').onclick = () => { p = 1; node(); }; $('p0').onclick = () => { p = 0; node(); }; $('w1').onclick = () => { w = 1; node(); }; $('w0').onclick = () => { w = 0; node(); };

// on a phone, the first four of each place, until asked for the rest
document.body.classList.add('few');
for (const b of document.querySelectorAll('.rest button')) b.onclick = () => b.closest('.place').classList.add('whole');

let kind = '';
const all = [...document.querySelectorAll('.uses li')];
$('chips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  kind = kind === b.dataset.kind ? '' : b.dataset.kind;
  for (const c of $('chips').children) c.setAttribute('aria-pressed', c.dataset.kind === kind);
  document.body.classList.toggle('few', !kind);
  for (const li of all) li.hidden = !!kind && !(kind === 'look' ? 'look' in li.dataset : li.dataset.kind === kind);
  for (const s of document.querySelectorAll('.place')) s.hidden = !s.querySelector('.uses li:not([hidden])');
  $('hit').textContent = kind ? `${b.textContent}: ${all.filter(li => !li.hidden).length} uses. Press again to show all.` : '';
};
if (location.hash === '#look') $('look').click();   // from the landing page
}
