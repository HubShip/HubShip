# 確かめ 19: ボタンから照明まで、まとまりに届くまで

結果は [docs/research/check-14-where-things-live.ja.md](../../docs/research/check-14-where-things-live.ja.md)。

```
cd experiments
npm install
npm run reach:19            # アカウントに置いて、測って、消す。約2分
npm run reach:19:local      # 手元での通し稽古
npm run delete:19           # 途中で止めて、残ったとき
```

Cloudflare にログインした人が動かす。名前と鍵は、乱数で作って `.check/` に残す（Git には入らない）。Durable Objects のリクエストを、数千回使う。
