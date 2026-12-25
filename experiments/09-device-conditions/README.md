# 確かめ 09: 小さな機器から見た、無料の URL

マイコンは、パソコンよりできることが少ない。古い TLS、小さなメモリ、遅い計算。workers.dev の URL が、そういう機器に何を求めるかを、パソコンから条件をまねて確かめる。本物のマイコンでの確かめの代わりにはならない。結果は [docs/research/check-09-device-conditions.ja.md](../../docs/research/check-09-device-conditions.ja.md)。

## 動かす

Cloudflare にログインした人が動かす。名前と鍵は、`node setup.mjs` が乱数で作り、`09-device-conditions/.check/` に残す（Git には入らない）。

```
cd experiments
npm install
npm run deploy:09
```

置いたときに出るアドレスを、`09-device-conditions/.check/address` に1行で書く。

- `/seen` は、要求がどう届いたかを返す。暗号化されていたか、TLS の版、HTTP の版、本文の大きさ。
- `/strict` は、暗号化されていない要求を断る（426）。
- TLS の版、暗号の組み合わせ、証明書の大きさは、`openssl s_client` で見る。
- つないだまま黙っていられる時間は、`node 09-device-conditions/keepalive.mjs`（約50分）。
- WebSocket をつないだままにできる時間は、確かめ 08 の `hold.mjs`。

終わったら消す。

```
npm run delete:09
```

## 中身

| ファイル | 役目 |
|---|---|
| `src/index.js` | 入口だけ。鍵つき。届いた要求のようすを返す |
| `keepalive.mjs` | 1本の HTTPS の接続で、間をあけて要求を出す。同じ接続がまだ使えるかを見る |
| `setup.mjs` | 乱数の名前と鍵を、1回だけ作る |
