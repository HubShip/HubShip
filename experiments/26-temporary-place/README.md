# 確かめ 26: 配る側が、仮のアカウントに置けるか

結果は [docs/research/check-26-temporary-place.ja.md](../../docs/research/check-26-temporary-place.ja.md)。

```
cd experiments
npm run place:26      # 仮のアカウントを1つ作り、確かめ用のワーカーを置く。約40秒
npm run hub:26        # 同じ仮のアカウントに、HubShip の本物のワーカー（core/）を置く。約20秒
npm run puzzle:26     # パズルを、ブラウザ（Chrome）で解く時間を測る。何も送らない
npm run look:26       # まだあるか、見る
npm run remove:26     # 置いたワーカーを消す（仮のアカウントは、60分で消える）
```

- `place:26` は、Cloudflare に「利用規約とプライバシーポリシーに同意する」と送る。流す前に、その2つを読むこと。
- wrangler も、ログインも、使わない。ふつうの HTTP の呼び出しだけ。配る側の取り次ぎのサーバーがすることを、まねている。
- 仮のアカウントの鍵、引き取りのリンク、アドレス、ワーカーの鍵は `.check/` に入り、画面には出ない。Git にも入らない。引き取りのリンクは、鍵と同じに扱う。

| ファイル | 役目 |
|---|---|
| `check.mjs` | 確かめの本体。置くワーカーは、[確かめ 25](../25-standard/) のものと、`core/` |
