# 確かめ 30: 表の形で、書く行の数え方は変わるか。前の時点へ、戻せるか

結果は [docs/research/check-30-rows-and-restore.ja.md](../../docs/research/check-30-rows-and-restore.ja.md)。

```
cd experiments
npm run check:30:local   # 手元で（wrangler dev）
npm run deploy:30        # アカウントに置く（ワーカー1つ。名前は乱数）
npm run check:30         # 置いたものに聞く。約1分
npm run delete:30        # 置いたものを消す
```

アドレスと鍵は `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `src/index.js` | ワーカー1つと、SQLite の Durable Object 1種類。表を6通りの形で作り、1行を足す・変える・置きかえる・読む・消すときに、Cloudflare が数えた行を返す。ほかに、いまの時点の名前をもらう口、その時点へ戻す口 |
| `check.mjs` | 確かめの本体 |
