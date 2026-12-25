# 確かめ 29: はじめのリンクを出し直したあとも、更新が通るか

結果は [docs/research/check-29-update-after-code.ja.md](../../docs/research/check-29-update-after-code.ja.md)。

```
cd experiments
npm run check:29      # アカウントに置いて、通しで流して、消す。約15分
```

- 置くのは、ワーカー1つ（名前は乱数）。終わると、自分で消す。途中で止めても、消してから終わる。
- 使うのは、持ち主の側の処理（[owner/site.mjs](../../owner/site.mjs)）そのものと、このパソコンで組み立てて署名した版。
- 名前、鍵、アドレスは `.check/` に入り、画面には出ない。Git にも入らない。

| ファイル | 役目 |
|---|---|
| `check.mjs` | 確かめの本体。置く → はじめのリンクを出し直す → 更新 → もう一度出し直す → こわれた版 → もう一度更新 → 消す |
