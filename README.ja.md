# HubShip

[![HubShip。山のふもとの、ビニールハウスと家と店の絵](site/img/banner.ja.png)](https://hubship.github.io/hubship/ja/)

はじめての人は、**[HubShip の紹介ページ](https://hubship.github.io/hubship/ja/)** へ。

[English](README.md)

**物と物をつなぐ、自分専用のハブ。**
何をつなぎ、どう判定し、何を動かすかは、自分で決める。

自分の Cloudflare に置いて使う完成品と、似たものを自作する人のための教材。考え方は [コンセプト](docs/concept.ja.md) に、1ページでまとめた。

名前は、hub（ハブ）＋ ownership（自分のものであること）の -ship。配る場所は、GitHub Pages。

## いまの状態

- **コンセプト、使い道の範囲、土台の形（1つの場所に、1つの Object）が決まった。** **いまは、要件を決めている段階。** [仕様の案](docs/spec.ja.md)は、作れそうな形を1つ書いてみたもの。まだ配っていない。
- いまある本体は、この形で作れそうかを確かめるためのもの。製品の実装でも、試作でもない。何を入れるかは、まだ決めていない。仕様の案のとおりに動く: 端末との通、値の記録、まとめて動かす、Workflow、端末の画面に見せる、知らせ、招いた人、書き出しと戻し、署名つきの更新、画面（日本語と英語）。
- 端末の側のライブラリが3つある（JavaScript、Arduino、Python。どれも、ほかのライブラリを使わない）。
- どれも、代表の使い道5つ（ホーム、農業、山、店舗、工場）で確かめている。どうしてこの形にしたかは、[本設計の材料](docs/design-options.ja.md)。
- 確かめ 01〜37 の結果は[一覧](docs/research/README.ja.md)に、足りないものと、まだ見ていないことは[ギャップの整理](docs/research/gaps.ja.md)にある。

## 手元で触ってみる

Cloudflare のアカウントは使わない。何も外へ出ない。

```sh
npm install
npm run demo
```

- 表示されたリンクを、このパソコンのブラウザで開く。はじめの1回は、パスキーを作るリンクが出る。
- 「端末」のタブで端末を足すと、アドレスが1回だけ表示される。それを、端末のまねをするプログラムに渡す。

```sh
node tools/device.mjs ws://localhost:8787/<表示された鍵>     # つないだままの端末
node tools/device.mjs http://localhost:8787/<表示された鍵>   # ときどき送るだけの端末
```

- プログラムの側で `p` と Enter を押すと、ボタンを押したことになる。`o` と Enter で、ドアが開く、閉まる。
- 「動かす」のタブから、こうあってほしい状態（名前 `led`、値 `on`）や、指示（`beep`）を送ると、プログラムの側に届く。
- やり直すときは `npm run demo -- --new`。データは `.demo/` にある。
- 画面は、`npm test` の中で、本物の Chrome で動かしている（Chrome がなければ、その分だけ飛ばす）。

## 文書

上から順に、大もとになる。**食い違ったら、上に合わせる。** 上のほうがおかしいと思ったら、上から直す。

| 段 | 文書 | 中身 |
|---|---|---|
| 1. 考え方（決まったこと） | [コンセプト](docs/concept.ja.md) | 何のためのものか。守るもの。提供するもの、しないもの |
| 2. 範囲（決まったこと） | [ユースケースと範囲](docs/use-cases.ja.md) | できること、代表の使い道5つ、対象の外、標準と拡張 |
| 3. 作り（決まったこと） | [あるべき姿](docs/vision.ja.md) | 形、使う相手、費用、守ること、言葉、進め方。決めていないこと |
| 4. 案 | [仕様の案](docs/spec.ja.md) | 端末との通、動かす、Workflow、人と鍵、API、守り。はじめに、上の文書との対応表。決めてほしいことは、19章 |
| 材料 | [ユースケースの材料](docs/use-case-options.ja.md)、[作り方の案](docs/vision-options.ja.md)、[本設計の材料](docs/design-options.ja.md) | 2、3、4段めを決めるときの材料。まだ決めていない案と、試した作り方の比べ |
| 記録 | [調査メモと確かめの一覧](docs/research/README.ja.md) | 調べたこと、動かして見たこと（確かめ 01〜37）。足りないものは、[ギャップの整理](docs/research/gaps.ja.md) |

見せるページ（紹介、使い道、ガイドの読みやすい形）は、[site/](site/README.ja.md) で組み立てて、GitHub Pages に置く。

1〜4の段の文書と、ガイドには、英語もある（`x.md` が英語、`x.ja.md` が日本語）。材料と記録は、日本語だけ。

ガイドは、上の段とは別に、読む人ごとに書いてある（下書き。できあがった姿で書き、決まっていない所は【未定】）。

| 読む人 | 入口 |
|---|---|
| 全部の入口 | [ガイドの入口](docs/guide/README.ja.md) |
| 使う前の人 | [HubShip で、できること](docs/guide/before.ja.md)、[使い道ごとに: できることと、要る小さな機器](docs/guide/uses.ja.md)、[したいことから、要るものを引く](docs/guide/needs.ja.md) |
| 使う人 | [手元で、全部を触ってみる](docs/guide/try.ja.md)、[作ってみる](docs/guide/README.ja.md#作ってみる目的ごとのチュートリアル)、[はじめから終わりまで](docs/guide/tour.ja.md)、[はじめての HubShip](docs/guide/start.ja.md)、[運用する](docs/guide/operate.ja.md) |
| 招かれた人 | [招かれた人へ](docs/guide/invited.ja.md) |
| クライアントを作る人 | [端末の側](docs/guide/client-device.ja.md)、[アプリの側](docs/guide/client-app.ja.md) |
| しくみを知りたい人 | [裏側は、どう動いているのか](docs/guide/how-it-works.ja.md) |
| 似たものを作る人 | [同じようなサービスを、新しく作る](docs/guide/build-your-own.ja.md)、[Cloudflare の部品を、足すとき](docs/guide/cloudflare-parts.ja.md) |

## フォルダ

| フォルダ | 中身 |
|---|---|
| `docs/` | 上の文書 |
| `core/` | 本体。Cloudflare に置くもの。ほかの人のライブラリは、入っていない |
| `owner/` | 持ち主の側に置くもの。置く、更新する、戻す、消す。本体のソースは、ここに置かない |
| `release/` | 配る側の道具。版を組み立てる、一覧に署名する |
| `clients/` | 端末の側のライブラリ。`js/`、`python/`。Arduino は、別のリポジトリ [hubship-arduino](https://github.com/hubship/hubship-arduino) |
| `samples/` | 使う人の側のプログラムの見本。`called/` は、Workflow から呼ばれる側 |
| `test/` | 手元で通す確かめ。`npm test`（Cloudflare のアカウントは使わない）。`test/stage.mjs` は、ライブラリの確かめが相手にする本体を起動する |
| `tools/` | 手元で触るためのもの。デモと、端末のまねをするプログラム |
| `site/` | [公開ページ](site/README.ja.md)。英語が `/`、日本語が `/ja/` |
| `experiments/` | 段階0の確かめ。1つずつフォルダを分け、結果は `docs/research/` に残す |

## ライセンス

[MIT](LICENSE)
