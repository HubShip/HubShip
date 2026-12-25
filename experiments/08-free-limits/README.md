# 確かめ 08: 無料枠の上限に当てる

Durable Objects の1日の無料枠に、わざと当てる。何が数えられて、当たると何が止まり、いつ戻るかを見る。結果は [docs/research/check-08-free-limits.ja.md](../../docs/research/check-08-free-limits.ja.md)。

**アカウントの Durable Objects が、その日は使えなくなることがある。** 戻るのは、UTC の0時（日本時間の9時）。確かめ用のアカウントでだけ動かす。

## 動かす

Cloudflare にログインした人が動かす。名前と鍵は、`node setup.mjs` が乱数で作り、`08-free-limits/.check/` に残す（Git には入らない）。

```
cd experiments
npm install
npm run deploy:08
```

置いたときに出るアドレスを、`08-free-limits/.check/address` に1行で書く。あとは、段を1つずつ流し、結果を読んでから次を決める。

| コマンド | すること |
|---|---|
| `npm run limit:08 -- arm 60000` | WebSocket の1通ごとに、アラームを1回掛け直す。行は書かない |
| `npm run limit:08 -- rows 45000` | SQL の行を書く。1回の要求で5,000行 |
| `npm run limit:08 -- messages 2600000` | 何も保存しない通を送る |
| `npm run limit:08 -- watch 30` | 1分おきに30分、何が動くかをたずねる。変わったら、3分後に終わる |
| `npm run limit:08 -- until 09:20` | 5分おきに、その時刻までたずねる。枠が戻るところを見る |
| `node 08-free-limits/hold.mjs until 09:30` | 3本の WebSocket を、その時刻までつないだままにする。切れるたびに書き残す |
| `node 08-free-limits/wake.mjs until 09:30` | 5分黙ってから1通送り、眠った Object が起きて答えるまでの時間を測る。その時刻までくり返す |
| `node 08-free-limits/day2.mjs` | 2日め。枠が戻るのを待ち、アラームだけ、行だけ、通だけ、の順に、自分で進む。約2時間半 |
| `node 08-free-limits/requests.mjs` | Worker の1日10万リクエストに当てる。鍵なしの要求を7万回、そのあと鍵つきの要求を、断られるまで。**その日は、アカウントのワーカーが全部止まる** |

終わったら消す。

```
npm run delete:08
```

## 中身

| ファイル | 役目 |
|---|---|
| `src/index.js` | 入口と、Object が1種類。数えられるものを、1つずつ別々に行える。何もしない、アラームを掛ける、行を書く、行を読む。失敗は、文のまま返す |
| `limit.mjs` | 段を流す。段の前後に、「何が動くか」を1行で書き出す。記録は `.check/log.jsonl` |
| `hold.mjs` | つないだままにする3本。何も送らない、50秒ごとに1通、30秒ごとに ping |
| `wake.mjs` | 眠った Object が起きる時間。記録は `.check/wake.jsonl` |
| `day2.mjs` | 2日めの通し。止まる前に接続を開いておき、止まったあと、その接続から Object の中の様子を聞く。記録は `.check/day2.jsonl` |
| `requests.mjs` | Worker のリクエストの上限。断られたときに機器が受け取るもの（状態、大きさ）を書き残す。記録は `.check/requests.jsonl` |
| `setup.mjs` | 乱数の名前と鍵を、1回だけ作る |

「何が動くか」の1行は、次のものを別々に見る。

| 名前 | 見るもの |
|---|---|
| `worker` | Worker だけで答える要求 |
| `plain` | Object への要求。何も保存しない |
| `read` | Object の中で、行を読む |
| `write` | Object の中で、行を1つ書く |
| `alarm` | Object の中で、アラームを1回掛ける |
| `fresh` | まだない名前の Object を、新しく起こす |
| `other` | 同じアカウントの、別のワーカーの Object（確かめ 02 が置いてあるとき） |
| `device` | つないだままの WebSocket に、1通送る |
