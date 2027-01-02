# 公開ページ

利用者に見せるページ。GitHub Pages に置く。文書（`docs/`）とは分けてあり、公開されるのは、組み立てたものだけ。

[English](README.md)

```sh
npm run site                    # 組み立てる → build/site/。index.html をブラウザーで開けば、見られる
node --test test/site.test.mjs  # 組み立てて、本物の Chrome で開いて、触って確かめる
```

英語が `/`、日本語が `/ja/`。

| もと | できるページ |
|---|---|
| `index.html`、`top.css`、`top.js` | はじめのページ。動く絵 |
| `overview.html`、`overview.css`、`overview.js` | ひと目でわかる HubShip。読み進めると、1枚の絵ができていく |
| `part-whole.html` | 「何がどこにあるか」の絵。上の2つのページに入る |
| `uses.html`、`uses.js` と、[使い道ごとに](../docs/guide/uses.ja.md)の表 | 使い道。**表を直せば、ページも変わる** |
| `uses-scenes.mjs`、`scenes.svg` | 使い道1つずつの絵と、「うれしいこと」。ためて見るだけで足りるものの印も、ここ。表と並びがずれると、組み立てが止まる |
| `guide.html` と、[ガイド](../docs/guide/README.ja.md) | ガイド。**文は、`docs/guide/` で直す**。並びと説明は、ガイドの入口の表から取る |
| `lang/en.mjs`、`lang/ja.mjs` | 上と下の帯など、組み立てで足す言葉。`ja.mjs` には、ページの英語から日本語への対応表もある |
| `figures.mjs`、`lang/figures.mjs` | ガイドの図。絵は `icons.svg` と `more-icons.svg` のものを使う |
| `logo.svg` | ロゴ。ファビコンと、バナーのもと |

## 言葉

- ページは、英語で書く。ほかの言葉は対応表だけで、ページの写しは作らない。**英語を直したら、`lang/ja.mjs` も直す。** もう使われていない行や、訳のない文があれば、組み立てが止まる。
- ガイドは、`x.md` が英語、`x.ja.md` が日本語。それぞれに書く。使い道のページの表は、2つの言葉で、行の数と並びをそろえる（違えば、組み立てが止まる）。
- **ガイドを直すときは、2つの言葉の両方を直す。** 新しいガイドは、`docs/guide/README.md` と `README.ja.md` の両方に行を足す（なければ、組み立てが止まる）。片方の言葉しかないガイドも、もう片方の入口に載せれば、あるほうのページへ案内する。
- 図の言葉は、`lang/figures.mjs`。その図の言葉が全部そろうと、英語の図ができる。
- 言葉 `xx` を足すときは、`lang/xx.mjs` を書いて、`build.mjs` の `LANGS` に足す。ガイドは、少なくとも `README.xx.md` と `uses.xx.md` が要る。その言葉の絵は、`名前.xx.png` と名付ける。

## 公開

`main` に push すると、[GitHub Actions](../.github/workflows/pages.yml) が組み立てて、置く。動くのは、`site/` か `docs/guide/` が変わったとき。Actions の画面から、手でも動かせる。リポジトリの Settings → Pages → Source は、「GitHub Actions」にしておく。

切れたリンクがあれば、組み立てが失敗で止まり、前のページが残る。

## 画像を作り直す

ロゴか、はじめのページの絵を変えたとき。Chrome が要る。

```sh
node site/build.mjs && node site/images.mjs && node site/build.mjs
```

`favicon.ico`、`apple-touch-icon.png`、`img/og.png`（リンクを貼ったときに出る絵）、`img/banner.png`（README の上の絵）ができる。日本語のものは、`og.ja.png` と `banner.ja.png`。

ガイドの図と、画面の写真は、`docs/guide/img/` にある。そのままの名前が英語、`.ja` の付いたものが日本語。

```sh
node site/figures.mjs       # 図を、全部作り直す。言葉が lang/figures.mjs に全部そろった図だけ、英語でもできる
```

画面の写真（`view`、`view-phone`、`told`、`devices`）は、見本のデータを入れた本物の管理画面を、`node site/shots.mjs` で写す（Chrome が要る）。管理画面を変えたら、撮り直す。`shop` は店の画面の見本で、前に写したもの。

## 書体

見出しは、[Zen Maru Gothic](https://github.com/googlefonts/zen-marugothic) の Black（[SIL Open Font License](font/OFL.txt)）。使う字だけに絞って、`font/` に入れてある。見出しに新しい字を使うと、組み立てのときに「not in the typeface」と出る。その字だけ別の書体で出るので、作り直す。

```sh
CHARS=site/font/chars.txt node site/build.mjs
uvx --from fonttools --with brotli pyftsubset ZenMaruGothic-Black.ttf --text-file=site/font/chars.txt \
  --unicodes=U+0020-007E,U+3000-30FF --layout-features=kern,palt --flavor=woff2 --output-file=site/font/zenmaru-black.woff2
```

## 約束

- 外の書体、ライブラリ、解析の道具を読みこまない。見た人のことを、どこにも送らない。
- **[コンセプト](../docs/concept.ja.md)の順で書く。** 「自分の Cloudflare に置いて使う、自分専用のしくみ」を、はじめに。使い方は、集める、活用する、自動で動かす、操作する、管理する、の順。集めて、見るだけで足りる使い方が多いので、決まりと、動かすことは「ほしければ足す」と書く。
- はじめのページには、何ができるかを書く。やり方は、ガイドに。
- ほかのサイトへのリンクは、別のウインドウで開き、小さな矢印の印が付く（どちらも、組み立てるときに付く）。
- ガイドの見出しには、全部番号を付ける。`## 4.`、その下は `### 4-1.`。一覧（`README`）と最初のページ（`before`）には付けない。
- 英語と日本語は、いっしょに直す。`node --test test/pairs.test.mjs` が、章、表の行、図、ページどうしのリンク、プログラムを比べて、片方だけのものを見つける（1秒で終わる）。文の中身までは比べない。
- 絵の中の数は見本で、機器にはつながっていない。そう書いておく。
