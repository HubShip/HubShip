# M5Stack をつなぐ

パソコンから送ったのと同じことを、小さなボードにさせます。終わると、部屋の温度と湿度が、1分ごとにひとりでに記録されます。**はんだ付けも、配線もありません。** ケーブルを1本挿すだけです。

## 1. 用意するもの

| もの | 役割 |
|---|---|
| [M5Stack AtomS3](https://docs.m5stack.com/en/core/AtomS3) | Wi-Fi の付いた小さなコンピューター。画面が付いていて、押すとボタンになる |
| [ENV III ユニット](https://docs.m5stack.com/en/unit/envIII) | 温度、湿度、気圧のセンサー。ケーブルで、AtomS3 の口に挿す |
| USB Type-C ケーブル | **データも通るもの。** 充電専用だと、パソコンから見えない |
| 2.4 GHz の Wi-Fi | AtomS3 は、5 GHz にはつながらない |

ほかの M5Stack でもできます。変える所は、[ユニットの選び方](units.ja.md)にあります。

日本で買うときは、技適マークの付いたものを選んでください。Wi-Fi の付いた機器は小さくても無線機で、マークのないものを使うと、電波法に触れるおそれがあります。

## 2. パソコンの準備

1. [Arduino IDE](https://www.arduino.cc/en/software) を入れて、開く。
2. 「ボードマネージャ」で `esp32`（Espressif Systems）を探して、入れる。
3. 「ライブラリマネージャ」で `M5Unified` と `M5Unit-ENV` を探して、入れる。一緒に要るものも入れるか聞かれたら、全部入れる。
4. AtomS3 を USB でつなぎ、「ツール」で次の3つを選ぶ。

| 「ツール」の項目 | 選ぶもの |
|---|---|
| ボード | `M5AtomS3` |
| ポート | つないだら増えたもの |
| Partition Scheme | **`8M with spiffs (3MB APP/1.5MB SPIFFS)`** |

> **Partition Scheme を、先に変えておきます。** はじめのままだと、プログラムに使える場所が小さく、このページのスケッチだけで、ほとんど埋まります。

## 3. まず、通信だけを確かめる

ENV III は、まだ挿しません。電源を入れてからの秒数を送ります。センサーと通信を同時に始めると、動かないときに、どちらが原因か分からなくなるからです。

新しいスケッチに貼り付け、上の3つを自分のものに変えて、書き込みます。

```cpp
#include <M5Unified.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <NetworkClientSecure.h>

const char *WIFI_SSID = "your-ssid";
const char *WIFI_PASSWORD = "your-password";
const char *SEND_URL = "https://<アドレス>/<共通の送信先>/first";

void setup() {
  M5.begin();
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  Serial.println("Wi-Fi: OK");
}

void loop() {
  NetworkClientSecure net;
  net.useBuiltinCACertBundle();                 // 相手が本物かを確かめる
  HTTPClient http;
  http.setUserAgent("my-atoms3");
  http.begin(net, SEND_URL);
  http.addHeader("Content-Type", "application/json");
  const int status = http.POST("{\"seconds\": " + String(millis() / 1000) + "}");
  Serial.printf("HTTP %d\n", status);           // 200 なら届いた
  http.end();
  delay(10000);
}
```

シリアルモニタ（115200 bps）に `HTTP 200` と出たら、届いています。管理画面の「データ」に `first` ができて、10秒ごとに点が増えます。

やっていることは、前のページの `curl` と同じです。パソコンは書き込みに使っただけで、値は Wi-Fi から直接 HubShip へ届いています。

> **書き換えたスケッチを、そのまま公開しないでください。** Wi-Fi のパスワードと、送信先の URL が入っています。

## 4. 温度と湿度を送る

USB を抜いて、ENV III を AtomS3 の口に挿し、もう一度 USB をつなぎます。

```cpp
#include <M5Unified.h>
#include <M5UnitENV.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <NetworkClientSecure.h>

const char *WIFI_SSID = "your-ssid";
const char *WIFI_PASSWORD = "your-password";
const char *SEND_URL = "https://<アドレス>/<共通の送信先>/climate";

SHT3X sensor;

void setup() {
  M5.begin();
  Serial.begin(115200);
  M5.Display.setTextSize(3);
  sensor.begin(&Wire, SHT3X_I2C_ADDR, 2, 1, 400000U);   // AtomS3 の Grove: SDA は 2、SCL は 1
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);
}

void loop() {
  if (sensor.update()) {                                // 読めたときだけ送る
    M5.Display.setCursor(0, 20);
    M5.Display.printf("%.1fC\n%.0f%% ", sensor.cTemp, sensor.humidity);

    NetworkClientSecure net;
    net.useBuiltinCACertBundle();
    HTTPClient http;
    http.setUserAgent("my-atoms3");
    http.begin(net, SEND_URL);
    http.addHeader("Content-Type", "application/json");
    char body[64];
    snprintf(body, sizeof(body), "{\"temp\": %.1f, \"humidity\": %.0f}", sensor.cTemp, sensor.humidity);
    Serial.printf("HTTP %d\n", http.POST(body));
    http.end();
  }
  delay(60000);
}
```

画面に温度と湿度が出て、管理画面の `climate` に、1分ごとに点が増えます。ENV III を指で温めてみてください。グラフが上がります。

- **送る間隔は、1分です。** 部屋の温度は、数秒では変わりません。短くすると細かく見えますが、電池と、無料で使える回数を早く使います。
- **読めなかったときは、送りません。** ケーブルが抜けたときに 0 を送ると、本当に 0℃ だったのかが、あとで分からなくなります。

`first` のチャネルは、もう要りません。画面で消してかまいません。

## つながらないとき

上から順に確かめます。前の段が通っていないのに、後ろを調べても見つかりません。

| こと | よくある原因 | 試すこと |
|---|---|---|
| ポートが出ない | 充電専用のケーブル | ケーブルを替える |
| 書き込めない | 書き込みの状態になっていない | AtomS3 のリセットボタンを、中の緑の光が点くまで長押しして、もう一度書き込む |
| `Wi-Fi: OK` が出ない | 5 GHz だけの Wi-Fi、パスワードの打ちまちがい | スマホのテザリング（2.4 GHz）で試す |
| `HTTP 404` | 送信先の URL の写しまちがい | 前のページの `curl` で、同じ URL に送ってみる |
| `HTTP -1` など、マイナスの数 | 通信そのものができていない | Wi-Fi の電波。会社や学校の Wi-Fi では、外への通信が止められていることがある |
| 温度が出ない | ケーブルが奥まで入っていない。別の種類のユニット | 挿し直す。ENV IV なら、[ユニットの選び方](units.ja.md)の書き方に変える |
| 大きすぎて入らない、と出る | Partition Scheme | 2章の表のとおりに選ぶ |

---

前へ: [1回送って、見る](1-send.ja.md) ／ 次へ: [集めたものを見る](3-look.ja.md)
