# 確かめ 45: 何件かを1行にまとめて持つ形を、本体に入れる

結果は [docs/research/check-45-many-in-one-row.ja.md](../../docs/research/check-45-many-in-one-row.ja.md)。

```sh
python3 experiments/43-rows-read/prepare.py /tmp/now                  # 読み書きした行を数える写し。まだないフォルダ
cp experiments/45-many-in-one-row/body.mjs /tmp/now; cd /tmp/now
node body.mjs rows          # 1件届く、遅れて届く、CSV、はじめの画面
node body.mjs sum           # サマリーを作る、1年分を見る
node body.mjs many 1000     # 1,000台のチャネル。1分半ほど
node body.mjs move /tmp/before 75   # 前の形（2b69d80）の写しで作った54万件を、いまの形で開く

node experiments/45-many-in-one-row/account.mjs account core 1000     # アカウントに Worker を1つ置いて、1,000台を読み、消す。1分ほど
```
