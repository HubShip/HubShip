# 確かめ 10: 置き直しと、つないだままの接続

機器がつないでいるあいだに、新しい版を置く。接続が切れるか、新しいコードがいつ答えはじめるか、Object のメモリが消えるかを見る。結果は [docs/research/check-10-live-update.ja.md](../../docs/research/check-10-live-update.ja.md)。

きっかけは、[確かめ 08](../08-free-limits/README.md) のワーカーを置き直しても、つないだままの接続が切れなかったこと。Cloudflare は、Durable Objects のコードの更新を、既定で最大300秒おくらせる（[公式](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/)）。

## 動かす

Cloudflare にログインした人が動かす。名前と鍵は、`node setup.mjs` が乱数で作り、`10-live-update/.check/` に残す（Git には入らない）。アドレスは、確かめ 08 のアドレスから作る（同じアカウントなら、ちがうのは名前だけ）。`.check/address` に1行で書いてもよい。

```
cd experiments
npm install
npm run live:10
```

置くところから、自分で進む。約16分。Durable Objects が上限で止まっている日は、戻るまで30秒おきに待つ。終わったら消す。

```
npm run delete:10
```

手元での通し稽古（`wrangler dev` を立ち上げ直すだけで、何も測らない）。

```
LIVE_LOCAL=1 node 10-live-update/live.mjs
```

## 見るもの

つないだままにする接続は5本。1本に、Object が1つ。

| 名前 | つなぎ方 | 送るもの |
|---|---|---|
| silent | 眠れる WebSocket（`acceptWebSocket`） | 何も送らない。段の終わりに1通 |
| minute | 眠れる WebSocket | 1分に1通。1分に1回知らせる機器のまね |
| busy | 眠れる WebSocket | 5秒に1通。Object は眠れない |
| plain | ふつうの WebSocket（`accept`） | 5秒に1通 |
| plain-quiet | ふつうの WebSocket | 何も送らない。段の終わりに1通 |

外からも、ずっとたずねる。入口だけ（2秒おき）。busy の Object と、まだ一度も作られていない Object（5秒おき）。置き直しをまたぐ、100秒かかる要求（段ごとに1つ）。

置き直しは3通り。

| 段 | 置き方 | 見張る時間 |
|---|---|---|
| baseline | 置かない。接続と、長い要求が、それだけでどうなるか | 2分 |
| default | 何も付けない（おくらせる。最大300秒） | 7分 |
| immediate | `--durable-objects-code-update-mode immediate` | 2分半 |
| deferred-30s | `--durable-objects-code-update-mode deferred 30s` | 2分半 |

どの答えにも、書いたコードの版（`version`）、その Object がメモリの上に作られた時刻（`born`）、作られてから答えた数（`count`）、接続を受けたコードの版（`openedBy`）が入る。版は、置くときに `--define` で埋める。

## 中身

| ファイル | 役目 |
|---|---|
| `src/index.js` | 入口と、Object が1種類。眠れる WebSocket と、ふつうの WebSocket の両方を受ける |
| `live.mjs` | 置く、つなぐ、たずねる、を1本で行う。記録は `.check/live.jsonl` |
