# HubShip

[English](README.md)

**物と物をつなぐ、自分専用のハブ。**
何をつなぎ、どう判定し、何を動かすかは、自分で決める。

自分の Cloudflare に置いて使う完成品と、似たものを自作する人のための教材。考え方は [コンセプト](docs/concept.ja.md) に、1ページでまとめた。

名前は、hub（ハブ）＋ ownership（自分のものであること）の -ship。配る場所は、GitHub Pages。

## いまの状態

- **コンセプト、使い道の範囲、土台の形（1つの場所に、1つの Object）が決まった。** **いまは、要件を決めている段階。** [仕様の案](docs/spec.ja.md)は、作れそうな形を1つ書いてみたもの。まだ配っていない。
- いまある本体は、この形で作れそうかを確かめるためのもの。製品の実装でも、試作でもない。何を入れるかは、まだ決めていない。仕様の案のとおりに動く:端末との通、値の記録、まとめて動かす、Workflow、端末の画面に見せる、知らせ、招いた人、書き出しと戻し、署名つきの更新、画面（日本語と英語）。
- 端末の側のライブラリが3つある（JavaScript、Arduino、Python。どれも、ほかのライブラリを使わない）。
- どれも、代表の使い道5つ（ホーム、農業、山、店舗、工場）で確かめている。どうしてこの形にしたかは、[本設計の材料](docs/design-options.ja.md)。
- 確かめ 01〜29 の結果と、まだ見ていないことは、下の文書の表と、[作り方の案](docs/vision-options.ja.md) の13章。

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

