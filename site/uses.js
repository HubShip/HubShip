/* 使い道のページ。型の選び方と、しぼりこみ */
{
const $ = id => document.getElementById(id);
const TYPE = {
  11: ['電源と Wi-Fi でつなぐ', 'つないだままなので、すぐ動きます。物を動かすノードは、ほぼこれです。'],
  '01': ['電池と Wi-Fi でつなぐ', 'ふだんは眠り、ときどき起きて送ります。計算では、2,000 mAh の電池で、1時間ごとに送ると約200日です。'],
  '00': ['電池と、遠くまで届く無線でつなぐ', '畑の奥や山に。Wi-Fi のある所に、受けとる中継を1台置きます。無線は、技適の印のあるものを選びます。'],
  10: ['電源と、遠くまで届く無線でつなぐ', 'Wi-Fi のある所に、受けとる中継を1台置きます。無線は、技適の印のあるものを選びます。'],
};
let p = 1, w = 1;
const node = () => {
  for (const [id, on] of [['p1', p], ['p0', !p], ['w1', w], ['w0', !w]]) $(id).setAttribute('aria-pressed', !!on);
  $('nodepic').dataset.p = p; $('nodepic').dataset.w = w;
  [$('ans').textContent, $('why').textContent] = TYPE[`${p}${w}`];
};
$('p1').onclick = () => { p = 1; node(); }; $('p0').onclick = () => { p = 0; node(); }; $('w1').onclick = () => { w = 1; node(); }; $('w0').onclick = () => { w = 0; node(); };

let kind = '';
const all = [...document.querySelectorAll('.uses li')];
$('chips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  kind = kind === b.dataset.kind ? '' : b.dataset.kind;
  for (const c of $('chips').children) c.setAttribute('aria-pressed', c.dataset.kind === kind);
  for (const li of all) li.hidden = !!kind && li.dataset.kind !== kind;
  for (const s of document.querySelectorAll('.place')) s.hidden = !s.querySelector('.uses li:not([hidden])');
  $('hit').textContent = kind ? `${b.textContent}: ${all.filter(li => !li.hidden).length}の使い道。もう一度押すと、全部に戻ります。` : '';
};
}
