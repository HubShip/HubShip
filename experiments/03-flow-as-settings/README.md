# 確かめ 03: 設定として持った流れを動かす

流れを、決まった部品（待つ、確かめる、送る、分ける）を並べた設定として持ち、共通の1つのしくみで動かす。同じ設定を、2通りの動かし方で流して比べる。結果は [docs/research/check-03-flow-as-settings.ja.md](../../docs/research/check-03-flow-as-settings.ja.md)。

鍵つきの入口の後ろに置く。鍵のない要求には、何もせずに「見つからない」と答える。

## 手元で動かす

```
cd experiments
npm install
npm run check:03
```

- 約1分かかる。Cloudflare のアカウントは要らない。
- 手元にサーバーを起動し、6つの場面を2通りで流し、結果を JSON で出し、サーバーを止める。ポートは 8794 と 9294 を使う。

## アカウントで動かす

Cloudflare にログインした人が動かす（`npx wrangler login` を済ませておく）。

```
cd experiments
npm run deploy:03
npm run check:03 -- https://（表示されたアドレス）
```

1. `deploy:03` は、乱数の名前と鍵を作って置く。名前と鍵は `03-flow-as-settings/.check/` に残る（Git には入らない）。Workflow は `check-03-flow` という名前でできる。
2. `check:03` にアドレスを渡すと、同じ6つの場面を、置いたものに流す。1〜2分かかる。
3. 使うのは、要求が約500回（進み具合を0.2秒おきに見るため）、Workflows のステップが約20。
4. 行とステップの数は、結果に出ない。手元では、ワーカーのメモリで数えていたため。ダッシュボードの Workflows と Durable Objects で読む。
   エンジンの側の記録は、`npx wrangler workflows instances describe check-03-flow （流れの名前）` で読める。
5. 終わったら `npm run delete:03` で消す。Workflow が残ったら、`npx wrangler workflows delete check-03-flow` で消す。

見たいこと。

- 6つの場面が、手元と同じ結果になるか。とくに、早すぎる返事を、本物の Workflows が取っておくか。
- 待つこと、眠ることが、1日3,000ステップに数えられるか。
- 止めてから、止まるまでの時間。

## 中身

| ファイル | 役目 |
|---|---|
| `src/flow.js` | 設定の読み方。2通りの動かし方が、同じものを使う |
| `src/thing.js` | もの1つの Object。状態、設定、経過を持ち、Event を受ける。自分で流れを進めるしくみも、ここにある |
| `src/runner.js` | Cloudflare Workflows で進めるしくみ。1つのクラスが、どの設定も動かす |
| `src/index.js` | 入口 |
| `check.mjs` | 場面を流して、結果と費用を出す。流す設定も、ここにある |
| `setup.mjs` | アカウントに置くときの、乱数の名前と鍵を、1回だけ作る |
