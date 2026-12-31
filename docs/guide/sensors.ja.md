# センサーを読む、物を動かす（下書き）

よくある部品ごとに、線のつなぎ方と、値を読む短いプログラム。[実機をつなぐ](board.ja.md)や[部屋の温度を、集める](make-room.ja.md)のスケッチの、「測る」所を差し替えて使う。

- **使う人向け。** 必要になったら、開くページ。どの部品を選ぶかは、[使い道ごとに: できることと、要るデバイス](uses.ja.md)。
- どれも、ほかのライブラリは使わない。ESP32 向けに、**組み立てられることを確かめた。部品をつないでは、まだ動かしていない。**
- 番号は、よくある ESP32 の開発ボードのもの。

このページの内容

- [1. 差し替える所](#1-差し替える所)
- [2. つなぐ前に](#2-つなぐ前に)
- [3. 温度と湿度（SHT30、SHT31、SHT40）](#3-温度と湿度sht30sht31sht40)
- [4. 水や庫内の温度（DS18B20）](#4-水や庫内の温度ds18b20)
- [5. 土の水分（電圧を読む）](#5-土の水分電圧を読む)
- [6. 水面までの距離（超音波）](#6-水面までの距離超音波)
- [7. 重さ（HX711）](#7-重さhx711)
- [8. 人の動き、水もれ、扉（あるか、ないか）](#8-人の動き水もれ扉あるかないか)
- [9. 雨、回った数（数える）](#9-雨回った数数える)
- [10. 動かす: 入り切り、サーボ](#10-動かす-入り切りサーボ)
- [11. 読めた値を、そのまま信じない](#11-読めた値をそのまま信じない)

## 1. 差し替える所

どの部品も、「1回読んで、読めたかどうかを返す」関数にする。残りは、同じ。

```text
 onMeasure（送信する番が来た）── 読む ──┬─ 読めた   → measured("temp", 値)
                                      └─ 読めない → 値は送らず、state("sensor", "no answer")
```

下の各章の関数を写し、`onMeasure` の中で呼ぶ。

## 2. つなぐ前に

- **線をつなぐ、外すときは、電源を抜く。**
- ESP32 の足は、3.3 V まで。**5 V の信号を、じかに入れない。** 抵抗2本で下げるか、変える部品を挟む。
- 電圧を読む足は、**32〜39番。** Wi-Fi を使う間、ほかの足では読めないことがある（[Espressif の説明](https://docs.espressif.com/projects/esp-faq/en/latest/software-framework/peripherals/adc.html)）。
- 34〜39番は、読むだけ。ものを動かすのには、使えない。
- 100 V のものには、つながない。

## 3. 温度と湿度（SHT30、SHT31、SHT40）

VCC → 3V3、GND → GND、SDA → 21、SCL → 22。SHT30 と SHT31 は、[部屋の温度を、集める](make-room.ja.md)の4章のもの。SHT40 は、頼み方と、湿度の計算が違う。

```cpp
#include <Wire.h>
// setup() で: Wire.begin(21, 22);
bool readSht40(float &temp, float &hum) {
  Wire.beginTransmission(0x44);
  Wire.write(0xFD);                                  // 細かく測る
  if (Wire.endTransmission() != 0) return false;
  delay(10);
  if (Wire.requestFrom(0x44, 6) != 6) return false;
  uint8_t b[6];
  for (int i = 0; i < 6; i++) b[i] = Wire.read();
  temp = -45 + 175 * ((b[0] << 8) | b[1]) / 65535.0f;
  hum = constrain(-6 + 125 * ((b[3] << 8) | b[4]) / 65535.0f, 0.0f, 100.0f);
  return true;
}
```

### CO2（SCD41）

つなぎ方は同じ。5秒ごとに、自分で測りつづける。電源を入れて、はじめの数分は、値が落ち着かない。

```cpp
// setup() で: Wire.begin(21, 22); co2Start();
static bool co2Say(uint16_t what) { Wire.beginTransmission(0x62); Wire.write(what >> 8); Wire.write(what & 0xFF); return Wire.endTransmission() == 0; }
bool co2Start() { delay(1000); return co2Say(0x21B1); }  // 5秒ごとに測りはじめる
bool readCo2(float &ppm) {
  if (!co2Say(0xE4B8)) return false;                 // 新しい値があるか
  delay(1);
  if (Wire.requestFrom(0x62, 3) != 3) return false;
  uint16_t ready = Wire.read() << 8; ready |= Wire.read(); Wire.read();
  if (!(ready & 0x07FF) || !co2Say(0xEC05)) return false;
  delay(1);
  if (Wire.requestFrom(0x62, 9) != 9) return false;  // CO2、温度、湿度（2バイトと、確かめの1バイトずつ）
  uint16_t v = Wire.read() << 8; v |= Wire.read();
  while (Wire.available()) Wire.read();
  ppm = v;
  return v > 0;
}
```

外の空気は、およそ 420 ppm。窓を開けて、それくらいになるかを見る。

## 4. 水や庫内の温度（DS18B20）

赤 → 3V3、黒 → GND、データ → 4番。**データと 3V3 の間に、4.7 kΩ の抵抗。** 忘れると、読めない。下は、1本の線に1つだけつないだ形。

```cpp
const int DS_PIN = 4;
static bool dsReset() {
  pinMode(DS_PIN, OUTPUT_OPEN_DRAIN);
  digitalWrite(DS_PIN, LOW);  delayMicroseconds(480);
  digitalWrite(DS_PIN, HIGH); delayMicroseconds(70);
  bool there = digitalRead(DS_PIN) == LOW;           // いれば、線を下げて答える
  delayMicroseconds(410);
  return there;
}
static bool dsBit(bool out) {                        // 1 を書くのと、読むのは、同じ形
  noInterrupts();
  digitalWrite(DS_PIN, LOW);  delayMicroseconds(out ? 3 : 60);
  digitalWrite(DS_PIN, HIGH); delayMicroseconds(out ? 9 : 5);
  bool in = digitalRead(DS_PIN);
  interrupts();
  delayMicroseconds(55);
  return in;
}
static void dsWrite(uint8_t v) { for (int i = 0; i < 8; i++) dsBit(v >> i & 1); }
static uint8_t dsRead() { uint8_t v = 0; for (int i = 0; i < 8; i++) v |= dsBit(true) << i; return v; }

bool readDs18b20(float &temp) {
  if (!dsReset()) return false;
  dsWrite(0xCC); dsWrite(0x44);                      // 測りはじめる
  delay(750);
  if (!dsReset()) return false;
  dsWrite(0xCC); dsWrite(0xBE);                      // 結果をもらう
  uint8_t b[9], crc = 0;
  for (uint8_t &x : b) x = dsRead();
  for (int i = 0; i < 8; i++) for (int k = 0, v = b[i]; k < 8; k++, v >>= 1) crc = (crc ^ v) & 1 ? crc >> 1 ^ 0x8C : crc >> 1;
  if (crc != b[8]) return false;                     // 途中で化けた
  temp = (int16_t)(b[1] << 8 | b[0]) / 16.0f;
  return true;
}
```

何本もつなぐときは、1本ずつ番号で呼ぶ必要がある。そのときは、Arduino のライブラリ（OneWire と DallasTemperature）を使うほうが楽。

## 5. 土の水分（電圧を読む）

VCC → 3V3、GND → GND、信号 → 34番。

```cpp
const int SOIL_PIN = 34, DRY = 2600, WET = 1100;     // 自分の土で測って、入れかえる（ミリボルト）
bool readSoil(float &percent) {
  uint32_t sum = 0;
  for (int i = 0; i < 16; i++) { sum += analogReadMilliVolts(SOIL_PIN); delay(2); }
  int mv = sum / 16;
  if (mv < 100 || mv > 3100) return false;           // 線が外れている
  percent = constrain(100.0f * (DRY - mv) / (DRY - WET), 0.0f, 100.0f);
  return true;
}
```

`DRY` と `WET` は、1つずつ違う。**乾いた土と、水をやった直後の土で、`mv` を見て決める。** 電流のセンサーやほかの「電圧で答える」部品も、同じ読み方。

## 6. 水面までの距離（超音波）

JSN-SR04T、HC-SR04 など。5V → 5V（VIN）、GND → GND、Trig → 25、Echo → **抵抗で下げて** 26。Echo は 5 V で返ることがある。

```cpp
const int TRIG = 25, ECHO = 26;
// setup() で: pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT);
bool readDistance(float &cm) {
  float got[5]; int n = 0;
  for (int i = 0; i < 5; i++) {
    digitalWrite(TRIG, HIGH); delayMicroseconds(20); digitalWrite(TRIG, LOW);
    uint32_t us = pulseIn(ECHO, HIGH, 40000);
    if (us) got[n++] = us / 58.0f;                   // 音の速さから
    delay(60);                                       // 前の音が消えるのを待つ
  }
  if (n < 3) return false;
  for (int i = 1; i < n; i++) for (int k = i; k && got[k] < got[k - 1]; k--) { float t = got[k]; got[k] = got[k - 1]; got[k - 1] = t; }
  cm = got[n / 2];                                   // まん中の値。1回の読みちがいに引かれない
  return cm > 25;                                    // 近すぎると、当てにならない
}
```

水位にするには、「センサーから底までの高さ − 距離」。

## 7. 重さ（HX711）

VCC → 3V3、GND → GND、DT → 32、SCK → 33。

```cpp
const int DT = 32, SCK_PIN = 33;
const float ZERO = 0, PER_KG = 1;                    // 下の手順で決める
// setup() で: pinMode(DT, INPUT); pinMode(SCK_PIN, OUTPUT);
bool readRaw(int32_t &raw) {
  for (uint32_t t = millis(); digitalRead(DT) == HIGH; delay(1)) if (millis() - t > 500) return false;
  uint32_t v = 0;
  noInterrupts();
  for (int i = 0; i < 25; i++) {                     // 24ビットと、次の測り方を決める1回
    digitalWrite(SCK_PIN, HIGH); delayMicroseconds(1);
    if (i < 24) v = v << 1 | digitalRead(DT);
    digitalWrite(SCK_PIN, LOW); delayMicroseconds(1);
  }
  interrupts();
  raw = (int32_t)(v << 8) >> 8;                      // 負の数も、正しく
  return true;
}
bool readWeight(float &kg) { int32_t raw; if (!readRaw(raw)) return false; kg = (raw - ZERO) / PER_KG; return true; }
```

1. 何ものせずに `raw` を見て、`ZERO` にする。
2. 重さのわかっている物をのせて `raw` を見る。`(raw − ZERO) ÷ その重さ` を `PER_KG` にする。

`ZERO` と `PER_KG` を決めるまでは、出る数に意味はない。

## 8. 人の動き、水もれ、扉（あるか、ないか）

信号が2つしかない部品は、値ではなく**報告された状態**として送る。変わったときだけ、すぐに送る。揺れを消す書き方は、[ボタンと扉](make-button.ja.md)の4章の `Switch` と同じ。

| 部品 | つなぎ方 | 送り方 |
|---|---|---|
| 磁石のスイッチ | 足と GND。`INPUT_PULLUP` | `state("door", "open")` |
| 人感センサー（HC-SR501 など） | 5V、GND、信号 → 27番。信号は 3.3 V | `state("motion", "yes")`。電源を入れて1分ほどは、当てにならない |
| 水もれ（水でつながる板） | 足と GND。`INPUT_PULLUP` | `state("leak", "wet")` |

人感センサーが気づくのは、**動き。** 静かに座っている人は、「いない」になる。

## 9. 雨、回った数（数える）

転倒ます式の雨量計は、決まった量ごとに、スイッチが1回つながる。送信する番を待つ間も、数えつづける。

```cpp
const int RAIN_PIN = 27;
const float MM_EACH = 0.2794;                        // 1回で何 mm か。雨量計の説明に書いてある
volatile uint32_t tips = 0;
void IRAM_ATTR onTip() { static uint32_t last = 0; uint32_t t = millis(); if (t - last > 100) { tips = tips + 1; last = t; } }
// setup() で: pinMode(RAIN_PIN, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(RAIN_PIN), onTip, FALLING);
float rainSinceLast() { noInterrupts(); uint32_t n = tips; tips = 0; interrupts(); return n * MM_EACH; }
```

`measured("rain", rainSinceLast())` と送る。送るのは「前に送信してからの分」なので、ダッシュボードの **「合計」** で、1日の雨量になる。風速計や、流れた水の量も、同じ数え方。

電池で眠るデバイスでは、眠っている間の1回を、この書き方では数え落とす。

## 10. 動かす: 入り切り、サーボ

**足から、じかに回さない。** ESP32 の足が出せる電気は、LED 1つ分くらい。ファンやポンプには、間に MOSFET かリレーの部品を入れ、電気は別の電源から取る。

```cpp
const int OUT_PIN = 25, SERVO_PIN = 26;
// setup() で: pinMode(OUT_PIN, OUTPUT); ledcAttach(SERVO_PIN, 50, 14);
uint32_t offAt = 0;
void pump(uint32_t seconds) {                        // かならず、終わりを持たせる
  digitalWrite(OUT_PIN, HIGH);
  offAt = millis() + min<uint32_t>(seconds, 300) * 1000;
}
void watchPump() {                                   // loop() で、毎回呼ぶ
  if (offAt && (int32_t)(millis() - offAt) >= 0) { digitalWrite(OUT_PIN, LOW); offAt = 0; }
}
void servo(int degrees) {                            // 0〜180度。0.5〜2.4ミリ秒の長さで伝える
  ledcWrite(SERVO_PIN, (500 + 1900 * constrain(degrees, 0, 180) / 180) * 16384 / 20000);
}
```

- **水、熱、鍵は、止める役をデバイスの中に持つ。** 「止めて」が届かなくても、時間で止まるように。
- エアコンやテレビに送る赤外線は、機種ごとに信号が違う。Arduino のライブラリ（IRremoteESP8266 など）で、リモコンの信号を覚えて、同じものを出す。
- ポンプの「30秒」は、コマンド（1回だけの指示）に向く。換気扇の「回っている」は、目標の状態に向く（[動かし方の使い分け](control.ja.md)）。

## 11. 読めた値を、そのまま信じない

| 起きること | 見分け方、防ぎ方 |
|---|---|
| 線が外れたのに、0 や −127 が続く | 読めなかったら、送らない。報告された状態で伝える |
| 1回だけ、ありえない値 | 何回か読んで、まん中を取る。オートメーションは「何分続いたら」にする |
| 同じ値のまま、動かない | 固まったセンサー。[オートメーションの作例集](recipes.ja.md)の10章で気づける |
| いつも少し高い、低い | 同じ所に、別の温度計を1日置いて比べる。差は、プログラムで足す |

次へ: 眠らせて電池で動かすなら、[電池で動かす](battery.ja.md)
