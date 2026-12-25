# 確かめ 27: Node 入りのアプリから、置いたあとの世話ができるか

結果は [docs/research/check-27-app.ja.md](../../docs/research/check-27-app.ja.md)。

```
cd experiments/27-app
node app.mjs <置き場> status                      # いま動いている版を見る
node app.mjs <置き場> update <配布のフォルダ> <版>   # 新しい版を置く
node app.mjs <置き場> back                        # 前の版に戻す
node app.mjs <置き場> code                        # はじめの合言葉を作り直す
node app.mjs <置き場> remove                      # 消す

NODE_FOR_APP=<公式の Node の実行ファイル> node pack.mjs   # Node ごと、1つの実行ファイルに固める
.check/build/hubship-app <置き場> status                 # 固めたものを、同じ引数で動かす
```

- `<置き場>` は、`state.json`（アカウント、鍵、ワーカーの名前、アドレス、更新用の入口）のあるフォルダ。確かめでは、[確かめ 26](../26-temporary-place/) の仮のアカウントのものを `.check/` に置いた。Git には入らない。
- wrangler も npm も使わない。Node にはじめからあるものと、Cloudflare への HTTP の呼び出しだけ。
- 鍵と合言葉は、画面に出ない。

| ファイル | 役目 |
|---|---|
| `app.mjs` | アプリの中身にあたる道具。見る、更新する、戻す、合言葉を作り直す、消す |
| `pack.mjs` | `app.mjs` と Node を、1つの実行ファイルに固める |
