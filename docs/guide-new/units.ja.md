# ユニットの選び方

M5Stack のユニットは、ケーブル1本でつながります。**読み方だけを替えれば、送る所は同じ**です。

## ユニット

| したいこと | ユニット | つなぎ方 | 送る形の例 |
|---|---|---|---|
| 温度、湿度、気圧 | [ENV III](https://docs.m5stack.com/en/unit/envIII)、[ENV IV](https://docs.m5stack.com/en/unit/Unit_ENV-IV) | I2C | `climate` に `{"temp": 23.5, "humidity": 41}` |
| 部屋の空気のよごれ | [CO2](https://docs.m5stack.com/en/unit/co2) | I2C | `air` に `{"co2": 820}` |
| 人が来た | [PIR](https://docs.m5stack.com/en/unit/pir) | 白い線 | `motion` に `{"seen": true}` |
| ボタンを足す | [Button](https://docs.m5stack.com/en/unit/button) | 白い線 | `button` に `{"press": "short"}` |
| 土の湿り | [Earth](https://docs.m5stack.com/en/unit/earth) | 白い線（量）、黄色い線（境目） | `soil` に `{"moisture": 512}` |
| 電気を入れる、切る | [Relay](https://docs.m5stack.com/en/unit/relay) | 黄色い線 | 受け取る側。設定の `fan` で切り替える |

- Earth の電極は、さびに強くありません。M5Stack も、試すためのものとしています。
- **コンセントの電気（100V）を、自分で配線しないでください。** 感電と火事の危険があります。Relay は、電池や AC アダプターの先の、低い電圧で試します。家電を動かしたいときは、そのための製品を使います。

## ピンの番号

ユニットの線が、ボードの何番につながるかは、機種で違います。スケッチの番号を、ここから選んで替えます。

| ボード | 黄色い線（I2C の SDA） | 白い線（I2C の SCL） | 画面 |
|---|---|---|---|
| AtomS3 | 2 | 1 | ある |
| AtomS3 Lite | 2 | 1 | ない |
| Atom Lite | 26 | 32 | ない |
| Core2 | 32 | 33 | ある |
| CoreS3 | 2 | 1 | ある |

Core2 と CoreS3 は、赤い口（PORT.A）の番号です。画面のないボードでは、`M5.Display` の行を消します。

## ENV IV に替える

変えるのは、2か所です。

```cpp
SHT4X sensor;                                                  // SHT3X から
sensor.begin(&Wire, SHT40_I2C_ADDR_44, 2, 1, 400000U);         // SHT3X_I2C_ADDR から
```

`sensor.update()`、`sensor.cTemp`、`sensor.humidity` は、そのまま使えます。

## PIR で、人が来たことを送る

[画面から動かす](4-control.ja.md)のスケッチに足します。PIR は、人を見つけると 2 秒ほど HIGH になります。

```cpp
// setup() に
pinMode(1, INPUT);              // AtomS3 の白い線

// loop() に
static bool before = false;
const bool now = digitalRead(1) == HIGH;
if (now && !before) {           // 変わったときだけ送る
  JsonDocument record;
  record["seen"] = true;
  hub.send("motion", record);
}
before = now;
```

**温度は決まった間隔で、起きたことは起きたときに**送ります。人が来たことを1分ごとに見ていると、間に通り過ぎた人を見逃します。

---

関連: [M5Stack をつなぐ](2-board.ja.md) ／ [ライブラリ](dev-library.ja.md)