| 文書 | 中身 |
|---|---|
| [docs/concept.ja.md](docs/concept.ja.md) | **コンセプト。いちばん上の考え方。** ほかの文書は、これに合わせる |
| [docs/use-cases.ja.md](docs/use-cases.ja.md) | ユースケースと範囲。使い道と範囲について、決まったことだけ。できること、代表の使い道、対象の外 |
| [docs/use-case-options.ja.md](docs/use-case-options.ja.md) | ユースケースの材料。上の文書を決めるときに使った材料と、まだ決めていない案 |
| [docs/spec.ja.md](docs/spec.ja.md) | **仕様の案。** 端末との通、動かす、Workflow、人と鍵、API、守り。決めてほしいことは、19章 |
| [docs/design-options.ja.md](docs/design-options.ja.md) | **本設計の材料。** いろいろな作り方を試した結果と、すすめる形 |
| [docs/vision.ja.md](docs/vision.ja.md) | あるべき姿。作りについて、決まったことだけ。形、使う相手、費用、守ること、言葉、進め方 |
| [docs/vision-options.ja.md](docs/vision-options.ja.md) | 作り方の案。決まっていないもの。渡すもの、土台、言葉、守り、更新、段階、先に確かめたこと |
| [docs/guide/README.ja.md](docs/guide/README.ja.md) | ガイドの入口。読む人で、5種類に分けてある（使う人、招かれた人、クライアントを作る人、しくみを知りたい人、似たものを作る人）。使う人向けは、読む順に並べた26ページ（下書き）: 全体の形、値の設計、Workflow の組み方、動かし方の使い分け、つながり方、実機、守る、増やす、プログラムを配る、壊れにくくする、お金、持ち出す、うまくいかないとき、言葉の一覧、ほか |
| [docs/guide/how-it-works.ja.md](docs/guide/how-it-works.ja.md) | 裏側は、どう動いているのか（下書き）。はじめての人向け。Cloudflare とは何か、部品の紹介と使い分け、動きの流れ、お金 |
| [docs/guide/build-your-own.ja.md](docs/guide/build-your-own.ja.md) | 同じようなサービスを、新しく作る（下書き）。作ったことのある人向け。部品の選び方、無料枠からの逆算、判断の基準、やめておくこと |
| [docs/guide/cloudflare-parts.ja.md](docs/guide/cloudflare-parts.ja.md) | Cloudflare の部品を、足すとき（下書き）。作るガイドの続き。使っていない部品も含めて、部品ごとに、何か、お金と手間、足すと何ができるか、芯の部品との違い、使い分け |
| [docs/guide/operate.ja.md](docs/guide/operate.ja.md) | 運用する（下書き）。置いたあと、長く動かしつづける人向け。仕事の分担、見る所、週・月・年にすること、版、控え、人の出入り、困ったときの手順 |
| [docs/guide/client-device.ja.md](docs/guide/client-device.ja.md)、[client-app.ja.md](docs/guide/client-app.ja.md) | クライアントを作る（下書き）。端末の側と、アプリの側。約束の全部、断られ方、試し方。アプリの側の答えの形は、手元で動かして写した |
| [docs/guide/invited.ja.md](docs/guide/invited.ja.md)、[recipes.ja.md](docs/guide/recipes.ja.md) | 招かれた人へ（下書き）。Workflow の作例集（下書き。17個。設定の確かめに通ることを見た） |
| [docs/guide/tour.ja.md](docs/guide/tour.ja.md) | はじめから終わりまで（下書き）。できあがった姿を、使う人の手順として先に書いたもの。決まっていないところは【未定】 |
| [docs/guide/install.ja.md](docs/guide/install.ja.md)、[phone.ja.md](docs/guide/phone.ja.md) | 使う人向けの手順の下書き。置く、スマホをきっかけにする |
| [docs/research/cloudflare.ja.md](docs/research/cloudflare.ja.md) | Cloudflare の強み、弱み、無料枠 |
| [docs/research/scope.ja.md](docs/research/scope.ja.md) | すでにあるもの、完成品を配ると背負うもの |
| [docs/research/check-01-device-object.ja.md](docs/research/check-01-device-object.ja.md) | 確かめ 01 の結果。1台に1つの Object で、眠るか、何行書くか |
| [docs/research/check-02-on-account.ja.md](docs/research/check-02-on-account.ja.md) | 確かめ 02 の結果。アカウントに置いて、起きる速さと、置いた直後に起きること |
| [docs/research/check-03-flow-as-settings.ja.md](docs/research/check-03-flow-as-settings.ja.md) | 確かめ 03 の結果。設定として持った流れを、2通りの動かし方で比べた |
| [docs/research/check-04-notify.ja.md](docs/research/check-04-notify.ja.md) | 確かめ 04 の結果。持ち主に知らせる道と、ブラウザの通知を Worker だけで送れるか |
| [docs/research/check-05-update.ja.md](docs/research/check-05-update.ja.md) | 確かめ 05 の結果。署名を確かめて版を選ぶ処理と、Cloudflare の側で確かめること |
| [docs/research/check-06-cpu-time.ja.md](docs/research/check-06-cpu-time.ja.md) | 確かめ 06 の結果。計算の時間を部品ごとに測った。上限の効き方 |
| [docs/research/check-07-phone-trigger.ja.md](docs/research/check-07-phone-trigger.ja.md) | 確かめ 07 の結果。スマホが送ってくるものを受けて、同じ形の Event にする |
| [docs/research/check-08-free-limits.ja.md](docs/research/check-08-free-limits.ja.md) | 確かめ 08 の結果。無料枠の上限にわざと当てた。何が止まり、何が動き続けるか。有料にしたときの見積もり |
| [docs/research/check-09-device-conditions.ja.md](docs/research/check-09-device-conditions.ja.md) | 確かめ 09 の結果。無料の URL が、小さな端末に求めること。TLS、証明書、つないだままでいられる時間 |
| [docs/research/check-10-live-update.ja.md](docs/research/check-10-live-update.ja.md) | 確かめ 10。置き直しのとき、つないだままの接続と、動いている Object はどうなるか |
| [docs/research/check-11-temporary-account.ja.md](docs/research/check-11-temporary-account.ja.md) | 確かめ 11 の結果。ログインなしで、仮のアカウントに置く。何が動き、いつ消えるか |
| [docs/research/check-12-records.ja.md](docs/research/check-12-records.ja.md) | 確かめ 12 の結果。1分ごとの値の残し方で、書く行、読む行、置く量がどう変わるか |
| [docs/research/check-13-core-on-account.ja.md](docs/research/check-13-core-on-account.ja.md) | 確かめ 13 の結果。試作の本体をアカウントに置いて、更新して、戻した。かかった時間 |
| [docs/research/check-14-where-things-live.ja.md](docs/research/check-14-where-things-live.ja.md) | 確かめ 14・19 の結果。何を、どの Object に持たせるか。費用と、届くまでの時間 |
| [docs/research/check-15-alerts.ja.md](docs/research/check-15-alerts.ja.md) | 確かめ 15 の結果。うるさくなく、見落とさない知らせ方 |
| [docs/research/check-16-devices.ja.md](docs/research/check-16-devices.ja.md) | 確かめ 16〜18 の結果。測った時刻、送り直し、端末の増やし方、まとまり |
| [docs/research/check-20-one-place.ja.md](docs/research/check-20-one-place.ja.md) | 確かめ 20 の結果。1つの Object に場所の全部を持たせて、本物の接続と時計で動かした。アカウントでも動かし、突然壊した |
| [docs/research/check-21-board.ja.md](docs/research/check-21-board.ja.md) | 確かめ 21 の結果。ESP32 から、時計を合わせずに、眠りをはさんで送った |
| [docs/research/check-22-who-wins.ja.md](docs/research/check-22-who-wins.ja.md) | 確かめ 22 の結果。同じ端末に違うことを言ったとき、どちらを採るか |
| [docs/research/check-23-dashboard.ja.md](docs/research/check-23-dashboard.ja.md) | 確かめ 23 の結果。集めた値を画面で見るとき、値をどこから出せるか。できるものと、できないもの |
| [docs/research/check-24-static-place.ja.md](docs/research/check-24-static-place.ja.md) | 確かめ 24 の結果。値を、開いても数に入らない場所（ファイルだけのワーカー）に置けるか。だれが置き直せるか |
| [docs/research/check-25-standard.ja.md](docs/research/check-25-standard.ja.md) | 確かめ 25 の結果。ワーカーを1つ置いただけで、値を見る画面はどこまでいけるか。開く、絞り込む、開いたままにする、で何が数に入るか |
| [docs/research/check-26-temporary-place.ja.md](docs/research/check-26-temporary-place.ja.md) | 確かめ 26 の結果。配る側が、Cloudflare の仮のアカウントに HubShip のワーカーを置き、引き取りのリンクを渡す道。置くところまで |
| [docs/research/check-27-app.ja.md](docs/research/check-27-app.ja.md) | 確かめ 27 の結果。Node を中に入れたアプリから、置いたあとの世話（見る、更新する、戻す、合言葉を作り直す、消す）ができるか |
| [docs/research/check-28-fewer-counts.ja.md](docs/research/check-28-fewer-counts.ja.md) | 確かめ 28 の結果。値を見るときに入口を使う回数を、まとめて聞く・つないだ線で聞く、で減らせるか |
| [docs/research/check-29-update-after-code.ja.md](docs/research/check-29-update-after-code.ja.md) | 確かめ 29 の結果。はじめのリンクを出し直したあとも、更新が通るか（通らなかったので、直した） |
| [docs/research/use-case-catalog.ja.md](docs/research/use-case-catalog.ja.md) | 使い道を広く並べて（240）、いまの仮の形に入るかを見た。足りない機能（基本、拡張）と、コンセプトに合わないもの。場面を動かし、足りないものを9つ、小さく作ってみた |
| [docs/research/guide-fit.ja.md](docs/research/guide-fit.ja.md) | ガイドの手順の1つずつに、いまの仮の実装が入るかを見た。形が違うところと、決まっていないこと |
| [docs/research/guide-fit-use.ja.md](docs/research/guide-fit-use.ja.md) | 使う人向けのガイド（手順の「なぜ」まで書いた21ページ）に、いまの仮の形が届いているかを見た。足りなかった4つは、どれも「起きなかった理由が、どこにも出ない」の形 |
| [docs/research/guide-bar.ja.md](docs/research/guide-bar.ja.md) | ガイドの水準。目標にしている手本（Sandbox Kit の IoT のガイド）と、ページごとに比べた。まだ足りないもの（図、英語、画面の中のチュートリアル、手順どおりに動くかの確かめ） |
| [docs/research/gaps.ja.md](docs/research/gaps.ja.md) | ギャップの整理。ガイド、仕様の案、仮の実装、使い道の一覧の間で、足りないものを1か所に集めた。種類ごと、埋めるのに要るものごと |
| [docs/research/guide-fit-build.ja.md](docs/research/guide-fit-build.ja.md) | しくみのガイドと、作るガイドの助言に、いまの仮の形が届いているかを見た（49のうち33）。書く行が2倍に数えられていたこと。仕様の案に足したもの |
| [docs/research/view-page.ja.md](docs/research/view-page.ja.md) | 値を見る画面を、仮の本体に、別の画面として入れた。開くのに使う回数と、決まっていないこと |
| [docs/research/standard-and-beyond.ja.md](docs/research/standard-and-beyond.ja.md) | 調査メモ。コンセプトに要る機能を並べ、無料のアカウントに HubShip のワーカーを置いただけでどこまでできるか、それ以上に何が要るかをまとめた |

## フォルダ

| フォルダ | 中身 |
|---|---|
| `docs/` | 上の文書 |
| `core/` | 本体。Cloudflare に置くもの。ほかの人のライブラリは、入っていない |
| `owner/` | 持ち主の側に置くもの。置く、更新する、戻す、消す。本体のソースは、ここに置かない |
| `release/` | 配る側の道具。版を組み立てる、一覧に署名する |
| `clients/` | 端末の側のライブラリ。`js/`、`python/`。Arduino は、別のリポジトリ [hubship-arduino](https://github.com/hubship/hubship-arduino) |
| `samples/` | 使う人の側のプログラムの見本。`called/` は、Workflow から呼ばれる側 |
| `test/` | 手元で通す確かめ。`npm test`（Cloudflare のアカウントは使わない） |
| `test/stage.mjs` | ライブラリの確かめが相手にする本体を起動する（手元、ローカルのネットワーク、アカウント） |
| `tools/` | 手元で触るためのもの。デモと、端末のまねをするプログラム |
| `experiments/` | 段階0の確かめ。1つずつフォルダを分け、結果は `docs/research/` に残す |
