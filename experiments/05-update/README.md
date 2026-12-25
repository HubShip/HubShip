# 確かめ 05: 更新のしくみ

持ち主の側に置く、小さな更新の処理を確かめる。配る側が署名した版の一覧を受け取り、決まりに沿って版を選び、ファイルを1つずつ確かめてから置く。合わないものがあれば、何も置かずに止まる。結果は [docs/research/check-05-update.ja.md](../../docs/research/check-05-update.ja.md)。

手元の確かめと、アカウントの確かめの2つがある。

## 手元で動かす

Cloudflare には、何も置かない。置く、調子を見る、戻すは、代わりの関数で受けている。

```
cd experiments
npm install
npm run check:05
```

- 数秒で終わる。Cloudflare のアカウントは要らない。
- 手元に、配る側の役をするサーバーを起動する。ポートは 8799 を使う。
- 鍵は、動かすたびに作り、終わると捨てる。

## 中身

| ファイル | 役目 |
|---|---|
| `release/sign.mjs` | 配る側。鍵を作る。版の一覧を作り、署名する |
| `thin/update.mjs` | 持ち主の側。一覧の署名を確かめ、版を選び、ファイルを確かめ、置く。本体のソースは入っていない |
| `thin/trusted.json` | 持ち主の側。配る場所と、信じる鍵 |
| `thin/wrangler.jsonc` | 持ち主の側。置くときの設定。確かめたファイルを、そのまま置く指定が入っている |
| `check.mjs` | 配る側の役をして、18の場面を流す |

`thin/` が、持ち主の置き場に入るものの全部。

## アカウントで動かす

Cloudflare の側の部品をつないで、動くかを見る。持ち主の置き場（Artifacts）、組み立て（Workers Builds）、始める URL（Deploy Hook）。Cloudflare にログインした人が動かす。途中に、ダッシュボードでしかできない操作がある。

置くのは、自分の版の番号を答えるだけの、小さなワーカー。鍵は付けていない。名前は乱数。

1. 置き場を作る。名前は `node setup.mjs` が乱数で決め、`05-update/.check/` に残す（Git には入らない）。

   ```
   cd experiments/05-update
   npx wrangler artifacts repos create "$(node setup.mjs)" --namespace default --default-branch main --json > .check/repo-create.json
   ```

   出力には、置き場のアドレスと、書き込める鍵（24時間有効）が入っている。画面に出さず、ファイルに受ける。

2. 中身を入れる。設定、更新の処理、組み立ての中で動かす点検（`account/build.mjs`）、配る側の代わりのフォルダ。

   ```
   cd experiments
   npm run push:05 -- 1
   ```

3. ダッシュボードで、組み立てをつなぐ。Workers & Pages で「アプリケーションを作成」から Artifacts を選び、置き場を選ぶ。
   - プロジェクトの名前は、置き場と同じ名前にする。`wrangler.jsonc` の名前と違うと、組み立てが失敗する。
   - 置くコマンド（Deploy command）を `node build.mjs` にする。組み立てのコマンドは、空のまま。
4. 組み立ての記録のうち、`[check 05]` で始まる行を読む。版 1.0.0 が置かれるはず。
5. 修正が出たことにする。`npm run push:05 -- 2`。書き込むと、組み立てが始まり、1.0.1 に上がるはず。
6. ダッシュボードで Deploy Hook を作り、その URL に POST する。書き込まなくても、組み立てが始まるか。新しい版がないので、「何もしない」で終わるはず。URL は鍵と同じ。人に見せない。
7. こわれた版が出たことにする。`npm run push:05 -- 3`。1.0.2 は、違う番号を答える。置いたあとの確かめで気づき、1.0.1 に戻るはず。
8. 同じものを、もう一度書き込む。`npm run push:05 -- 3`。組み立ては始まるが、1.0.2 は「ここで一度戻した版」なので、置かないはず。答えは 1.0.1 のまま。
9. 配る側が、その先の修正を出したことにする。`npm run push:05 -- 4`。1.0.2 は一覧に残ったまま。1.0.3 に上がるはず。
10. 終わったら、ワーカーを消し（`npx wrangler delete --name （名前）`）、置き場を消す（`npx wrangler artifacts repos delete （名前） --namespace default`）。空の名前空間（`default`）は残る。`05-update/.check/` の `repo-create.json` と `address` も消す。

6 のほかは、アカウントで動いた。6（Deploy Hook）は、確かめずに片づけた。

| ファイル | 役目 |
|---|---|
| `account/push.mjs` | 置き場に入れる中身を作り、Git で書き込む。鍵は、コマンドの引数に出さない |
| `account/build.mjs` | 組み立ての中で動く。いまの版と、ここで戻した版を Cloudflare にたずね、`update.mjs` に選ばせ、置き、答えなければ戻す。動いている場所のことも書き出す |
| `setup.mjs` | 乱数の名前を、1回だけ作る |
