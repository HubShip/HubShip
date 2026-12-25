# 確かめ 14: 何を、どの Object に持たせるか

結果は [docs/research/check-14-where-things-live.ja.md](../../docs/research/check-14-where-things-live.ja.md)。

```
cd experiments
npm install
npm run check:14            # 5つの使い道を、4つの置き方で。1〜2分
node 14-shapes/check.mjs shops factory:30     # 選んで動かす
SHAPES=place,near node 14-shapes/check.mjs factory:100
```

手元だけで動く。時計を早回しにした模擬で、数えるためのもの。作り方の見本ではない。

| ファイル | 役目 |
|---|---|
| `src/hub.js` | 小さな確かめ用のワーカー。部品は1回だけ書き、住む所だけを変える |
| `src/plays.js` | 5つの使い道の1日と、その確かめ |
| `src/worker.js` | 1日を流して、数える |
