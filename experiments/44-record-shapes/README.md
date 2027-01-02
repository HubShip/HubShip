# 確かめ 44: 同じレコードを9つの形で持ち、書く行と読む行を比べる

結果は [docs/research/check-44-record-shapes.ja.md](../../docs/research/check-44-record-shapes.ja.md)。手元だけで動く（アカウントには置かない）。1分ほど。

```
cd experiments
npm run check:44
```

| ファイル | 役目 |
|---|---|
| `src/index.js` | SQLite の Durable Object。5台、1分ごと、30日の記録を、形ごとに入れて、HubShip がすることごとに、数えられた行を返す |
| `check.mjs` | 確かめの本体。形の名前を1つ渡すと、それだけを測る |
| `src/size.js`、`size.mjs` | 1行を大きさで区切るとき、何KBがよいか。`node size.mjs`。1分ほど |
