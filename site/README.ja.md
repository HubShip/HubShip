# 公開ページ

利用者に見せるページ。GitHub Pages に置く。文書（`docs/`）とは分けてあり、公開されるのは、組み立てたものだけ。

```sh
npm run site                    # 組み立てる → build/site/。index.html をブラウザーで開けば、見られる
node --test test/site.test.mjs  # 組み立てて、本物の Chrome で開いて、触って確かめる
```

| もと | できるページ |
|---|---|
| `index.html`、`top.css`、`top.js` | はじめのページ。動く絵 |
| `en.mjs` | はじめのページの英語版（`en/`）の言葉。`index.html` と `top.js` の文を置きかえる。**日本語を直したら、ここも直す**（足りなければ、組み立てが止まる） |
| `uses.html` と、[使い道ごとに](../docs/guide/uses.ja.md)の表 | 使い道。**表を直せば、ページも変わる** |
| `guide.html`、`guide-index.html` と、[ガイド](../docs/guide/README.ja.md) | ガイド。**文は、`docs/guide/` で直す**。並びと説明は、ガイドの入口の表から取る |
| `figures.mjs` | ガイドの図。絵は `icons.svg` のものを使う |
| `logo.svg` | ロゴ。ファビコンと、バナーのもと |

## 公開

`main` に push すると、[GitHub Actions](../.github/workflows/pages.yml) が組み立てて、置く。動くのは、`site/` か `docs/guide/` が変わったとき。Actions の画面から、手でも動かせる。リポジトリの Settings → Pages → Source は、「GitHub Actions」にしておく。

切れたリンクがあれば、組み立てが失敗で止まり、前のページが残る。

## 画像を作り直す

ロゴか、はじめのページの絵を変えたとき。Chrome が要る。

```sh
node site/build.mjs && node site/images.mjs && node site/build.mjs
```

`favicon.ico`、`apple-touch-icon.png`、`img/og.png`（リンクを貼ったときに出る絵）、`img/banner.png`（README の上の絵）ができる。

ガイドの図と、画面の写真は、`docs/guide/img/` にある。

```sh
node site/figures.mjs    # 図（fig-*.svg）を、全部作り直す。文を変えたら、図の中の字も見る
SHOTS=docs/guide/img node --test --test-concurrency=1 test/tutorials.test.mjs   # 手順の画面（try-*.png）。手順を最後までたどりながら写す
node tools/shots.mjs     # はじめのページにも使う、画面の写真。後ろに en と付けると、英語版のもの（site/img/en-*.png）
```

## 書体

見出しは、[Zen Maru Gothic](https://github.com/googlefonts/zen-marugothic) の Black（[SIL Open Font License](font/OFL.txt)）。使う字だけに絞って、`font/` に入れてある。見出しに新しい字を使うと、組み立てのときに「書体にない字」と出る。その字だけ別の書体で出るので、作り直す。

```sh
CHARS=site/font/chars.txt node site/build.mjs
uvx --from fonttools --with brotli pyftsubset ZenMaruGothic-Black.ttf --text-file=site/font/chars.txt \
  --unicodes=U+0020-007E,U+3000-30FF --layout-features=kern,palt --flavor=woff2 --output-file=site/font/zenmaru-black.woff2
```

## 約束

- 外の書体、ライブラリ、解析の道具を読みこまない。見た人のことを、どこにも送らない。
- はじめのページには、何ができるかを書く。やり方は、ガイドに。
- 絵の中の数は見本で、機器にはつながっていない。そう書いておく。
