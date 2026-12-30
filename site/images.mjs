// 画像を作る。node site/images.mjs（Chrome と、先に node site/build.mjs が要る）
//   favicon.ico, apple-touch-icon.png  … logo.svg から
//   img/og.png      1200×630  リンクを貼ったときに出る絵（og.ja.png は日本語）
//   img/banner.png  1600×500  README の上の絵（banner.ja.png は日本語）
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, '../build/site');
const logo = readFileSync(join(here, 'logo.svg'), 'utf8');
const b = await chromium.launch({ channel: 'chrome' });
try {
  const icon = async (n, square) => {
    const p = await b.newPage({ viewport: { width: n, height: n } });
    await p.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${square ? logo.replace('rx="15"', '') : logo}`);
    const png = await p.screenshot({ omitBackground: true }); await p.close(); return png;
  };
  writeFileSync(join(here, 'apple-touch-icon.png'), await icon(180, true));   // 角は、iPhone の側が丸める
  const pngs = [[16, await icon(16)], [32, await icon(32)], [48, await icon(48)]];
  const h = Buffer.alloc(6 + 16 * pngs.length); h.writeUInt16LE(1, 2); h.writeUInt16LE(pngs.length, 4); let at = h.length;
  pngs.forEach(([n, d], i) => { const o = 6 + 16 * i; h[o] = n; h[o + 1] = n; h.writeUInt16LE(1, o + 4); h.writeUInt16LE(32, o + 6); h.writeUInt32LE(d.length, o + 8); h.writeUInt32LE(at, o + 12); at += d.length; });
  writeFileSync(join(here, 'favicon.ico'), Buffer.concat([h, ...pngs.map(x => x[1])]));

  for (const [dir, ext, line, about] of [['', '', 'Far-off places, close at hand.', 'A system of your own, in your own Cloudflare account'], ['ja/', '.ja', '離れた所の様子が、手元に集まる。', '自分の Cloudflare に置いて使う、自分専用のしくみ']]) {
  const p = await b.newPage({ reducedMotion: 'reduce' });
  await p.goto(pathToFileURL(join(out, dir, 'index.html')).href); await p.evaluate(() => document.fonts.ready);
  const shot = async (w, hgt, file, css) => {
    await p.setViewportSize({ width: w, height: hgt });
    await p.evaluate(({ css, logo, line, about }) => {
      document.body.innerHTML = document.body.innerHTML.includes('id="card"') ? document.body.innerHTML : `<div id="card">${document.getElementById('scene').outerHTML}<div id="t"><p id="l">${logo}HubShip</p><p id="c">${line}</p><p id="d">${about}</p></div></div>`;
      let s = document.getElementById('cardcss'); if (!s) { s = document.createElement('style'); s.id = 'cardcss'; document.head.append(s); } s.textContent = css;
    }, { css: `#card{position:fixed;inset:0;overflow:hidden;--k1:#6cc3ea;--k2:#dff4fb;--n:0}#card>svg{position:absolute;left:0;width:100%;transform:none!important}#t{position:absolute;color:#20242c}#t p{margin:0;max-width:none;line-height:1.2;white-space:nowrap}#l{display:flex;align-items:center;font-family:var(--head)}#c{font-family:var(--head)}#d{font-weight:700}` + css, logo, line, about });
    await p.waitForTimeout(300); await p.screenshot({ path: join(here, 'img', file.replace('.png', `${ext}.png`)) });
  };
  await shot(1200, 630, 'og.png', '#card>svg{bottom:-20px;height:675px}#t{left:64px;top:46px}#l{font-size:104px;gap:22px}#l svg{width:112px}#c{font-size:46px;margin-top:20px!important}#d{font-size:26px;margin-top:10px!important}#sun{transform:translate(1050px,120px)}');
  await shot(1600, 500, 'banner.png', '#card>svg{bottom:-60px;height:900px}#t{left:72px;right:72px;top:34px;display:flex;align-items:center;justify-content:space-between}#l{font-size:92px;gap:20px}#l svg{width:98px}#c{font-size:46px}#d{display:none}#card .cloud,#card #sun,#card #visits,#card g:has(>#visits){display:none}');
  await p.close();
  }
} finally { await b.close(); }
