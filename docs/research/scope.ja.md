# 調査メモ: サブサービスの仕分けと、すでにあるもの

Sandbox Kit のサブサービスを出発点にして調べたもの。**いまの案（[../vision-options.ja.md](../vision-options.ja.md)）は、この仕分けを土台にしていない。** Cloudflare に何が向くかを出発点にしている（[cloudflare.ja.md](cloudflare.ja.md)）。すでにあるものの一覧と、完成品を配ると背負うものは、いまも材料として使う。

- 前提: 完成品を配る。IoT に限らない。IoT も全部は扱わなくてよい。
- 星の数は GitHub の API で見た2026年12月23日の値。「（未確認）」は公式のページで確かめられなかったもの、「（見積もり）」はこちらの計算。
- 3章の仕分けは、1つずつ単独の製品として配る場合の見立て。

## 1. わかったこと

- Sandbox Kit の29のサブサービスのうち、自分の場所で本物として動くのは20ほど。そのうち、単独で配る意味が大きいのは `iot` の一部、`forms`、`hooks` の3つ。
- `cms`、`storage`、`analytics` は、Cloudflare に置けるよいものがすでにある。作らずに紹介で足りる。
- 完成品を配るときにいちばん重いのは、機能ではなく**更新を届けること**（5章）。機能を増やすほど重くなる。

## 2. 選び方: サンドボックスの制限が、自分の場所なら解けるか

Sandbox Kit は、誰でも使える共用の場所なので、わざと止めていることがある。それが解けるものほど、自分の場所に置く意味がある。

| サンドボックスで止めていること | 理由 | 自分の場所なら | 効くサブサービス |
|---|---|---|---|
| 外へ知らせる（IoT の通知は管理画面の中だけ） | 外部へは送らない原則 | Discord や Slack などへ送れる | `iot`、`forms`、`hooks`、`booking` |
| 時刻で自分から動く（スケジュール、途絶えの知らせ、自動の送り直し） | 見回りの負荷。ロックの対象 | 動かせる | `iot`、`hooks`、`queue`、`booking` |
| 名前やメールアドレスを残す（伏せて残す） | 個人の情報を残さない原則 | 残せる。責任は持ち主が負う | `forms`、`booking`、`commerce` |
| つなぎっぱなしの通信 | レンタルサーバーで持てない | WebSocket を持てる | `iot`、`game` |
| 長く残す、大きなファイル | 保存を約束しない。`storage` のファイルは合計20 MB | 無料枠の中で残せる | すべて |

`forms` は差がとくに大きい。サンドボックスではメールと電話が必ず伏せられ、元の値はどこにも残らないので、本物の問い合わせフォームには使えない。

## 3. サブサービスの仕分け

「大きさ」は Sandbox Kit のサーバー側のコードの行数（`app/`。共通の部分と画面を除く）。作る手間の目安で、そのまま移せるという意味ではない。

### 3.1 配る意味が大きい

