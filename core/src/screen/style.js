// The look of the console. Colours, round headings and drawings are those of the public pages (site/style.css).
export const APP_CSS = `@font-face { font-family: 'Zen Maru Black'; src: url(font) format('woff2'); font-weight: 900; font-display: swap; }
:root { color-scheme: light dark; --head: 'Zen Maru Black', 'Hiragino Maru Gothic ProN', system-ui, sans-serif; font-family: 'Hiragino Sans', 'Noto Sans JP', 'Noto Sans CJK JP', 'Yu Gothic', Meiryo, system-ui, sans-serif; line-height: 1.65;
  --bg: #eef6fa; --card: #fff; --field: #f6f9fb; --ink: #20242c; --soft: #59626e; --line: #dbe3e9; --main: #f7694a; --hover: #ff8468; --on: #20242c; --link: #0b6187; --here: #d8f1fa; --good: #1f7a3d; --bad: #b92c13; --badbg: #ffe9e3; --chip: #e3f1f8; --shade: 0 1px 2px #20242c0d, 0 6px 20px #20242c0f;
  --s0: #257de0; --s1: #f47230; --s2: #00b894; --s3: #f2a600; }
@media (prefers-color-scheme: dark) { :root { --bg: #14181d; --card: #1e242b; --field: #161b21; --ink: #e8ebef; --soft: #a2abb6; --line: #343c46; --main: #f7694a; --hover: #ff8468; --link: #7cc8ec; --here: #23485a; --good: #56c878; --bad: #ff8a72; --badbg: #40231d; --k: #cdd4dc; --f: #5b6775; --chip: #28394a; --shade: none; --s0: #338ced; --s1: #e76624; --s2: #00a888; --s3: #d28e05; } }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--ink); min-height: 100vh; }
.sprite { position: absolute; } .k { stroke: var(--k, #20242c); } .f { fill: var(--f, #20242c); }
:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }

/* the bar at the top */
header { background: var(--card); position: sticky; top: 0; z-index: 4; box-shadow: 0 1px 0 var(--line); }
header .in { max-width: 74rem; margin: 0 auto; padding: 0 1rem; display: flex; align-items: center; gap: .5rem 1.25rem; }
main { max-width: 74rem; margin: 0 auto; padding: 1.5rem 1rem 5rem; }
.brand { display: flex; align-items: center; gap: .6rem; min-height: 3.75rem; color: inherit; text-decoration: none; font: 900 1.3rem/1.2 var(--head); min-width: 0; }
.brand span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 15rem; } .brand .own { font-size: 1.15rem; }
.brand img, .brand svg { width: 2.1rem; height: 2.1rem; border-radius: .5rem; flex: none; object-fit: cover; }
nav { position: relative; display: flex; gap: .15rem; overflow-x: auto; scrollbar-width: none; margin-left: auto; align-items: center; padding: .4rem 0; }
nav a { display: inline-flex; align-items: center; gap: .4rem; min-height: 2.75rem; padding: 0 .8rem; border-radius: 1.4rem; white-space: nowrap; color: inherit; text-decoration: none; font-weight: 600; font-size: .92rem; }
nav a svg { width: 1.25rem; height: 1.25rem; flex: none; }
nav a:hover { background: var(--field); } nav a.here { background: var(--here); }
@media (max-width: 71rem) { header .in { flex-wrap: wrap; gap: 0; } .brand { min-height: 3.1rem; padding-top: .3rem; } nav { margin: 0 -1rem; padding: .2rem 1rem .5rem; flex: 1 0 calc(100% + 2rem); } nav a { min-height: 2.5rem; } }

/* the head of a page */
.head { display: flex; align-items: center; gap: .9rem; margin: 0 0 1.25rem; }
.head svg { width: 3.1rem; height: 3.1rem; flex: none; } .head h1 { margin: 0; font-size: 1.6rem; } .head .crumb { font-size: .88rem; display: block; } .head .dot { margin-right: .5rem; vertical-align: .15em; } .head p { margin: .1rem 0 0; color: var(--soft); font-size: .92rem; }
h1, h2, h3 { text-wrap: balance; } h1, h2 { font-family: var(--head); font-weight: 900; line-height: 1.35; }
.own { font-family: inherit; font-weight: 700; }
h1 { font-size: 1.5rem; margin: .25rem 0 1.1rem; }
h2 { font-size: 1.12rem; margin: 0 0 .6rem; }
h3 { font-size: .92rem; margin: 1.1rem 0 .25rem; color: var(--soft); }
main > h2 { font-size: 1.25rem; margin: 2rem 0 .8rem; }

/* the top of the dashboard */
.band { --b: #ffd23f; --h: #f4bd1c; --t: #20242c; background: var(--b); color: var(--t); overflow: hidden; }
.band { --k: #20242c; --f: #20242c; } .band.night .scene { --k: #fff; }
.band.sky { --b: #a9def2; --h: #6fbfe0; } .band.leaf { --b: #c3e6b5; --h: #8fca83; } .band.rose { --b: #ffcdbd; --h: #f5a58d; } .band.night { --b: #22354f; --h: #16263c; --t: #fff; }
.band .in { max-width: 74rem; margin: 0 auto; padding: 1.75rem 1rem 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1rem 2rem; align-items: end; }
.band h1 { font-size: clamp(1.7rem, 4.5vw, 2.7rem); margin: 0; overflow-wrap: anywhere; } .band .day { font-weight: 600; margin: 0 0 .3rem; }
.band .words { padding-bottom: 1.75rem; } .band .scene { width: min(29rem, 40vw); } .scene svg { width: 100%; height: auto; display: block; overflow: visible; } .hill { fill: var(--h, #f4bd1c); }
.stats { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: 1.1rem; }
.stats a { display: inline-flex; align-items: center; gap: .5rem; background: #fff; color: #20242c; border-radius: 1.5rem; min-height: 2.75rem; padding: .25rem 1.1rem .25rem .8rem; text-decoration: none; font-weight: 600; font-size: .92rem; } .stats a:hover { background: #fffbe9; }
.stats svg { width: 1.5rem; height: 1.5rem; } .stats b { font: 900 1.25rem/1 var(--head); }
.stats a.going { background: var(--bad); color: #fff; } .stats a.going { background: #b92c13; }
.band.photo { position: relative; background: #20242c; --t: #fff; } .band.photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; } .band.photo::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, #10141acc, #10141a55 60%, #10141a22); }
.band.photo .in { position: relative; z-index: 1; min-height: 15rem; grid-template-columns: 1fr; text-shadow: 0 1px 6px #0008; } .band.photo .stats { text-shadow: none; }
@media (max-width: 44rem) { .stats { gap: .4rem; } .stats a { font-size: .84rem; gap: .35rem; min-height: 2.5rem; padding: .2rem .8rem .2rem .55rem; } .stats svg { width: 1.3rem; height: 1.3rem; } .band .in { grid-template-columns: 1fr; gap: 0; padding-top: 1.25rem; } .band .words { padding-bottom: .5rem; } .band .scene { width: 100%; max-width: 23rem; justify-self: end; margin-top: -.5rem; } .band.photo .words { padding-bottom: 1.25rem; } .band.photo .in { min-height: 12rem; } }

/* what there is now */
.now { margin-bottom: 1rem; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16.5rem), 1fr)); gap: 1rem; }
.now a, .welcome { background: var(--card); border-radius: 1.25rem; padding: 1.1rem 1.2rem; box-shadow: var(--shade); color: inherit; text-decoration: none; display: block; }
.now a:hover { outline: 3px solid var(--here); } .now a * { pointer-events: none; }
.now .who { display: flex; align-items: center; gap: .3rem; font-weight: 700; } .now .who .soft { margin-left: auto; font-weight: 400; font-size: .8rem; white-space: nowrap; } .now .who span:first-of-type { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.now .values { display: flex; flex-wrap: wrap; gap: .5rem 1.4rem; margin-top: .6rem; } .now .values > span { display: flex; align-items: center; gap: .55rem; }
.now svg { width: 2.2rem; height: 2.2rem; flex: none; } .now .values small { display: block; color: var(--soft); font-size: .78rem; line-height: 1.3; } .now .values b { font: 900 1.55rem/1.15 var(--head); font-variant-numeric: tabular-nums; } .now .values b i { font: 600 .9rem var(--head); margin-left: .15rem; } .now .values b.long { font: 700 1rem/1.3 inherit; }
.graphs { margin-bottom: 1rem; align-items: start; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 30rem), 1fr)); gap: 1rem; } .graphs > section { margin: 0; } .graphs > .add:nth-child(odd) { grid-column: 1 / -1; }
.welcome { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1.5rem; align-items: center; padding: 1.75rem; } .welcome > svg { width: 7rem; height: 7rem; } @media (max-width: 40rem) { .welcome { grid-template-columns: 1fr; gap: .5rem; } .welcome > svg { width: 4.5rem; height: 4.5rem; } }

/* cards */
section { background: var(--card); border-radius: 1.25rem; padding: 1.25rem 1.35rem; margin: 0 0 1rem; box-shadow: var(--shade); min-width: 0; }
section > :first-child { margin-top: 0; } section > :last-child, section > div:last-child > :last-child { margin-bottom: 0; }
section.alert { margin-bottom: 1.5rem; background: var(--badbg); box-shadow: inset 0 0 0 2px var(--bad); }
section.once { box-shadow: inset 0 0 0 3px #ffd23f; } section.once pre { flex: 1 1 16rem; margin: 0; }
a { color: var(--link); text-underline-offset: .2em; }
button, a.button { font: inherit; font-weight: 600; padding: .4rem 1.2rem; border-radius: 1.5rem; border: 0; box-shadow: inset 0 0 0 1.5px var(--line); background: var(--card); color: inherit; cursor: pointer; min-height: 2.75rem; text-decoration: none; display: inline-flex; align-items: center; gap: .4rem; }
button:hover, a.button:hover { background: var(--here); }
button.main, a.button.main { background: var(--main); color: var(--on); box-shadow: none; font-weight: 700; } button.main:hover, a.button.main:hover { background: var(--hover); }
button.small { min-height: 2.1rem; padding: .1rem .85rem; font-size: .85rem; }
button:disabled { opacity: .45; cursor: default; }
input, select, textarea { font: inherit; padding: .5rem .7rem; border-radius: .7rem; border: 1.5px solid var(--line); background: var(--field); color: inherit; min-width: 0; min-height: 2.75rem; }
input:focus, select:focus, textarea:focus { outline: 3px solid var(--here); border-color: var(--link); outline-offset: 0; }
input[type=checkbox], input[type=radio] { width: 1.25rem; height: 1.25rem; min-height: 0; accent-color: var(--link); flex: none; }
input[type=file] { padding: .35rem .5rem; } ::file-selector-button { font: inherit; font-weight: 600; border: 0; border-radius: 1rem; padding: .25rem .9rem; margin-right: .6rem; background: var(--here); color: var(--ink); cursor: pointer; }
textarea { width: 100%; font-family: ui-monospace, monospace; font-size: .85rem; }
.row { display: flex; flex-wrap: wrap; gap: .6rem; align-items: end; margin: .6rem 0; }
label.field { display: flex; flex-direction: column; gap: .15rem; font-size: .82rem; color: var(--soft); flex: 1 1 9rem; }
label.field { max-width: 26rem; } @media (max-width: 44rem) { label.field { max-width: none; } }
label.field > input, label.field > select { color: var(--ink); font-size: 1rem; width: 100%; }
label.tick { display: flex; gap: .5rem; align-items: center; min-height: 2.75rem; cursor: pointer; }
.switch input { appearance: none; width: 2.9rem; height: 1.7rem; border: 0; border-radius: 1rem; background: #aab3bd; position: relative; cursor: pointer; transition: background .15s; padding: 0; } .switch input::after { content: ''; position: absolute; top: .2rem; left: .2rem; width: 1.3rem; height: 1.3rem; border-radius: 50%; background: #fff; transition: left .15s; } .switch input:checked { background: #2fa553; } .switch input:checked::after { left: 1.4rem; }
.row:has(> :first-child:not(.field)):not(:has(> .field)) { align-items: center; } .row > button.small { margin-bottom: .32rem; } .row:not(:has(> .field)) > button.small { margin-bottom: 0; }
p { margin: .25rem 0 .5rem; }
p.note, .soft { color: var(--soft); font-size: .89rem; }
p.bad, .bad { color: var(--bad); }
p.good, .good { color: var(--good); }
#said { position: fixed; left: 0; right: 0; bottom: 1.25rem; z-index: 5; display: flex; justify-content: center; pointer-events: none; padding: 0 1rem; }
#said p { background: #20242c; color: #fff; border-radius: 1.5rem; padding: .7rem 1.5rem; margin: 0; box-shadow: 0 4px 20px #0005; max-width: 40rem; font-weight: 600; } #said p.bad { background: #b92c13; border-radius: 1rem; }
table { border-collapse: collapse; width: 100%; font-size: .94rem; }
td, th { text-align: left; padding: .65rem .8rem .65rem 0; border-bottom: 1px solid var(--line); vertical-align: top; }
th { color: var(--soft); font-size: .82rem; font-weight: 600; padding-top: .1rem; white-space: nowrap; } .logs td:is(:first-child, :nth-child(7):not(:empty)) { min-width: 11rem; } .logs td:is(:nth-child(5), :nth-child(8)) { white-space: nowrap; } tbody tr:last-child td { border-bottom: 0; padding-bottom: .2rem; }
table:not(:has(thead)) td:first-child { width: 14rem; }
button.cell { min-height: 1.9rem; padding: 0 .6rem; margin: -.15rem -.6rem; border-radius: .5rem; box-shadow: none; background: var(--field); font-weight: 400; text-decoration: underline dotted; text-underline-offset: .25em; } tr.edit td { background: var(--field); border-radius: .7rem; padding: .3rem .9rem; }
td.long { word-break: break-word; color: var(--soft); }
td.end { text-align: right; padding-right: 0; white-space: nowrap; }
td a { font-weight: 600; } td time { white-space: nowrap; } td:first-child:has(> time:only-child) { width: 1%; padding-right: 1.75rem; } td input { width: 100%; } td { white-space: normal; } td button { white-space: nowrap; }
.scroll { overflow-x: auto; }
.sheet { max-height: 30rem; overflow: auto; } .sheet th { position: sticky; top: 0; background: var(--card); vertical-align: bottom; } .sheet th:not(:first-child), .sheet td:not(:first-child) { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; padding: .4rem 0 .4rem 1rem; } .sheet td:first-child { white-space: nowrap; padding: .4rem .5rem .4rem 0; } .sheet tr:last-child td { position: sticky; bottom: 0; background: var(--card); border-bottom: 0; border-top: 2px solid var(--line); font-weight: 700; }
pre { white-space: pre-wrap; word-break: break-all; font-size: .85rem; padding: .7rem .9rem; border-radius: .7rem; background: var(--field); border: 1.5px solid var(--line); margin: .25rem 0; }
.chip { display: inline-block; background: var(--chip); border-radius: 1rem; padding: .1rem .75rem; font-size: .82rem; margin: 0 .25rem .15rem 0; border: 0; box-shadow: none; min-height: 0; color: inherit; font-weight: 500; }
button.chip, a.chip { cursor: pointer; padding: .35rem 1rem; margin: 0; text-decoration: none; color: inherit; font-weight: 600; }
.chip.here, .chip[aria-pressed=true] { background: var(--ink); color: var(--card); }
.chips { display: flex; flex-wrap: wrap; gap: .4rem; margin: .25rem 0; }
.person { border-top: 1px solid var(--line); padding: .6rem 0; }
.door { padding-top: 4rem; max-width: 30rem; text-align: center; } .door .brand { justify-content: center; flex-direction: column; font-size: 1.7rem; margin-bottom: 1.25rem; } .door .brand img, .door .brand svg { width: 5rem; height: 5rem; border-radius: 1.2rem; } .door .brand span { max-width: 100%; white-space: normal; } .door button { min-width: 14rem; justify-content: center; margin-top: .75rem; }
.dot { display: inline-block; width: .65rem; height: .65rem; border-radius: 50%; background: #aab3bd; margin-right: .45rem; flex: none; }
.dot.talking { background: #2fa553; box-shadow: 0 0 0 3px #2fa55333; }
section:has(> details:only-child) { padding: .7rem 1.35rem; margin-bottom: .7rem; } section > details:only-child[open] { padding-bottom: .5rem; }
details > summary { cursor: pointer; font-weight: 700; padding: .3rem 0; } summary::marker { color: var(--main); }
details + details { margin-top: .5rem; } section > div + details { margin-top: 1rem; } details[open] > summary { margin-bottom: .5rem; }
.row > pre { flex: 1 1 16rem; margin: 0; } .row > h2 { flex: 1 1 auto; margin: 0; align-self: center; } meter { width: 100%; min-width: 6rem; height: .8rem; } ::-webkit-meter-bar { background: var(--line); border: 0; border-radius: .4rem; height: .6rem; } ::-webkit-meter-optimum-value { background: #2fa553; border-radius: .4rem; } ::-webkit-meter-suboptimum-value { background: #f2a600; border-radius: .4rem; }

/* what can be moved */
.movers { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16.5rem), 1fr)); gap: 1rem; margin-bottom: 1rem; } main > .movers > section { margin: 0; }
.mover { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .2rem .8rem; align-items: center; } .mover > b { overflow-wrap: anywhere; } .mover > .wide { grid-column: 1 / -1; } .mover > .soft { grid-column: 1 / -1; } .mover > .soft:empty { display: none; } .mover > button.main { grid-column: 1 / -1; justify-self: start; } .mover input[type=range] { width: 100%; padding: 0; min-height: 2.75rem; background: none; border: 0; accent-color: var(--link); } .mover .slide { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .8rem; align-items: center; } .mover output { font: 900 1.3rem/1 var(--head); min-width: 3.5rem; text-align: right; }
.mover + .mover { border-top: 1px solid var(--line); padding-top: .6rem; margin-top: .4rem; }

/* graphs */
.figure { position: relative; } .plot { margin: 0 0 1rem; } .plot:last-child { margin-bottom: 0; } .plot h3 { display: flex; align-items: baseline; gap: .4rem; margin-top: .5rem; } .plot h3 .now { all: unset; margin-left: auto; font: 900 1.5rem/1 var(--head); color: var(--ink); }
svg.graph { width: 100%; height: auto; display: block; touch-action: pan-y; }
svg.graph text { font-size: 11px; fill: var(--soft); font-variant-numeric: tabular-nums; } svg.graph .grid { stroke: var(--line); } svg.graph .hair { stroke: var(--soft); }
.line { fill: none; stroke: var(--c); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; } .line.thin { stroke-width: 1.5; } .mark { fill: var(--link); opacity: .18; } .traces svg.graph { cursor: crosshair; user-select: none; } .span { fill: var(--c); opacity: .14; } .end-dot { fill: var(--c); stroke: var(--card); stroke-width: 2; }
.s0 { --c: var(--s0); } .s1 { --c: var(--s1); } .s2 { --c: var(--s2); } .s3 { --c: var(--s3); } .other { --c: var(--soft); }
.key { display: inline-block; width: .9rem; height: 4px; border-radius: 2px; background: var(--c); margin-right: .35rem; vertical-align: middle; }
.legend { display: flex; flex-wrap: wrap; gap: .25rem 1rem; font-size: .88rem; margin: .5rem 0 0; }
.tip { position: absolute; top: 0; background: var(--card); border-radius: .7rem; padding: .45rem .75rem; font-size: .85rem; pointer-events: none; max-width: 16rem; box-shadow: 0 0 0 1px var(--line), 0 4px 16px #0003; z-index: 1; }

/* choosing the look */
.swatches { display: flex; flex-wrap: wrap; gap: .6rem; margin: .5rem 0; } .swatches button { width: 4.6rem; height: 3rem; padding: 0; border-radius: .9rem; background: linear-gradient(var(--b) 62%, var(--h) 62%); overflow: hidden; } .swatches button img { width: 100%; height: 100%; object-fit: cover; }
.swatches button[aria-pressed=true] { box-shadow: 0 0 0 3px var(--card), 0 0 0 6px var(--ink); }
.swatches .sun { --b: #ffd23f; --h: #f4bd1c; } .swatches .sky { --b: #a9def2; --h: #6fbfe0; } .swatches .leaf { --b: #c3e6b5; --h: #8fca83; } .swatches .rose { --b: #ffcdbd; --h: #f5a58d; } .swatches .night { --b: #22354f; --h: #16263c; }
.iconNow > * { display: block; width: 3.6rem; height: 3.6rem; border-radius: .9rem; object-fit: cover; }
`;
