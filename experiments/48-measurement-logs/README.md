# 確かめ 48: 測定のログ

結果は [docs/research/check-48-measurement-logs.ja.md](../../docs/research/check-48-measurement-logs.ja.md)。

```sh
# 書く時間、読む時間。Cloudflare に置いた HubShip で。HUBSHIP_AT: 管理画面の URL だけを書いたファイル
HUBSHIP_AT=<ファイル> node experiments/48-measurement-logs/times.mjs
# 測っている途中に、新しい版にしたとき。流している間に deploy する。5分ほど
HUBSHIP_AT=<ファイル> node experiments/48-measurement-logs/new-version.mjs
# 読み書きした行。手元で
python3 experiments/43-rows-read/prepare.py /tmp/count; cp experiments/48-measurement-logs/rows.mjs /tmp/count; cd /tmp/count; node rows.mjs
# ESP32 から送る。ARDUINO_TESTS: hubship-arduino の tests フォルダ（.env に、ポートと Wi-Fi）
HUBSHIP_AT=<ファイル> ARDUINO_TESTS=<フォルダ> node experiments/48-measurement-logs/esp32/run.mjs "ws i16 1000 10 1000 1"
```

作ったログとデバイスは、終わると消える（`KEEP=1` なら残る）。
