// npm run demo:20 [home|field|mountain|shops|factory]   One of the five uses, quick (minutes become seconds), in a browser.
import { hub } from './hub.mjs';
const which = process.argv[2] ?? 'shops', port = Number(process.env.PORT ?? 8797);
const { mf, page, owner, post, link } = await hub(port);
const add = (name, tags = [], more = {}) => owner('add', { name, tags, ...more });
const rnd = (mid, w) => Math.round((mid + (Math.random() - 0.5) * w) * 10) / 10, every = (s, f) => setInterval(() => f().catch(() => {}), s * 1000);
let n = 0;
const SCENES = {
  home: ['ホーム', async () => {
    const [lamp1, lamp2, remote] = [await link((await add('居間の照明', ['照明', '居間'])).key), await link((await add('寝室の照明', ['照明', '寝室'])).key), await link((await add('リモコン', ['居間'])).key)];
    const button = await link((await add('ボタン', ['居間'])).key), door = await link((await add('玄関', [])).key), room = await link((await add('居間の温度計', ['センサー', '居間'], { silence: 8, routes: { temp: '居間の温度' } })).key);
    await owner('rule', { id: 'press', def: { when: { devices: 'ボタン', on: 'press' }, then: [{ wish: { power: 'on' }, to: '#照明' }] } });
    await owner('rule', { id: 'door', def: { when: { devices: '玄関', on: 'open' }, then: [{ notify: '玄関が開いた' }] } });
    await owner('rule', { id: 'cold', def: { when: { stores: ['居間の温度'], below: 16, back: 1, hold: 3 }, then: [{ command: 'heater-on', to: 'リモコン' }, { notify: '寒いので、暖房を入れた' }], after: [{ notify: '暖まった' }] } });
    await owner('rule', { id: 'morning', def: { when: { daily: (Date.now() / 1000 + 20) % 86400 }, then: [{ command: 'curtain', to: 'リモコン' }] } });
    every(1, async () => { n++; room.say({ rows: { temp: [rnd(n % 60 > 30 && n % 60 < 45 ? 14 : 20, 1)] } }); if (n % 25 === 0) door.say({ events: ['open'] }); if (n % 20 === 0) button.say({ events: ['press'] }); });
  }],
  field: ['農業（ハウス3棟）', async () => {
    const s = []; for (const h of [1, 2, 3]) { for (const k of [1, 2]) s.push([h, (await add(`${h}号-${k}`, [`${h}号`, 'センサー'], { silence: 10, routes: { temp: `${h}号の温度` } })).key]); await link((await add(`${h}号の換気扇`, [`${h}号`, '換気扇'])).key, { fan: 'off' });
      await owner('rule', { id: `hot${h}`, def: { when: { stores: [`${h}号の温度`], above: 32, back: 1, hold: 4, calm: 2 }, then: [{ wish: { fan: 'on' }, to: `#${h}号 #換気扇` }, { notify: `${h}号が暑い。換気扇を回した` }], after: [{ wish: { fan: 'off' }, to: `#${h}号 #換気扇` }, { notify: `${h}号は、治まった` }] } }); }
    await owner('rule', { id: 'gone', def: { when: { devices: '#センサー', on: 'silent,back' }, then: [{ notify: 'センサーが黙った' }], after: [{ notify: 'センサーが戻った' }] } });
    every(2, async () => { n++; for (const [i, [h, key]] of s.entries()) if (!(i === 3 && n % 30 > 12 && n % 30 < 22)) await post(key, { rows: { temp: [rnd(h === 1 && n % 24 > 8 && n % 24 < 16 ? 35 : 26, 2)] } }); });
  }],
  mountain: ['山（中継と、圏外）', async () => {
    const relay = await add('中継', []), names = ['沢', '尾根', '小屋']; for (const c of names) await add(c, ['子'], { routes: { rain: `${c}の雨量` } });
    every(10, async () => { const from = Object.fromEntries(names.map((c, k) => [c, { boot: 1, n: n * 10 + 1, rows: { ago: Array.from({ length: 10 }, (_, i) => 9 - i), rain: Array.from({ length: 10 }, () => rnd(3 + k, 4)) } }])); await post(relay.key, { from }); if (n % 3 === 1) await post(relay.key, { from }); n++; });
  }],
  shops: ['店舗（3店）', async () => {
    const f = []; for (const s of [1, 2, 3]) { for (const k of [1, 2]) f.push([s, k, await link((await add(`${s}号店 冷蔵庫${k}`, [`${s}号店`, '冷蔵庫'], { silence: 8, routes: { temp: `${s}号店 冷蔵庫${k}` } })).key)]); f.push([s, 0, await link((await add(`${s}号店 来客`, [`${s}号店`], { silence: 8, routes: { guests: `${s}号店の来客` } })).key)]); const key = (await add(`${s}号店 画面`, [`${s}号店`, '画面'])).key; if (s < 3) await link(key, { picture: 'spring' }); else setTimeout(() => link(key, { picture: 'spring' }), 60000); }
    await owner('board', { id: 'rank', def: { stores: [1, 2, 3].map((s) => `${s}号店の来客`), how: 'last', gap: 2, to: '#画面' } });
    await owner('rule', { id: 'warm', def: { when: { stores: [1, 2, 3].flatMap((s) => [1, 2].map((k) => `${s}号店 冷蔵庫${k}`)), above: 8, back: 1, hold: 5 }, then: [{ notify: '冷蔵庫が温かい' }], after: [{ notify: '冷えた' }] } });
    const guests = [0, 0, 0, 0]; every(1, async () => { n++; for (const [s, k, d] of f) d.say({ rows: k ? { temp: [rnd(s === 2 && k === 1 && n % 60 > 25 && n % 60 < 40 ? 11 : 4, 1)] } : { guests: [(guests[s] += Math.random() < 0.3 ? 1 : 0)] } }); });
  }],
  factory: ['工場（12台が、自分で加わる）', async () => {
    const j = await owner('joinkey', { many: 12, tags: ['機械'], silence: 6 }), m = []; for (let i = 1; i <= 12; i++) m.push(await link((await post(j.key, { chip: `aa:bb:${i}`, name: `機械${i}` })).key));
    await link((await add('作業場の表示', ['画面'])).key);
    await owner('board', { id: 'total', def: { stores: m.map((_, i) => `機械${i + 1}.made`), how: 'last', total: true, gap: 1, to: '作業場の表示' } });
    await owner('rule', { id: 'stop', def: { when: { devices: '#機械', on: 'silent,back' }, then: [{ notify: '機械が止まった' }], after: [{ notify: '機械が動いた' }] } });
    const made = m.map(() => 0); every(1, async () => { n++; m.forEach((d, i) => { if (i === 6 && n % 40 > 15 && n % 40 < 30) return; d.say({ rows: { made: [(made[i] += Math.random() < 0.5 ? 1 : 0)] } }); }); });
  }],
};
if (!SCENES[which]) { console.error(`one of: ${Object.keys(SCENES).join(', ')}`); await mf.dispose(); process.exit(1); }
const [title, play] = SCENES[which];
await play();
console.log(`\n${title}\nこのパソコンのブラウザで開く:  ${page}#${encodeURIComponent(title)}\n止めるときは Ctrl+C。何も外へ出ない。何も残らない。\n`);
if (process.env.DEMO_READY) process.send?.(page);
process.on('SIGINT', () => mf.dispose().finally(() => process.exit(0)));
process.on('SIGTERM', () => mf.dispose().finally(() => process.exit(0)));
