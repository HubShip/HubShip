# 確かめ 21: 本物のマイコンから、「何秒前か」と通し番号で送る

結果は [docs/research/check-21-board.ja.md](../../docs/research/check-21-board.ja.md)。

```
cd experiments && npm install && cd 21-board
uv run pytest board                                    # パソコンの上で（host-arduino-core）。約40秒
uv run --env-file .env pytest board --profile esp32    # 実機。約3分。.env は .env.example を写して作る
```

コアの取り寄せ、書き込み、機材のロックは、pytest がする。相手の本体は、確かめ 20 のものを、テストが自分で起動する（`stage.mjs`）。実機のときは、同じネットワークの中から届く。外へは出ない。

| ファイル | 役目 |
|---|---|
| `board/hubrows.h` | 値を持っておき、通を作り、答えを読む |
| `board/board.ino` | テストに言われたとおりに、測る、送る、眠る |
| `board/test_board.py` | 確かめること |
