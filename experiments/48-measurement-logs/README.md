# 確かめ 48: 測定のログ

結果は [docs/research/check-48-measurement-logs.ja.md](../../docs/research/check-48-measurement-logs.ja.md)。

```sh
# 書く時間、読む時間。Cloudflare に置いた HubShip で。HUBSHIP_AT: 管理画面の URL だけを書いたファイル
HUBSHIP_AT=<ファイル> node experiments/48-measurement-logs/times.mjs
# 長いログを、ブラウザーで開く。数字は MB。HUBSHIP_AT を付けなければ手元で
node experiments/48-measurement-logs/large.mjs 32 100
# 1回に送れる大きさ。Cloudflare で
HUBSHIP_AT=<ファイル> node experiments/48-measurement-logs/one-request.mjs
# 測っている途中に、新しい版にしたとき。流している間に deploy する。5分ほど
HUBSHIP_AT=<ファイル> node experiments/48-measurement-logs/new-version.mjs
# 読み書きした行。手元で
python3 experiments/43-rows-read/prepare.py /tmp/count; cp experiments/48-measurement-logs/rows.mjs /tmp/count; cd /tmp/count; node rows.mjs
# 終わりを待つオートメーションがあるときの、読み書きした行。上と同じ用意をして、手元で
cp experiments/48-measurement-logs/rows-automations.mjs /tmp/count; cd /tmp/count; node rows-automations.mjs
# 「ログが終わった」が、いつ動くか。Cloudflare で。1分ほど
HUBSHIP_AT=<ファイル> node experiments/48-measurement-logs/ended.mjs
# API キーで読む時間。数字は MB。HUBSHIP_AT を付けなければ手元で
HUBSHIP_AT=<ファイル> node experiments/48-measurement-logs/read.mjs 8
# ESP32 から送る。ARDUINO_TESTS: hubship-arduino の tests フォルダ（.env に、ポートと Wi-Fi）
HUBSHIP_AT=<ファイル> ARDUINO_TESTS=<フォルダ> node experiments/48-measurement-logs/esp32/run.mjs "ws i16 1000 10 1000 1"
```

作ったログとデバイスは、終わると消える（`KEEP=1` なら残る）。
