# 確かめ 07: スマホで起きたことを、きっかけにする

スマホが送ってくるもの（「着いた」「出た」など）を受け取り、どのアプリから来ても同じ形の Event にする。結果は [docs/research/check-07-phone-trigger.ja.md](../../docs/research/check-07-phone-trigger.ja.md)。

鍵つきの入口の後ろに置く。鍵のない要求には、何もせずに「見つからない」と答える。

## 手元で動かす

```
cd experiments
npm install
npm run check:07
```

- 数秒で終わる。Cloudflare のアカウントも、スマホも要らない。ポートは 8797 と 9297 を使う。
- スクリプトが、OwnTracks の役と、スマホのオートメーションの役をする。

## 本物のスマホで試す

スマホからつなぐには、アカウントに置く必要がある。Cloudflare にログインした人が動かす。

```
cd experiments
npm run deploy:07
npm run check:07 -- https://（表示されたアドレス）
```

- 乱数の名前と鍵を作って置く。名前と鍵は `07-phone-trigger/.check/state.json` に残る（Git には入らない）。
- `check:07` にアドレスを渡すと、スクリプトがスマホの役をして、置いたものに送る。ここまでは、アカウントで動いた。本物のスマホでは、まだ試していない。この機能を作る段階で試す。
- 鍵は、スマホに自分で写す。人に見せない。

OwnTracks（iPhone、Android）で試すとき。

1. アプリの設定で、モードを HTTP にする。
2. URL に `https://（表示されたアドレス）/in/owntracks` を入れる。
3. ユーザー名は何でもよい。パスワードに、鍵を入れる。
4. アプリで、場所（Region）を1つ作る。名前は `home` など。
5. その場所に出入りする。

iPhone のオートメーションで試すとき。

1. 「ショートカット」アプリのオートメーションで、「到着」か「出発」を選び、場所を決める。
2. アクションに「URL の内容を取得」を入れる。URL は `https://（表示されたアドレス）/in/automation`、方法は POST。
3. ヘッダに `Authorization` を足し、値を `Bearer （鍵）` にする。
4. 本文は JSON で、`event` に `arrived` か `left`、`place` に場所の名前を入れる。

届いたものを見る。

```
npm run events:07 -- https://（表示されたアドレス）
```

終わったら `npm run delete:07` で消し、スマホの設定も消す。

## 中身

| ファイル | 役目 |
|---|---|
| `src/senders.js` | スマホが送るものを、1つの形の Event にする。OwnTracks と、オートメーション |
| `src/phone.js` | スマホ1台の Object。Event を、1つにつき1回だけ残す。古すぎるものに印を付ける |
| `src/index.js` | 鍵つきの入口 |
| `setup.mjs` | アカウントに置くときの、乱数の名前と鍵を、1回だけ作る |
| `check.mjs` | スマホの役をして、届いたものを確かめる |
| `events.mjs` | 置いたものが残した Event を見る |
