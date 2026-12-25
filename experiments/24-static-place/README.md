# 確かめ 24: 値を、開いても数に入らない場所に置けるか

結果は [docs/research/check-24-static-place.ja.md](../../docs/research/check-24-static-place.ja.md)。

どれも、Cloudflare のアカウントに置く（名前は乱数）。終わったら、消す。

```
cd experiments
npm run static:24     # ファイルだけのワーカーを置き、11回置き直す。約5分
npm run push:24       # 確かめ用のワーカーを置き、Git の置き場を作って、書き込む。約1分
npm run delete:24     # 置いたものを全部消す
```

アドレスと鍵は `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `check.mjs` | 確かめの本体 |
| `src/pusher.js` | 確かめ用のワーカー。Git の書き込みを自分で組み立てて、置き場に送る |
