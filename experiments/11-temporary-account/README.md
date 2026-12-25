# 確かめ 11: ログインなしで、仮のアカウントに置く

Cloudflare には、ログインせずに仮のアカウントへ置き、あとで本人が引き取る道がある（[公式](https://developers.cloudflare.com/workers/platform/claim-deployments/)）。初めての人が、アカウントを作る前に、動くものを見られるか。結果は [docs/research/check-11-temporary-account.ja.md](../../docs/research/check-11-temporary-account.ja.md)。

## 動かす前に

- **Cloudflare の利用規約とプライバシーポリシーに、同意したことになる。** `wrangler deploy --temporary` は、動かした人の同意として扱う。この道具は、`--accept-terms` を付けないと動かない。
- **引き取り用の URL は、鍵と同じ。** 持っている人なら誰でも、そのアカウントを引き取れる。この道具は、画面に出さない。作業用のフォルダの `deploy-1.out`（持ち主だけが読める）に残る。
- **保存されている wrangler のログインは、使わないし、変えない。** wrangler に、空の設定のフォルダを別に渡し、このプロジェクトの外のフォルダで動かす。`--temporary` は、ログインしていると使えない。
- 引き取らなければ、60分でアカウントごと消える。

## 動かす

```
cd experiments
npm install
npm run try:11 -- --accept-terms
```

置くのは、[確かめ 10](../10-live-update/README.md) の小さなワーカー（Durable Object が1種類、WebSocket、鍵）。名前と鍵は、乱数で作る。

| 順番 | すること |
|---|---|
| 1 | ログインがないことを確かめる。あれば、止まる |
| 2 | `--temporary` なしで置く。断られ方を見る |
| 3 | `--temporary` で置く。かかった時間と、できた名前の形を見る |
| 4 | 置いた直後と、1分後に、動くかを見る。Worker、Durable Object、WebSocket、暗号化しない HTTP |
| 5 | もう一度置く。同じアカウントが使われるか |
| 6 | 一覧のコマンドが、`--temporary` で動くか |

同じ仮のアカウントでもう一度動かすには、作業用のフォルダを渡す。

```
TEMP11_DIR=<1行めに出たフォルダ> npm run try:11 -- --accept-terms
```
