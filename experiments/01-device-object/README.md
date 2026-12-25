# 確かめ 01: 1台に1つの Object

機器1台に Durable Object を1つ持たせる形を、手元で動かして確かめる。結果は [docs/research/check-01-device-object.ja.md](../../docs/research/check-01-device-object.ja.md)。

**鍵を確かめていない。インターネットに置かないこと。**

## 動かし方

```
cd experiments
npm install
npm run check:01
```

- 約1分かかる。Cloudflare のアカウントは要らない。
- 手元にサーバーを起動し、機器の役をして、結果を JSON で出し、サーバーを止める。ポートは 8791 と 9291 を使う。
- 時間の数字は、パソコンの混み具合で変わる。行数は変わらない。

## 中身

| ファイル | 役目 |
|---|---|
| `src/index.js` | 入口。機器の名前から Object を選んで渡す |
| `src/device.js` | 機器1台の Object。状態、接続、見張りのアラーム。3つの書き方を比べる |
| `src/registry.js` | 一覧の Object。オンラインかどうかの変わり目だけを受け取る |
| `check.mjs` | 機器の役をして、数字を出す |
