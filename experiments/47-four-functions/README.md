# 確かめ 47: 値を直す、レポート、動かせるもの、3つのロール

結果は [docs/research/check-47-four-functions.ja.md](../../docs/research/check-47-four-functions.ja.md)。

```sh
python3 experiments/43-rows-read/prepare.py /tmp/count      # 読み書きした行を数える写し。まだないフォルダ
cp experiments/47-four-functions/rows.mjs /tmp/count; cd /tmp/count
node rows.mjs 5 1 30         # 5台、1分ごと、30日。20秒ほど
node rows.mjs 5 5 365        # 5台、5分ごと、365日。1分ほど
```
