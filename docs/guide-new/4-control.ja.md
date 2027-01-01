# 画面から動かす

ここまでは、送るだけでした。次は、画面のスイッチで、手元の AtomS3 の画面を黄色く光らせます。ボードの側のボタンで変えると、画面のスイッチも変わります。

## 送るだけから、接続に変える

動かすには、HubShip が**どのデバイスか**を知っている必要があります。そこで、はじめに「自分はこれです」と伝えて、自分専用の URL を受け取ります。これが**接続**です。

```text
AtomS3   接続用の URL に、識別情報（MAC アドレス）を送る
HubShip  前と同じボードかを見分けて、専用の URL と、いまの設定を返す
AtomS3   そのあとは、専用の URL で送る。返事で、操作を受け取る
```

同じボードなら、プログラムを書き直しても、同じデバイスとして戻ってきます。

専用の URL は1週間で切れ、切れたら取り直します。切れた、断られた、送り直す、といった細かいことは、**ライブラリ**が受け持ちます。

## 1. ライブラリを入れる

Arduino IDE の「ライブラリマネージャ」で `HubShip` を探して、入れます。一緒に `ArduinoJson` も入れます。

## 2. 書き込む

管理画面の「接続」から、今度は**接続用の URL** を写します。

```cpp
#include <M5Unified.h>
#include <M5UnitENV.h>
#include <WiFi.h>
#include <HubShip.h>

const char *WIFI_SSID = "your-ssid";
const char *WIFI_PASSWORD = "your-password";
const char *CONNECT_URL = "https://<アドレス>/<接続用>";

SHT3X sensor;
HubShip hub;
bool light = false;
uint32_t interval = 60;   // 送る間隔（秒）

void showLight() { M5.Display.fillScreen(light ? TFT_YELLOW : TFT_BLACK); }

void setup() {
  M5.begin();
  sensor.begin(&Wire, SHT3X_I2C_ADDR, 2, 1, 400000U);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);

  hub.onSettings([](JsonObjectConst s) {       // 設定は、いつも全体が届く
    light = s["light"] == "on";
    interval = s["interval"] | 60;             // 入っていなければ 60
    showLight();
  });
  hub.onCommand("blink", [](JsonObjectConst args) {   // 1回きりの指示
    for (int i = 0; i < (args["times"] | 3); i++) {
      M5.Display.fillScreen(TFT_RED); delay(200);
      showLight(); delay(200);
    }
    return true;                               // 成功した
  });
  hub.begin(CONNECT_URL);                      // 識別情報は、何も書かなければ MAC アドレス
}

void loop() {
  M5.update();
  hub.loop();                                  // 何度も呼ぶ

  if (M5.BtnA.wasPressed()) {                  // 本体の画面を押した
    light = !light;
    showLight();
    hub.change("light", light ? "on" : "off");
  }

  static uint32_t last = 0;
  if (last == 0 || millis() - last >= interval * 1000) {
    last = millis();
    if (sensor.update()) {
      JsonDocument record;
      record["temp"] = sensor.cTemp;
      record["humidity"] = sensor.humidity;
      hub.send("climate", record);
    }
  }
}
```

書き込むと、管理画面の「デバイス」に1台増えます。開いて、名前を「居間の温度計」に変えておきましょう。温度と湿度は、前と同じ `climate` に入り続けます。

## 3. 設定を変える

デバイスの画面の「設定」で、項目を2つ作ります。

| 項目 | 値 |
|---|---|
| `light` | `on` |
| `interval` | `10` |

保存すると、AtomS3 の画面が黄色になり、温度の点が10秒ごとに増えます。`interval` を `60` に戻すと、また1分ごとになります。**プログラムを書き直さずに、外から変えられました。**

次に、AtomS3 の画面を押してください。黄色が消え、管理画面の `light` も `off` になります。

USB を抜いて、`light` を `on` に変えてから、また挿してみてください。つながると、黄色になります。切れている間に変えたことも、次につながったときに届きます。

## 4. コマンドを送る

「コマンド」で、名前を `blink`、中身を `{"times": 5}` にして送ります。赤く5回点滅して、画面に「成功」と出ます。

USB を抜いて、もう一度送ってみてください。今度は、しばらくすると「タイムアウト」になります。あとで挿しても、点滅しません。

## 設定とコマンドの使い分け

| | 設定（同期） | コマンド |
|---|---|---|
| 意味 | こうなっていてほしい | 1回だけ、これをして |
| 例 | ライトは点、間隔は60秒 | ブザーを鳴らす、再起動する |
| 切れていたとき | 次につながったときに、**最後の状態**が届く | **タイムアウト**を過ぎたら、届かない |
| 2回届いたら | 同じ状態になるだけ | 2回すると困ることがある |

迷ったら、「1時間あとに届いても、うれしいか」を考えます。うれしければ設定、困るならコマンドです。玄関の鍵を「開ける」をコマンドにしておけば、電波が戻った夜中に開くことはありません。

## 何が起きているか

- **設定は、いつも全部が届きます。** `light` だけを変えても、`{"light": "on", "interval": 60}` が届きます。デバイスは、届いたもので丸ごと置き換えればよく、前と何が違うかを考えなくて済みます。入っていない項目は「設定なし」なので、プログラムに `| 60` のように、ないときの値を書いておきます。
- **ボタンで変えたときは、変えた項目だけを送ります**（`hub.change`）。画面とボタンの両方で変えたら、あとから HubShip に届いたほうが有効です。
- **`loop()` を、長く止めません。** `delay(60000)` があると、その間は操作を受け取れません。だから、間隔は `millis()` で測っています。

## うまくいかないとき

| こと | 見るところ |
|---|---|
| 「デバイス」に出てこない | `CONNECT_URL` に、共通の送信先を貼っていないか |
| 設定を変えても、変わらない | 項目の名前。`light` と `Light` は、別のもの |
| つながったり切れたりを、くり返す | 同じ識別情報が、2台に入っていないか |

---

前へ: [集めたものを見る](3-look.ja.md) ／ 次へ: [自動で動かす](5-automation.ja.md)
