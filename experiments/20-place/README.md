# 確かめ 20: 「1つの場所に、1つの Object」を、本物で動かす

結果は [docs/research/check-20-one-place.ja.md](../../docs/research/check-20-one-place.ja.md)。

```
cd experiments
npm install
npm run check:20            # 途中で何度もメモリから追い出しながら、10個の場面。約15秒
npm run check:20:account    # 同じ場面を、アカウントで（自分で眠るのを待つ）。約2分。終わるとワーカーを消す
npm run night:20            # 30台を本当の速さで、10時間。値が1つずつあるかを数える
npm run demo:20 shops       # 触れるデモ。home、field、mountain、shops、factory
```

`check:20` と `demo:20` は、手元だけで動く。何も外へ出ない。デモは、表示された URL をブラウザで開く。分が秒になっている。止めると、何も残らない。

| ファイル | 役目 |
|---|---|
| `src/place.js` | 1つの Object に、場所の全部 |
| `src/judge.js` | 知らせの判定（確かめ 15 の、すすめる形） |
| `src/keys.js` | 端末の鍵と、加わるための鍵 |
| `src/index.js` | 入口。持ち主の道は、確かめ用の仮のもの |
| `src/account.js`、`account.mjs`、`night.mjs` | アカウントに置くとき。起きた回数を1行ずつ残す |
| `demo.mjs`、`look.mjs` | 端末のまね。本物の Chrome で開いて、写真を撮る |
