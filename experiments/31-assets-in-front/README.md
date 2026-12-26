# 確かめ 31: 変わらないファイルを前に置くと、でたらめな道で、Worker は動かずに済むか

結果は [docs/research/check-31-assets-in-front.ja.md](../../docs/research/check-31-assets-in-front.ja.md)。

```
cd experiments
npm run check:31:local   # 手元で（wrangler dev）。設定を7通り、順に。約2分
npm run check:31         # アカウントに置いて、聞いて、消す（ワーカー1つ。名前は乱数。設定ごとに置き直す）。約5分
npm run delete:31        # 途中で切れたときに、置いたものを消す
```

アドレスと鍵は `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `site/` | 変わらないファイル3つ（入口のページ、「ない」のページ、スクリプト） |
| `src/index.js` | ワーカー。出す答えの全部に、`x-ran: worker` の印を付ける。印のない答えは、ワーカーを動かさずに出たもの |
| `check.mjs` | 確かめの本体。設定を7通りに変えて、10通りの要求を送り、ワーカーが動いたかを表にする |
