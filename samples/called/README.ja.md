# 見本: Workflow から呼ばれるプログラム

[English](README.md)

Workflow の `call` の相手を、自分で書くときの見本。1つのファイル（[src/index.js](src/index.js)）で、守ることが3つ入っている。

1. **入れるのは、Workflow だけ。** 両方が知っている長い乱数（`TOKEN`）で確かめる。
2. **同じ Step が2回届いても、動くのは1回。** 答えが途中で消えると、同じ `Idempotency-Key` で、もう一度届く。
3. **答え方で、次が決まる。** 200 番台は「済んだ」。500 番台・429・408 は、あとでやり直される。ほかは、そこで終わり。

## 使う

1. `TOKEN` にする長い乱数を作る。`npx wrangler secret put TOKEN` で、このプログラムに持たせる。
2. 置く: `npx wrangler deploy`。`wrangler.jsonc` の `name` は、推測されない名前に変えておく。
3. 本体の画面の「全体」→「ほかのサービス」で、このプログラムのあて先（`….workers.dev`）を認め、同じ乱数を Secret `called_token` として預ける。
4. Workflow の Step に書く:

```json
{ "call": { "url": "https://<あて先>/", "headers": { "Authorization": "Bearer {{secret.called_token}}" }, "body": { "text": "{{value}}" } } }
```

端末の様子も読みたいときは、画面の「この場所」→「自分のプログラム用の鍵」で「見る」だけの鍵を作り、そのアドレス（`/devices` の前まで）を `PLACE` に入れる。

同じ Cloudflare のアカウントの、別のワーカーからでも呼べる（アカウントで確かめた。[確かめ 13](../../docs/research/check-13-core-on-account.ja.md) の8章）。
