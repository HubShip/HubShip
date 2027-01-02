# 確かめ 44: 同じレコードを9つの形で持ち、書く行と読む行を比べる

結果は [docs/research/check-44-record-shapes.ja.md](../../docs/research/check-44-record-shapes.ja.md)。はじめの2つは、手元だけで動く。1分ほど。3つめ（`account.mjs`）は、アカウントに Worker を1つ置いて、終わったら消す。

```
cd experiments
npm run check:44
```

| ファイル | 役目 |
|---|---|
| `src/index.js` | SQLite の Durable Object。5台、1分ごと、30日の記録を、形ごとに入れて、HubShip がすることごとに、数えられた行を返す |
| `check.mjs` | 確かめの本体。形の名前を1つ渡すと、それだけを測る |
| `src/size.js`、`size.mjs` | 1行を大きさで区切るとき、何KBがよいか。`node size.mjs`。1分ほど |
| `src/account.js`、`account.mjs` | 1行の大きさを、Cloudflare の上で試す。`node account.mjs account`。3分ほど。途中で切れたら `node account.mjs delete` |
| `overflow.mjs` | いっぱいの行の途中に差し込むとき、後ろの行まで広がるか。数えるだけ。数秒 |
