# 確かめ 02: 自分のアカウントで数える

[確かめ 01](../01-device-object/) と同じ Object を、鍵つきの入口の後ろに置き、Cloudflare のアカウントで動かす。手元で数えた行とリクエストが、Cloudflare の数え方と合うかを見る。

1回動かした。結果は [docs/research/check-02-on-account.ja.md](../../docs/research/check-02-on-account.ja.md)。ダッシュボードの数字とは、まだ比べていない。

## 見たいこと

- 書いた行が、手元で数えたとおりに数えられるか。接続の控えを書き直すことが、行に入らないか。
- 届いた通が20通で1回、アラームが1回で1リクエストと数えられるか。
- Workers のリクエストと、Durable Objects のリクエストは、別々に数えられるか。
- 眠っている Object が起きて、命令が機器に届くまでの時間。
- 黙った機器に、決めた時間（1分）で気づくか。アラームで起きた Object が、自分の名前を知っているか。

## 手順

ログインすること、置くこと、消すことは、アカウントの持ち主が行う。`experiments/` で動かす。

1. ダッシュボードで、今日の使用量を控える。Workers のリクエストと、Durable Objects のリクエスト、書いた行。
2. ログインする。ブラウザが開く。

   ```
   npx wrangler login
   ```

3. 置く。最後に出る `https://….workers.dev` を控える。アカウントで初めて置くときは、途中でサブドメインを聞かれる（下の「初めて置くとき」）。

   ```
   npm run deploy:02
   ```

4. 機器の役を動かす。約2分。初めて置いた直後は、アドレスが応答するまで数分かかる。スクリプトは、応答するまで待つ。

   ```
   npm run check:02 -- https://（控えた URL）
   ```

5. 数分おいて、ダッシュボードの数字を見る（下）。
6. 消して、ログアウトする。

   ```
   npm run delete:02
   npx wrangler logout
   ```

## 初めて置くとき

アカウントで初めてワーカーを置くとき、wrangler は、workers.dev のサブドメインを決めるよう求める。聞かれるのは3つ。

| 聞かれること | 答え |
|---|---|
| `Would you like to register a workers.dev subdomain now?` | `yes` |
| `What would you like your workers.dev subdomain to be?` | 決めた名前を入れる。空のままだと `is invalid` と出て、もう一度聞かれる |
| `Creating a workers.dev subdomain for your account at https://….workers.dev. Ok to proceed?` | `yes` |

このあと `It may take a few minutes for DNS records to update.` と出る。実際に、置いてから数分は、アドレスにつながらなかった。

サブドメインの名前について。

- **アカウントに1つ。** これから置くすべてのワーカーの URL に入る。URL は `https://（ワーカーの名前）.（サブドメイン）.workers.dev` になる。
- **公開の記録に載る。** アドレスの証明書に、この名前が入る。自分の名前など、知られたくないものは避ける。
- **乱数にはならない。** ワーカーの名前は、この確かめが乱数で作る。サブドメインは、自分で決める。
- あとから、ダッシュボードの Workers & Pages で[変えられる](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)。

## 数字の見方

`check:02` は、最後に `expected` を出す。同じものが `02-on-account/.check/run-….json` に残る。これと、ダッシュボードを比べる。画面の言葉は、ここに書いたものと違うかもしれない。

| 比べるもの | ダッシュボードの場所 | `expected` の中 |
|---|---|---|
| 全体のリクエスト | Workers の使用量 | `totals.workerRequests` |
| Object ごとの行とリクエスト | Durable Objects → `Device` → Metrics。名前で絞れる | `devices` の1つずつ |
| 一覧の Object | Durable Objects → `Registry` → Metrics | `totals.registry…` |

- ダッシュボードの数え方は、1回動かしてわかった。`onDashboard` が、その数え方での見込み。
- Durable Objects の数字は、遅れて出る。落ち着くまで、約30分かかった。
- 1回動かすと、Workers のリクエストを約150回、Durable Objects のリクエストを約800回、書く行を約800行使う。

## 上限を確かめる

無料枠の1日10万リクエストが、WebSocket の1通を1回と数えて引かれるのか、20通で1回と数えて引かれるのかを見る。1つの Object に、何も保存しない通を15万通送り、どこで止まるかを記録する。

```
npm run limit:02 -- https://（控えた URL）
```

**1通を1回と数えていた場合、その日の Durable Objects のリクエストを使い切る。** 日本時間の朝9時に戻るまで、アカウントの Durable Objects は動かない。確かめ用のアカウントでだけ動かすこと。

## 守り

- 名前と鍵は、置くときに乱数で作る。`02-on-account/.check/` に残り、git には入らない。
- 鍵のない要求には、入口が「見つからない」と返す。Object には触らない。
- 鍵が設定されていないと、すべて断る。

## 手元での予行

```
npm run check:02:local
```

アカウントは要らない。約1分。黙ったとみなす時間を20秒に縮め、通数を減らしてある。

## 中身

| ファイル | 役目 |
|---|---|
| `src/index.js` | 鍵つきの入口。Object は確かめ 01 のものを使う |
| `setup.mjs` | 名前と鍵を、1回だけ乱数で作る |
| `account.mjs` | 機器の役をして、見込みの数を出す |
| `limit.mjs` | 上限まで送って、どこで止まるかを見る |