| サブサービス | 使うところ | Cloudflare に置けるすでにあるもの | 大きさ |
|---|---|---|---|
| `iot` | 値を集める、途絶えに気づく。動かす（ステート、コマンド）、遠隔の更新。証明書とプロファイルは要らない | [nodrix](https://github.com/decoded-cipher/nodrix)（星49）、[PidgeIoT](https://github.com/justins-engineering/pidgeiot)（11。別にサーバーも要る） | 全体で5,613 |
| `forms` | ほぼ全部 | [sendmate](https://github.com/m8team/sendmate)（3）、[FormBucket](https://github.com/momardia54/FormBucket)（2）、[form](https://github.com/djpardis/form)（0） | 971 |
| `hooks` | 受けて、残して、別の場所へ渡す。わざと失敗する相手は要らない | [webhook-debugger](https://github.com/brancogao/webhook-debugger)（18）、[WebHookIt](https://github.com/secdev02/WebHookIt)（1） | 728 |

### 3.2 部品として中に入れる（単独では出さない）

| サブサービス | 使うところ |
|---|---|
| `queue` | 時刻で動くことと、失敗したときの送り直し。キューそのものは Cloudflare にある |
| `messaging` | 自分あてに知らせる出口だけ |
| `chat` | 仮想のユーザーの会話は要らない。本物の Discord や Slack を知らせ先にする |

### 3.3 よいものがすでにある（紹介で足りる）

| サブサービス | すでにあるもの |
|---|---|
| `cms` | [EmDash](https://github.com/emdash-cms/emdash)（14,937）、[SonicJS](https://github.com/SonicJs-Org/sonicjs)（1,836） |
| `storage` | [CloudFlare-ImgBed](https://github.com/MarSeventh/CloudFlare-ImgBed)（7,090）、[ZPan](https://github.com/saltbo/zpan)（2,105）、[R2-Explorer](https://github.com/G4brym/R2-Explorer)（667） |
| `analytics` | [Counterscale](https://github.com/benvinegar/counterscale)（2,231） |
| `booking` | [CloudMeet](https://github.com/dennisklappe/CloudMeet)（577）、[Punctual](https://github.com/CCCrafts/punctual)（144） |
| `config` | Cloudflare 自身の [Flagship](https://developers.cloudflare.com/flagship/)（2026年5月に公開ベータ。今の段階と料金は未確認） |

### 3.4 意味はあるが、重い

| サブサービス | 重い理由 | すでにあるもの |
|---|---|---|
| `db` | アプリの利用者のログインと、アクセスの決まりが前提になる | [bknd](https://github.com/bknd-io/bknd)（3,805。ベータ）、[Lunora](https://github.com/anolilab/lunora)（312。アルファ）、[Frostbase](https://github.com/frostbase-dev/frostbase)（248） |
| `game` | 不特定の人が使うので、ずる対策と、無料枠を使い切られる備えが要る | Workers の上で動くものは見つからない。別の置き方なら [Talo](https://github.com/TaloDev/backend)（110） |
| `points` | お店の客の残高を預かる。間違いが許されない | 見つからない（検索は途中まで） |

### 3.5 対象にしない

| サブサービス | 理由 |
|---|---|
| `commerce`、`invoice`、`auth`、`social` | お金、書類、パスワード、他人の投稿を預かる。個人が面倒を見るには重い |
| `kms` | 秘密の置き場は、置き場所の側（Cloudflare）にある |
| `address`、`opendata` | データと計算だけ。サーバーが要らない |
| `payment`、`iap`、`kyc`、`esign`、`delivery`、`weather`、`maps`、`ai` | 外の世界をまねるテスト環境。自分で持っても本物にならない |

## 4. 乗り換えやすさ

- 機器の値は `/v1/w/<ID>/channels/<名前>/send` の1つ、フォームは `/v1/w/<ID>/f/<フォーム>` の1つで足りる。
- 公開のクライアントライブラリ（Arduino など）は、土台の URL を渡す作りになっている。送るだけなら、URL と鍵を変えれば動く見込み（試していない）。
- `/hello` や `/sync` まで合わせると、一気に重くなる。
- Sandbox Kit のサーバーのコードは公開しない原則なので、写さずに新しく書く。公開の API の定義は使える。

## 5. 完成品を配ると背負うもの

### 更新を届ける

「Deploy to Cloudflare」のボタンは、元のリポジトリを利用者のアカウントへ複製する。[公式の説明](https://developers.cloudflare.com/workers/platform/deploy-buttons/)に、その後の更新の届け方はない。配る側が用意する必要がある。

| やり方 | 例 | 気になる点 |
|---|---|---|
| 複製したリポジトリで、元に合わせる作業（GitHub Actions）を動かす | [CloudMeet](https://github.com/dennisklappe/CloudMeet#updating) | 利用者が手を入れていると、ぶつかる |
| インストールの道具をもう一度動かす | [Counterscale](https://github.com/benvinegar/counterscale#upgrading) | 利用者の PC に Node.js が要る |
| 複製するのは設定だけにし、本体は npm の版で上げる | 見本は見つけていない（案） | 試していない |

更新が要る理由は、機能ではなく守り。UptimeFlare は2026年3月に、監視の設定と認証情報が漏れうる欠陥（[CVE-2026-29779](https://github.com/lyc8503/UptimeFlare/security/advisories/GHSA-36q9-v7p3-vj6v)）を直した。直した版は、利用者が自分で入れないと効かない。

### 手を入れて使う形は、その後どうなるか

- UptimeFlare は、複製して設定のファイルを書き換える形。GitHub の API で複製（フォーク）648件を見た（2026年12月23日）。修正の公開（2026年3月4日）より前に作られ、持ち主が手を入れたものは167件。そのうち、修正の公開より後に更新があったのは45件（27%）。残りの約7割は、一度も更新されていない。
  - わかるのは更新の有無だけ。更新が修正の取り込みとは限らない。使われなくなったものや、欠陥が入る前の版のままのものも含む。テンプレートから作られた分は数えられていない。
- 利用者が上に何かを作る形で、広く使われているもの（星の数）: [n8n](https://github.com/n8n-io/n8n) 215,018、[Supabase](https://github.com/supabase/supabase) 116,332、[Home Assistant](https://github.com/home-assistant/core) 93,129、[PocketBase](https://github.com/pocketbase/pocketbase) 61,584、[Node-RED](https://github.com/node-red/node-red) 24,013、[ThingsBoard](https://github.com/thingsboard/thingsboard) 22,820。どれも、利用者が作るのはフロー、表の定義、つなぎ先などで、本体のソースには触らない。

### ほかに要るもの

- データの形を変えるときの、古い形からの移し替え。
- 欠陥の知らせを受ける窓口と、直すまでの目安。
- フォームで他人の個人の情報を預かることへの説明。責任は置いた人にある。

## 6. 置き場所の事実

### Cloudflare の無料枠

| もの | 無料枠 | 効き方 |
|---|---|---|
| [Workers](https://developers.cloudflare.com/workers/platform/limits/) | 1日10万リクエスト、1回の計算10 ms、定期実行5つ | 重い計算はできない |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 1日に10万行の書き込み、全体で5 GB。削除も1行に数える | 1分ごとに送る機器10台で、書いて消しても1日約2.9万行（見積もり） |
| [メール](https://developers.cloudflare.com/email-service/platform/pricing/) | 確認済みの自分の宛先へは無料。ほかの宛先へは有料プラン | 自分への知らせはできる。客への自動返信はできない。[Cloudflare の DNS に置いた独自ドメインが要る](https://developers.cloudflare.com/email-service/get-started/send-emails/) |
| [R2](https://developers.cloudflare.com/r2/pricing/)（ファイル） | 10 GB。超えると請求される。使い始めに申し込みの手続きがある | 使わなければ、始める手間と請求の心配がない |
| [Turnstile](https://developers.cloudflare.com/turnstile/plans/)（迷惑な送信への備え） | 無料 | フォームに使える |
| [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)（無料の URL） | 使える | 公式は個人や趣味の用途向けとし、本番には独自ドメインをすすめている |

- 1つの Durable Object の上限は、無料枠では1 GB か10 GB か、[公式の同じページ](https://developers.cloudflare.com/durable-objects/platform/limits/)の中で食い違っている。1 GB と見て作るのが安全。

### 自宅の機器でも動く可能性

- Cloudflare の実行環境 [workerd](https://github.com/cloudflare/workerd) は公開されていて、1台なら `npx workerd serve .` で動くという[報告](https://flaviocopes.com/self-host-durable-objects/)がある。
- [対応の表](https://workerd.dev/docs/cloudflare-compat/)では、Workers と Durable Objects は「Yes」、D1・KV・R2・Queues・定期実行は「Experimental」。workerd 自身も「[experimental](https://workerd.dev/docs/limitations/)」としている。
- 保存を Durable Object だけに寄せておけば、同じものを自宅の機器でも動かせる道が残る。

## 7. 確かめていないこと

- **需要**。星が少ないのは、空いているからとも、求められていないからとも読める。ここの材料では決められない。
- workerd で、時刻の起動（アラーム）と休眠する WebSocket が動くか。
- workers.dev に、暗号化しない HTTP で届くか（TLS の重いマイコンに効く）。
- 使い始めに、カードの登録を求められるか。
- `points` の、すでにあるもの（検索の回数の制限で、途中まで）。
