# 確かめ 28: 値を見るときの回数を、もっと減らせるか

結果は [docs/research/check-28-fewer-counts.ja.md](../../docs/research/check-28-fewer-counts.ja.md)。

```
cd experiments
npm run deploy:28     # アカウントに置く（ワーカー1つ。名前は乱数）
npm run check:28      # 4通りの聞き方で、値を取る。約3分
npm run delete:28     # 置いたものを消す
```

アドレスと鍵は `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `src/index.js` | [確かめ 25](../25-standard/) のワーカーに、口を2つ足したもの。いくつかの期間をまとめて返す口と、つないだままの線で聞かれて答える口 |
| `check.mjs` | 確かめの本体 |
