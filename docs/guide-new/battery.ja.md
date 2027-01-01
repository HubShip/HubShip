# 電池で動かす

電池で長く動かすときは、**測って、送って、眠る**をくり返します。電気をたくさん使うのは Wi-Fi なので、つながっている時間を短くします。

## プログラム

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
RTC_DATA_ATTR uint32_t interval = 600;         // 眠っても消えない置き場所

void setup() {
  sensor.begin(&Wire, SHT3X_I2C_ADDR, 2, 1, 400000U);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);

  hub.onSettings([](JsonObjectConst s) { interval = s["interval"] | 600; });
  hub.begin(CONNECT_URL);
  if (sensor.update()) {
    JsonDocument record;
    record["temp"] = sensor.cTemp;
    record["humidity"] = sensor.humidity;
    hub.send("climate", record);
  }
  hub.sync();                                  // 送って、返事の設定を受け取るまで待つ
  esp_deep_sleep(interval * 1000000ULL);
}

void loop() {}
```

- 眠りから覚めると、プログラムははじめから動きます。だから、`loop()` は空です。
- **操作は、送った返事で受け取ります。** 眠っている間に変えた設定も、次に起きたときに届きます。コマンドは、眠っている間にタイムアウトしやすいので、設定を使います。
- Wi-Fi につながらなければ、10秒であきらめて眠ります。つながるまで待つ形にすると、ルーターが止まった日に、電池がなくなります。
- 受け取った専用の URL は、ライブラリが、眠っても消えない場所に置きます。起きるたびに接続し直すことはありません。

## 間隔で決まる

| 間隔 | 1日に起きる回数 |
|---|---|
| 1分 | 1,440回 |
| 10分 | 144回 |
| 1時間 | 24回 |

起きている時間が同じなら、10分に1回は、1分に1回の10分の1で済みます。部屋の温度なら、10分で足ります。

AtomS3 には画面などの部品があり、眠っていても、その分の電気を使います。何か月も動かしたいなら、眠っているときの電気が小さいボードを選びます。

## 圏外でためて、あとで送る

電波の届かない所では、測った時刻を付けてためておき、つながったときにまとめて送ります。形は、[通信の決まり](dev-protocol.ja.md)の3章にあります。時刻を付けておけば、同じものを2回送っても、1件になります。

---

関連: [ライブラリ](dev-library.ja.md) ／ [通信の決まり](dev-protocol.ja.md)
