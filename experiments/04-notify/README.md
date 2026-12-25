# 確かめ 04: 独自ドメインなしで、持ち主に知らせる

Worker だけで、ブラウザの通知（Web Push）を送る。ライブラリも、外のサービスのアカウントも使わない。結果は [docs/research/check-04-notify.ja.md](../../docs/research/check-04-notify.ja.md)。

**鍵を確かめていない。インターネットに置かないこと。**

## 動かし方

```
cd experiments
npm install
npm run check:04
```

- 1分かからない。Cloudflare のアカウントも、ブラウザも要らない。
- 手元にサーバーを起動し、スクリプトがブラウザの役と push サービスの役をする。結果を JSON で出し、サーバーを止める。ポートは 8795、8798、9295 を使う。
- 外には、何も送らない。

## 本物のブラウザで試す

同じパソコンのブラウザなら、アカウントに置かなくても試せる。ブラウザは、`localhost` を HTTPS と同じ扱いにする。

```
cd experiments
npm run serve:04
```

1. ブラウザで `http://localhost:8795/` を開く。
2. 「この端末で知らせを受け取る」を押し、通知を許可する。
3. 「試しに送る」を押す。通知が出れば、届いている。
4. 終わったら、端末で Ctrl+C を押して止める。

- `Registration failed - push service not available` と出たら、そのブラウザには push サービスが付いていない。エディタに組み込まれたブラウザなどが、そうなる。Chrome か Firefox で開き直す。Linux の Chrome では、通知が出た。
- このとき、手元のサーバーが、ブラウザの会社の push サービス（Google、Mozilla、Apple、Microsoft）へ、暗号にした知らせを送る。
- 送る側の連絡先は、`wrangler.jsonc` の `CONTACT`。見本のアドレスのままで断られたら、`npx wrangler dev --port 8795 --var CONTACT:mailto:（自分のアドレス）` で起動し直す。自分のアドレスは、ファイルに書かない。
- 登録は、ブラウザに残る。消すには、ブラウザの設定で、`localhost:8795` の通知の許可を取り消す。
- iPhone では、この手順は使えない。パソコンの `localhost` に、iPhone からは HTTPS でつなげない。

## 中身

| ファイル | 役目 |
|---|---|
| `src/webpush.js` | 知らせを暗号にする（RFC 8291）。送る側の名乗りを作る（RFC 8292）。Web Crypto だけで書いた |
| `src/owner.js` | 持ち主の Object。送る側の鍵と、登録したブラウザを持つ。知らせを送り、いらなくなった登録を消す |
| `src/index.js` | 入口。登録するページと、通知を出す Service Worker も、ここにある |
| `check.mjs` | ブラウザの役と push サービスの役をして、届いたものを確かめる |
