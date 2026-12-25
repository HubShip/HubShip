// A page to look at the check with, not the product's screen. The six uses of the concept, side by side.
export const PAGE = `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>確かめ 20</title>
<style>
:root{color-scheme:light dark;--b:#8884;--s:#888;--a:#1a73e8;--bad:#c5221f}
body{font:14px/1.5 system-ui,sans-serif;margin:0;padding:16px;max-width:1280px;margin-inline:auto}
h1{font-size:18px;margin:0 0 12px}h2{font-size:14px;margin:0 0 8px}h2 small{font-weight:normal;color:var(--s);margin-left:8px}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px}
section{border:1px solid var(--b);border-radius:8px;padding:12px;min-width:0;max-height:330px;overflow:auto}
table{border-collapse:collapse;width:100%}td{padding:3px 6px 3px 0;border-top:1px solid var(--b);vertical-align:top}td.n{text-align:right;font-variant-numeric:tabular-nums}
svg{display:block;width:110px;height:22px}polyline{fill:none;stroke:var(--a);stroke-width:1.5}
.tag{display:inline-block;border:1px solid var(--b);border-radius:9px;padding:0 7px;font-size:12px;margin-right:4px}
.off{color:var(--bad)}.dim{color:var(--s)}select,input,button{font:inherit;padding:4px 8px;max-width:100%}form{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.screens{display:flex;flex-wrap:wrap;gap:8px}.screen{border:3px solid #444;border-radius:6px;padding:8px;min-width:130px;background:#111;color:#eee}.screen b{display:block;font-size:12px;color:#aaa;font-weight:normal}
</style><h1 id="t">確かめ 20</h1><main>
<section><h2>集める<small>値は、ためる先に入る</small></h2><table id="stores"></table></section>
<section><h2>知らせる<small>新しい順</small></h2><table id="log"></table></section>
<section><h2>自動で動かす<small>入力 → 判定 → 出力</small></h2><table id="rules"></table></section>
<section><h2>手元から動かす<small>1台でも、まとめてでも</small></h2>
<form id="f"><select name="scope"></select><input name="k" value="picture" size="9" aria-label="項目"><input name="v" value="sale" size="9" aria-label="値"><button>こうしておく</button></form>
<form id="c"><select name="scope"></select><input name="name" value="blink" size="9" aria-label="指示"><button>いま、これをする</button></form><div id="said" class="dim">相手を選んで押すと、何台のうち何台に届いたかが出る</div><table id="wishes"></table></section>
<section><h2>見せる<small>端末の画面に出ているもの</small></h2><div class="screens" id="screens"></div></section>
<section><h2>管理する<small id="count"></small></h2><table id="devices"></table></section></main>
<script>
const $=(id)=>document.getElementById(id),here=location.pathname.replace(/\\/$/,'');
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const row=(...c)=>{const r=el('tr');for(const x of c){const d=el('td');if(x instanceof Node)d.append(x);else d.textContent=x??'';if(typeof x==='number')d.className='n';r.append(d)}return r};
const ask=(call,a={})=>fetch(here+'/do',{method:'POST',body:JSON.stringify({call,...a})}).then(r=>r.json());
const seen={},say=(o)=>Object.entries(o??{}).map(([k,v])=>k+': '+v).join('、');
const line=(l)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','polyline'),lo=Math.min(...l),hi=Math.max(...l);s.setAttribute('viewBox','0 0 110 22');p.setAttribute('points',l.map((v,i)=>(i*110/Math.max(1,l.length-1)).toFixed(1)+','+(20-18*(v-lo)/((hi-lo)||1)).toFixed(1)).join(' '));s.append(p);return s};
const when=(w)=>w.stores?(w.stores.length>1?w.stores.length+'か所の値':w.stores[0])+(w.above!==undefined?' が '+w.above+' を上回って':' が '+w.below+' を下回って')+(w.hold?'、'+w.hold+'秒続いたら':'たら'):w.daily!==undefined?'毎日、決まった時刻に':w.devices+' で '+w.on+' が起きたら';
const then=(l)=>(l??[]).map(s=>s.notify?'「'+s.notify+'」と知らせる':s.wish?s.to+' を '+say(s.wish)+' に':s.to+' に '+s.command).join('、');
let scopes='';
async function draw(){const x=await ask('look');
 $('stores').replaceChildren(...x.stores.map(s=>{(seen[s.store]??=[]).push(s.last);seen[s.store]=seen[s.store].slice(-40);return row(s.store,line(seen[s.store]),s.last)}));
 $('log').replaceChildren(...x.log.map(l=>row(new Date(l.at*1000).toLocaleTimeString('ja'),l.what==='notice'?l.text+(l.store?'（'+l.store+'）':l.device?'（'+l.device+'）':''):({silent:'黙った',back:'また話した',joined:'加わった'}[l.what]??l.what)+' '+(l.device??''))));
 $('rules').replaceChildren(...x.rules.map(r=>{const on=Object.values(r.state).some(s=>s?.s==='on');const d=el('div',when(r.def.when)+' → '+then(r.def.then),on?'off':'');return row(d)}));
 $('wishes').replaceChildren(...x.wishes.map(w=>row(w.scope==='all'?'全部':w.scope,say(w.value))));
 $('screens').replaceChildren(...x.devices.filter(d=>d.tags.includes('画面')).map(d=>{const s=el('div',undefined,'screen'),b=x.boards.find(b=>b.to==='#画面'||b.to===d.name);s.append(el('b',d.name+(d.linked?'':'（切れている）')),el('div',d.state?say(d.state):'—'));if(d.linked)for(const [k,v] of b?.list??[])s.append(el('div',k+'  '+v));return s}));if(!$('screens').children.length)$('screens').append(el('div','この場面に、画面のある端末はない','dim'));
 const off=x.devices.filter(d=>!d.online).length;$('count').textContent=x.devices.length+'台。'+(off?off+'台が黙っている':'全部、話している')+'。書いた行 '+x.written;
 $('devices').replaceChildren(...x.devices.map(d=>{const t=el('div');for(const g of d.tags)t.append(el('span',g,'tag'));return row(el('span',d.name,d.online?'':'off'),t,d.waiting?'許しを待っている':d.linked?'つないだまま':d.online?'ときどき':'黙っている')}));
 const all=['all',...new Set(x.devices.flatMap(d=>d.tags.map(t=>'#'+t))),...x.devices.map(d=>d.name)],key=all.join();
 if(key!==scopes){scopes=key;for(const s of document.querySelectorAll('select')){const v=s.value;s.replaceChildren(...all.map(a=>{const o=el('option',a==='all'?'全部':a);o.value=a;return o}));s.value=all.includes(v)?v:(all.includes('#画面')?'#画面':'all')}}}
$('f').onsubmit=async(e)=>{e.preventDefault();const f=e.target,scope=f.scope.value,r=await ask('wish',{scope,value:{[f.k.value]:f.v.value}});await new Promise(ok=>setTimeout(ok,700));const p=await ask('progress',{scope});$('said').textContent=r.of+'台のうち'+p.same+'台が、そうなった。'+(p.not.length?'まだ: '+p.not.join('、')+'。':'')+(r.clashes.length?' ほかのまとまりと食い違う: '+r.clashes.map(c=>c.device+' は '+c.wins+' が勝つ').join('、'):'');draw()};
$('c').onsubmit=async(e)=>{e.preventDefault();const f=e.target,r=await ask('command',{scope:f.scope.value,name:f.name.value});await new Promise(ok=>setTimeout(ok,700));const p=await ask('progress',{command:r.id});$('said').textContent=p.of+'台のうち'+p.done+'台が、済ませた。'+(p.not.length?'まだ: '+p.not.join('、'):'')};
$('t').textContent=decodeURIComponent(location.hash.slice(1))||'確かめ 20';draw();setInterval(draw,1000);
</script></html>`;
