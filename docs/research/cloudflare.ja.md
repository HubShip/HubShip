# 調査メモ: Cloudflare に向くもの、向かないもの

「個人が自分のアカウントで動かし続けるサービス」を Cloudflare で作るとしたら、何が向くか。その判断の材料。どんな形にするかの案は [../vision-options.ja.md](../vision-options.ja.md)。決まったことは [../vision.ja.md](../vision.ja.md)。

- 公式の資料を2026年12月23日に読んだもの。「（見積もり）」はこちらの計算。**どれも、まだ自分のアカウントで動かしていない。**

## 1. わかったこと

- Cloudflare がほかと違うのは、**使っていない間、お金も計算も使わずに「待てる」こと**。つないだまま眠れ、何日も待て、1つずつ分けて持てる。
- 無料枠は、読むことと待つことに甘く、書くことと計算に厳しい。
- 人がたくさん使っているのは、メール、ファイル、ブログ、メモ、AI の相棒。機器や出来事を扱うものは少ない（4章）。
- 新しい機能のうち、ためた出来事の分析や、利用者のコードを隔離して動かすものは、有料プランだけ。

## 2. 強いところ、弱いところ

| 強いところ | 何ができるか | 無料枠 |
|---|---|---|
| つないだまま眠る | Durable Object は、WebSocket をつないだまま[休眠](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)でき、その間は[時間の料金がかからない](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 1日13,000 GB 秒。届いたメッセージは20通で1回と数える |
| ずっと待つ | Workflows は、時刻や返事を[最長5年](https://developers.cloudflare.com/workflows/reference/limits/)待てる。待っている間は計算の時間がかからず、同時に動かせる数にも入らない | [1日3,000ステップ](https://developers.cloudflare.com/workflows/reference/pricing/) |
| 1つずつ分ける | 1つの Durable Object が、自分のデータベース、時計、接続を持つ。[数に上限はない](https://developers.cloudflare.com/durable-objects/platform/limits/) | 全体で5 GB、1日10万行の書き込み |
| 順番を守る | 1つの Object の中は順に処理する。[席の予約](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/)が公式の例 | 同上 |
| どこからでも受ける | HTTP、WebSocket、メール。[メールの受け取りは無制限](https://developers.cloudflare.com/email-service/platform/pricing/) | 1日10万リクエスト。メールは Cloudflare の DNS に置いた独自ドメインが要る |
| 値を安くためる | [Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/pricing/)。[Worker から直接読める](https://developers.cloudflare.com/analytics/sql-api/workers-binding/) | 1日10万点。[3か月で消える](https://developers.cloudflare.com/analytics/analytics-engine/limits/)。書くのが速すぎると[間引かれる](https://developers.cloudflare.com/analytics/analytics-engine/sampling/) |
| 本物のブラウザで見に行く | [Browser Run](https://developers.cloudflare.com/browser-run/pricing/) | 1日10分 |
| AI とつながる | MCP サーバーの[認可の部品](https://developers.cloudflare.com/agents/model-context-protocol/protocol/authorization/)が公式にある。[Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) も使える | 1日10,000 Neurons |

| 弱いところ | 理由 |
|---|---|
| 重い計算 | 無料は[1回10 ms](https://developers.cloudflare.com/workers/platform/limits/) |
| 細かく書き続けること | 1日10万行は、平均すると1秒に約1行（見積もり） |
| 外へつなぎっぱなしにすること | 外向きの接続があると休眠できない。無料枠でずっと起きていられるのは1つだけ（見積もり）。Discord の常駐ボットや、MQTT の受け手が当たる |
| HTTP でない通信を受けること | 機器は HTTP か WebSocket で話す必要がある |
| 全体をまたいだ集計 | Object ごとに分かれているため、別に一覧を持つ必要がある。公式がすすめる Basin は[有料だけ](https://developers.cloudflare.com/basin-pipelines/) |
| すでにあるソフトをそのまま動かすこと | [Containers](https://developers.cloudflare.com/containers/) は有料だけ |
| ネットが切れたときに動くこと | できない |

## 3. 使えるもの、まだ選べないもの

| もの | 状態 |
|---|---|
| Workers、静的アセット、Durable Objects、[D1](https://developers.cloudflare.com/d1/platform/limits/)（1つ500 MB、1日10万行の書き込み、7日前まで戻せる）、Workflows、[Queues](https://developers.cloudflare.com/queues/platform/pricing/)（1日10,000操作）、Analytics Engine、Email Routing、Browser Run、[Artifacts](https://developers.cloudflare.com/artifacts/platform/pricing/)、[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)（月3,000分） | 無料で使える |
| R2 | 無料枠はあるが、申し込みが要り、超えると請求される |
| [Dynamic Workers](https://developers.cloudflare.com/dynamic-workers/pricing/)（利用者のコードを隔離して動かす）、Containers、[K2](https://developers.cloudflare.com/k2/)（出来事の長い記録、公開ベータ）、Basin | 有料プラン（月5ドルから）だけ |
| 知らない相手へのメール | 有料プランだけ |
| [Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)（ログインの門番） | 無料プランがあるが、[使い始めに支払い方法の登録が要る](https://developers.cloudflare.com/cloudflare-one/setup/) |
| [Agent Memory](https://developers.cloudflare.com/agent-memory/) | 限られた人だけのベータ |
| [Flagship](https://developers.cloudflare.com/flagship/)（設定の配布） | 公開ベータ。無料で使える量の記載を見つけていない |

- 公式は、全部を1つの Durable Object に載せる形を[避けるように書いている](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/)。親が一覧を持ち、子が自分のことを持つ形をすすめている。
- D1 は、読むことが多い表のデータに向くとされている。[Durable Objects との違い](https://developers.cloudflare.com/workers/platform/storage-options/)は、書き出し、読み込み、外からの SQL などの道具がそろっていること。代わりに、処理とデータが離れている。無料枠はどちらも1日10万行で、別々のページに書かれている。合算されないとは明記されていない。
- Worker を分けて Service Binding で呼んでも、[リクエストの数え方は増えない](https://developers.cloudflare.com/workers/platform/pricing/)。

### 無料枠の減り方（見積もり）

機器20台が1分ごとに、WebSocket で値を送る場合。

| もの | 1日の量 | 無料枠 |
|---|---|---|
| WebSocket のメッセージ | 28,800通 → 1,440回 | 10万回 |
| Object への書き込み（今の値だけ） | 28,800行 | 10万行 |
| 値の記録（Analytics Engine に書く場合） | 28,800点 | 10万点 |

## 4. 実際に動かされているもの

GitHub で `cloudflare-workers`、`durable-objects`、`cloudflare-d1` の話題が付いた、最近も更新のあるもの。通信の中継（プロキシ）と開発の道具は除いた。

| 使い道 | 例（星の数） |
|---|---|
| メール | [cloud-mail](https://github.com/maillab/cloud-mail) 17,200、[cloudflare_temp_email](https://github.com/dreamhunter2333/cloudflare_temp_email) 12,284 |
| 画像、ファイル | [CloudFlare-ImgBed](https://github.com/MarSeventh/CloudFlare-ImgBed) 7,091 |
| パスワード | [nodewarden](https://github.com/shuaiplus/nodewarden) 4,664 |
| メモ | [edgeever](https://github.com/tianma-if/edgeever) 4,611、[inkstone](https://github.com/shuaiplus/inkstone) 1,247 |
| ブログ、発信 | [microfeed](https://github.com/microfeed/microfeed) 4,162、[Rin](https://github.com/openRin/Rin) 3,186 |
| AI の相棒 | [talorys](https://github.com/rociiu/talorys) 1,506。Webhook を受けて「きっかけ、条件、動き」で動く決まりも持つ |
| 機器 | この一覧の上位には見当たらない |

多いのは「置いて、読む」もの。つないだまま眠る、長く待つ、という強みを正面から使うものは少ない。星の数は人気の目安で、求められているかどうかまではわからない。

## 5. 置くこと、更新することに使えるもの

| もの | できること | 気になる点 |
|---|---|---|
| [Cloudflare の OAuth](https://developers.cloudflare.com/fundamentals/oauth/create-an-oauth-client/) | 利用者がブラウザで承認すると、こちらの画面から利用者のアカウントへ置ける。秘密を持たないブラウザだけの形（PKCE）も選べる | 誰でも使える形にすると、元に戻せない。ドメインの持ち主の確かめが要る。承認の画面が乗っ取られると、被害が大きい |
| [Artifacts ＋ Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/artifacts-integration/) | 利用者の Cloudflare の中に Git の置き場を持ち、そこから組み立てて置く。GitHub が要らない | 本番に使えるのは `main` だけ |
| [Deploy Hook](https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/) | URL を1つ呼ぶと、組み立てが始まる。その URL でできるのは、それだけ | Artifacts とつないだときも使えるかは、試していない |
| [Deploy to Cloudflare ボタン](https://developers.cloudflare.com/workers/platform/deploy-buttons/) | 押すと複製して置く | GitHub か GitLab が要る。複数の Worker を1回で置く形には対応していない |
| [仮のアカウントに置いて、引き取る](https://developers.cloudflare.com/workers/platform/claim-deployments/) | ログインなしで、仮のアカウントに置ける。`wrangler deploy --temporary` か、配る側のサーバーから API で行う。本人が60分以内に引き取ると、Worker と対応する資源が残る。Durable Objects にも対応している | 引き取らないと消える。workers.dev だけ。引き取ったあとの更新には、別にログインか OAuth が要る。引き取り用の URL を持つ人なら、誰でも引き取れる。すでに持っているアカウントに入るのかは、確かめていない。置けることと、期限で消えることは、[確かめ 11](check-11-temporary-account.ja.md) で見た |

組み合わせの候補（試していない）: 利用者の Artifacts には設定だけを置く。本体は Deploy Hook を呼ぶだけで、組み立ての側が版を選び、署名を確かめて置き、だめなら戻す。本体に強い鍵を持たせずに済む。

- 新しい版を置いても、眠れる形でつないだ WebSocket は[切れない](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/)。Object は眠ってから新しい版に替わる。起きたままだと、既定で5分待ったあとに作り直され、接続は切れる。
- 巻き戻しは、[Durable Object のクラスの構成を変えると使えない](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)。
- Durable Objects のデータは、[過去30日のどの時点にも戻せる](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)。
- 独自ドメインの名前を公開記録に出さない方法として、ワイルドカードの証明書とルートを使う形が[個人の記録](https://scrapbox.io/Tsut-ps/Cloudflare_Pages%E3%81%A7%E5%85%AC%E9%96%8B%E3%81%99%E3%82%8B%E3%81%A860%E7%A7%92%E3%81%A7%E3%82%B9%E3%82%AD%E3%83%A3%E3%83%B3%E6%94%BB%E6%92%83%E3%81%95%E3%82%8C%E3%82%8B)にある（未確認）。

## 6. 名前からは中身がわかりにくいもの（教材の材料）

Cloudflare の機能は、名前だけでは何ができるかがわかりにくい。ほかのクラウドとは、名前も分け方も違う。[作り方の案](../vision-options.ja.md)の6章では、教材に、機能ごとの「何ができるか、似た機能と何が違うか、なぜ選んだか」を書くことにしている。

ここには、確かめの途中でこちらが迷ったものを、迷ったときに書き足す。「なぜ選んだか」は、何で作るかを決めたあとで書く。

| 名前 | 名前から思ったこと | 実際 | 似たものとの違い |
|---|---|---|---|
| Durable Objects | 長く残る「オブジェクト」。保存の機能 | 名前ごとに1つだけ動く、小さなサーバー。自分だけの SQLite と、WebSocket と、アラームを持つ | R2 も中身を「オブジェクト」と呼ぶが、あちらはファイル。D1 は、どの Worker からも読める表 |
| Durable Objects の SQLite と、D1 | どちらも SQLite なので、同じ枠 | 置き場所が違う。前者は Object の中。後者は外のデータベース | 使用量のページも、無料枠も別。Object に書いた行は、D1 のページに出ない（[確かめ 02](check-02-on-account.ja.md)） |
| Durable Objects の「リクエスト」 | HTTP の要求の数 | WebSocket の1通、アラーム、Object どうしの呼び出しも、1回ずつ。料金の計算では、20通で1回 | Workers の「リクエスト」に入るのは、WebSocket をつなぐときの1回だけ（[確かめ 02](check-02-on-account.ja.md)） |
| Workflows | 仕事の流れを、画面で組むもの | プログラムで書いた手順を、途中で止まっても続きから動かすしくみ。待つ、眠る、やり直す | Object のアラームでも、同じ流れは組める。違いは、費用と、動き出すまでの時間と、早すぎる Event の扱い（[確かめ 03](check-03-flow-as-settings.ja.md)） |
| Workflows の「ステップ」 | 自分で書いた部品の数 | Event を待つことも、1ステップ。やり直しは、別に数える | （[確かめ 03](check-03-flow-as-settings.ja.md)） |
| Artifacts | 組み立てでできたものの置き場 | Git として話せる、版つきの置き場 | GitHub の代わりに、Workers Builds の元にできる（[確かめ 05](check-05-update.ja.md)） |
| Workers Builds | Worker を組み立てる機能 | Git に書き込まれると、決めておいたコマンドを動かして、置く。コマンドは替えられる | 手元の `wrangler deploy` と同じことを、Cloudflare の側でする。置くための鍵は、Cloudflare の側にある（[確かめ 05](check-05-update.ja.md)） |
| Deploy Hook | 置くための受け口 | 組み立てを始めるだけの URL。何を置くかは、渡せない | 資料で読んだだけ |
| Version と Deployment | 同じもの | Version は、置いた中身。Deployment は、どの Version に要求を流すかの決まり | Rollback は、前の Version に流し直すこと。中身は消えない（[確かめ 05](check-05-update.ja.md)） |
| Deployment の履歴 | 置いた回数の記録 | 流す先を変えるたびに、一行増える。戻したときも増える。置かなかった組み立ては、増やさない | これを読むと、どの版を置いて、どの版を戻したかがわかる。`wrangler` が出すのは、直近の10件（[確かめ 05](check-05-update.ja.md)） |
| workers.dev のサブドメイン | ワーカーごとに付く名前 | アカウントに1つ。すべてのワーカーの URL に入る | ワーカーの名前とは別。独自ドメインは、さらに別（[確かめ 02](check-02-on-account.ja.md)） |
| `wrangler tail`、Workers Logs、Tail Workers | 同じ記録の、見方の違い | tail は、その場で流れてくる。続けて届いた分は間引かれる（[確かめ 06](check-06-cpu-time.ja.md)）。Logs は、Cloudflare の側に[7日まで残る](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)。Tail Workers は、記録を受け取る別の Worker | tail と Logs は、無料のプランで使える。Tail Workers は、[有料のプランだけ](https://developers.cloudflare.com/workers/observability/logs/tail-workers/) |
| 計算の時間（CPU time） | 要求にかかった時間 | プログラムが動いていた時間だけ。待つ時間は入らない。Worker の中からは、測れない | かかった時間（wall time）は、別の数字（[確かめ 06](check-06-cpu-time.ja.md)） |
| Email Routing と Email Sending | 同じ機能の、2つの呼び名 | Routing は、届いたメールを Worker で受けるか、ほかのアドレスへ転送する。Sending は、送る。2つ合わせて [Email Service](https://developers.cloudflare.com/email-service/) | どちらも、自分のドメインが要る。Sending は、無料のプランでは、確かめを済ませた自分のあて先にだけ送れる。資料で読んだだけ（[確かめ 04](check-04-notify.ja.md)） |

