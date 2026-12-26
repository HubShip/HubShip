# 確かめ 32: 場所を置く地域は、選べるか

結果は [docs/research/check-32-where-a-place-lives.ja.md](../../docs/research/check-32-where-a-place-lives.ja.md)。

```
cd experiments
npm run check:32:local   # 手元で（wrangler dev）。頼みが通るか、だけ。どこにできるかは、分からない
npm run check:32         # アカウントに置いて、聞いて、消す（ワーカー1つ。名前は乱数）。約1分
npm run delete:32        # 途中で切れたときに、置いたものを消す
```

アドレスと鍵は `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `src/index.js` | ワーカー1つと、Durable Object 1種類。頼み（`hint`）か、範囲の決まり（`in`）を付けて Object を呼び、Object が、いま動いている拠点の記号を返す |
| `check.mjs` | 確かめの本体。9つの地域の頼み、2つの範囲の決まり、知らない名前を、順に試す |
