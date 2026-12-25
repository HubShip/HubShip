# 確かめ 23: 集めた値を画面で見るとき、値をどこから出せるか

結果は [docs/research/check-23-dashboard.ja.md](../../docs/research/check-23-dashboard.ja.md)。

```
cd experiments
npm run check:23:local     # 手元だけ。ブラウザ（Chrome）も使う。数分
npm run deploy:23          # アカウントに置く（ワーカー2つ、キー・バリューの置き場1つ。名前は乱数）
npm run check:23           # 置いたものに向けて確かめる
npm run delete:23          # 置いたものを全部消す
```

アドレスと鍵は `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `src/index.js` | 鍵つきのワーカーと、値を持つ Object。取り出す、まとめを作る、置く、を1つずつ試す口がある |
| `src/viewer.js` | 2つめのワーカー。1つめの入口を通す道と、Object を直接読む道 |
| `public/static/page.html` | 一緒に配るファイル |
| `check.mjs` | 確かめの本体 |
