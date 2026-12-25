# 確かめ 25: ワーカーを1つ置いただけで、画面はどこまでいけるか

結果は [docs/research/check-25-standard.ja.md](../../docs/research/check-25-standard.ja.md)。

```
cd experiments
npm run check:25:local     # 手元だけ。ブラウザ（Chrome）を使う。約4分
npm run deploy:25          # アカウントに置く（ワーカー1つ。名前は乱数）
npm run check:25           # 置いたものに向けて、同じことをする。約6分
npm run delete:25          # 置いたものを消す
```

アドレスと鍵は `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `src/index.js` | 入口と、値を持つ Object。値を渡す口と、つないだままの接続 |
| `public/board/index.html` | 画面。値は入っていない。値を取ってきて描く、絞り込む、届いた値を足す |
| `check.mjs` | 確かめの本体。ブラウザを動かし、Cloudflare の記録と突き合わせる |
