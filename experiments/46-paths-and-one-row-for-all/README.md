# 確かめ 46: URL を設置ごとの乱数のパスから始め、レコードを全部のデバイスで1つの並びにする

結果は [docs/research/check-46-paths-and-one-row-for-all.ja.md](../../docs/research/check-46-paths-and-one-row-for-all.ja.md)。

```sh
node experiments/46-paths-and-one-row-for-all/keys.mjs       # 計算だけ: 主キーにデバイスを入れる形と、入れない形の行の数

python3 experiments/43-rows-read/prepare.py /tmp/now         # 読み書きした行を数える写し。まだないフォルダ
python3 experiments/43-rows-read/prepare.py /tmp/before <前の形（dfa1b74）の写し>
cp experiments/46-paths-and-one-row-for-all/both.mjs /tmp/now; cd /tmp/now
node both.mjs 5 1 30         # 5台、1分ごと、30日
node both.mjs 1000 60 10     # 1,000台、1時間ごと、10日

node experiments/46-paths-and-one-row-for-all/account.mjs    # アカウントに HubShip を1つ置いて、使い、パスを1つ変えて、消す。1分半ほど
node experiments/46-paths-and-one-row-for-all/big.mjs        # アカウントで、1,000台・24万件を読み書きして、消す
```

`account.mjs` と `big.mjs` は、Wrangler のログインを使う。置いた Worker は、終わりに消す。
