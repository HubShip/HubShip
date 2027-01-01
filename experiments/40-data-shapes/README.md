# 確かめ 40: 同じ記録を4つの形で残し、同じ問いで、書く行と読む行を比べる

結果は [docs/research/data-from-zero.ja.md](../../docs/research/data-from-zero.ja.md)。手元だけで動く（アカウントには置かない）。

```
cd experiments
npm run check:40
```

| ファイル | 役目 |
|---|---|
| `src/index.js` | SQLite の Durable Object。20台、5分ごと、90日の記録を、4つの形で入れて、問いごとに、数えられた行を返す |
| `check.mjs` | 確かめの本体 |
