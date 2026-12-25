# 確かめ 06: 計算の時間に収まるか

無料のプランでは、Worker が1回の要求で使える計算の時間は 10ミリ秒。画面に入るときの確かめや、知らせの用意が、そこに何回入るかを測る。結果は [docs/research/check-06-cpu-time.ja.md](../../docs/research/check-06-cpu-time.ja.md)。

鍵つきの入口の後ろに置く。鍵のない要求には、何もせずに「見つからない」と答える。

## 手元で動かす

```
cd experiments
npm install
npm run check:06:local
```

- 1分かからない。Cloudflare のアカウントは要らない。ポートは 8796 と 9296 を使う。
- 出る時間は、このパソコンのもの。どの部品が重いかの目安にしかならない。

## アカウントで動かす

Cloudflare にログインした人が動かす（`npx wrangler login` を済ませておく）。

```
cd experiments
npm run deploy:06
npm run check:06 -- https://（表示されたアドレス）
```

1. `deploy:06` は、乱数の名前と鍵を作って置く。名前と鍵は `06-cpu-time/.check/` に残る（Git には入らない）。
2. `check:06` は、部品ごとに、回数を増やしながら要求を出す。そのあと、上限を超える要求を80回続ける。約3分かかる。
3. 出す要求は約150回。Durable Objects のリクエストは約10回。
4. 終わったら `npm run delete:06` で消す。

計算の時間の読み方。

- Worker は、自分で時間を測れない。Cloudflare の上では、計算している間、時計が止まっている。
- `check:06` は、動いている間、`wrangler tail` で Cloudflare の記録を受け取り、要求ごとの計算の時間（`cpuMs`）を結果に入れる。ログインしている人の権限を使う。
- `wrangler tail` で、計算の時間が取れた。1ミリ秒未満は、0 と出る。続けて出した要求の記録は、ほとんど間引かれる。そのため、要求を1秒おきに出している。
- 受け取った記録は、そのまま `06-cpu-time/.check/` に残る。アドレスや、送った側の IP アドレスが入っている。人に渡さない。
- 止められた要求は、503 と `Worker exceeded resource limits` で返る。
- 置いた直後の1〜2分は、Cloudflare 自身のエラーがまれに混ざる。スクリプトは、入口が15回続けて正しく答えるまで待つ。

## 中身

| ファイル | 役目 |
|---|---|
| `src/work.js` | 測る部品。署名の確かめ（HMAC、ECDSA、Ed25519、RSA）、知らせ1通の用意、パスワードの確かめ、ハッシュ、設定の読み書き |
| `src/index.js` | 鍵つきの入口。同じ部品を、Worker の中でも、Durable Object の中でも動かせる |
| `setup.mjs` | 乱数の名前と鍵を、1回だけ作る |
| `check.mjs` | 要求を出し、かかったものを集める |
