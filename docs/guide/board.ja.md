# 実機をつなぐ（下書き）

ESP32 を用意してから、値を1つ送り、画面から LED を点けるまで。つながらないときの切り分けも。

- **使う人向け。** 手順は、[はじめから終わりまで](tour.ja.md)の3章「場所を作り、端末をつなぐ」。
- 前のページ: [つながり方のしくみ](connection.ja.md)
- 端末がなくても、画面の「端末のまねをして送る」で、ここまでの全部を試せる。実機は、急がなくてよい。
- 【未定: ライブラリの配り方。Arduino のライブラリの一覧に載せるか。ここでは、ZIP で入れる形で書いた】

このページの内容

- [1. 用意するもの](#1-用意するもの)
- [2. パソコンの準備](#2-パソコンの準備)
- [3. 画面で、端末を足す](#3-画面で端末を足す)
- [4. まず、値を1つ送る](#4-まず値を1つ送る)
- [5. 画面から LED を点ける](#5-画面から-led-を点ける)
- [6. 1回だけの指示を受ける](#6-1回だけの指示を受ける)
- [7. 何が起きたか](#7-何が起きたか)
- [8. 証明書と、時計](#8-証明書と時計)
- [9. つながらないとき](#9-つながらないとき)
- [10. ESP32 のほかでは](#10-esp32-のほかでは)
- [11. 机から離す前に](#11-机から離す前に)

## 1. 用意するもの

| もの | 気をつけること |
|---|---|
| ESP32 の開発ボード | LED とボタンが載っているものが、試しやすい |
| USB のケーブル | **データを通せるもの。** 充電だけのケーブルでは、パソコンから見えない |
| パソコン | Arduino IDE を入れる |
| Wi-Fi | **2.4 GHz。** ESP32 の多くは、5 GHz につながらない。名前とパスワードを、手元に |
| HubShip | 置いてあり、画面に入れること（[置く](install.ja.md)） |

センサーは、まだ要らない。ESP32 の中の温度計で、試せる。

## 2. パソコンの準備

1. [Arduino IDE](https://www.arduino.cc/en/software) を入れる。
2. ボードの一覧に、ESP32 を足す（「ボードマネージャ」で `esp32` を探して入れる。3 以降の版）。
3. HubShip のライブラリを入れる。[hubship-arduino](https://github.com/hubship/hubship-arduino) を ZIP で落とし、「スケッチ → ライブラリをインクルード → .ZIP 形式のライブラリをインストール」。
4. ボードをつなぎ、「ツール」で、ボードの種類と、ポートを選ぶ。

ほかのライブラリは、要らない。WebSocket も、JSON の読み取りも、HubShip のライブラリの中に入っている。

## 3. 画面で、端末を足す

1. 場所を開き、「端末を足す」。名前を「机の ESP32」にする。
2. **鍵が、1回だけ出る。** 写しておく。閉じると、もう見られない（なくしたら、「鍵を替える」で、新しいものを出す）。
3. アドレスを組み立てる。

```text
wss://<自分のアドレス>/<いま出た鍵>
```

`<自分のアドレス>` は、画面を開いているアドレスの、はじめの部分（`https://` のあと、最初の `/` まで）。

## 4. まず、値を1つ送る

```cpp
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <HubShip.h>

const char *WIFI_NAME = "Wi-Fi の名前";
const char *WIFI_PASSWORD = "Wi-Fi のパスワード";
const char *ADDRESS = "wss://<自分のアドレス>/<端末の鍵>";

NetworkClientSecure net;
HubShipDevice device(net);

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(200);
  net.useBuiltinCACertBundle();           // 証明書は、ボードに入っているものを使う

  device.onMeasure([] {                   // 話す番が来るたびに、呼ばれる
    device.measured("temp", temperatureRead());
  });
  device.begin(ADDRESS);
}

void loop() {
  device.loop();                          // つなぐ、送る、受け取る、つなぎ直す、は、この中
}
```

書きこんで、画面の端末の一覧を見る。「机の ESP32」が、話しはじめる。値の画面に、`temp` の線が出る。

- `onMeasure` の中は、「いま測って、言う」だけ。**いつ送るかは、書かない。** ペース（はじめは60秒）は、Worker が決める。
- 60秒待てないときは、画面で、この端末のペースを10秒にする。プログラムは、そのまま。

## 5. 画面から LED を点ける

まず、プログラムのはじめ（`#include` の下）に、LED の足の番号を足す。ボードの種類を「ESP32 Dev Module」にしていると、`LED_BUILTIN` が決まっていなくて、コンパイルが止まる（`'LED_BUILTIN' was not declared`）。多くの開発ボードでは、2番。違うボードなら、そのボードの番号にする。

```cpp
#ifndef LED_BUILTIN
#define LED_BUILTIN 2
#endif
```

次に、`setup()` の `device.begin(ADDRESS);` の前に、足す。

```cpp
  pinMode(LED_BUILTIN, OUTPUT);
  device.onDesired([](const char *json) {            // こうあってほしい状態が、届いた
    char led[8] = "";
    HubShipJson::text(json, "led", led, sizeof led);
    bool on = !strcmp(led, "on");
    digitalWrite(LED_BUILTIN, on);
    device.state("led", on ? "on" : "off");          // いまの状態を、言う
  });
  device.state("led", "off");
```

画面の「動かす」で、相手に「机の ESP32」を選び、`led` を `on` にする。1秒ほどで点き、画面に「そろった」と出る。

- 届くのは、**いまの「こうあってほしい」の全部。** つないだ直後にも、届く。ボードの電源を入れ直しても、LED は、言われたとおりに戻る。
- `device.state(...)` を忘れると、LED は点くのに、画面は「まだ」のままになる。

## 6. 1回だけの指示を受ける

```cpp
  device.onCommand("blink", [](const char *args) -> const char * {
    int times = (int)HubShipJson::number(args, "times", 3);
    for (int i = 0; i < times && i < 20; i++) {
      digitalWrite(LED_BUILTIN, HIGH); delay(150);
      digitalWrite(LED_BUILTIN, LOW);  delay(150);
    }
    return "blinked";                                // 結果。画面に出る
  });
```

画面の「動かす」で、Command `blink` を、`{"times": 5}` を付けて送る。5回光り、画面に「済んだ: blinked」と出る。線が切れて、同じ Command がもう一度届いても、光るのは1回。

ボタンを押したことを知らせるなら、できごとを送る。

```cpp
  if (押された) { device.event("press"); device.flush(); }   // flush: ペースを待たずに、すぐ送る
```

## 7. 何が起きたか

```text
 ESP32                                HubShip の Worker                 画面
  │── つなぐ（鍵は、アドレスの中）───▶│                                 │
  │◀─ 時計、ペース 60秒、desired ────│                                 │
  │── temp: 41.2 ───────────────────▶│── 開いている画面へ ────────────▶│ グラフに点
  │◀─ 聞いた ────────────────────────│                                 │
  │                                   │◀── led を on に ────────────────│
  │◀─ desired: {"led": "on"} ────────│                                 │
  │ LED を点ける                       │                                 │
  │── state: {"led": "on"} ─────────▶│── そろった ────────────────────▶│
```

名乗る手順も、ログインも、ない。鍵が、アドレスの道になっている。くわしい流れは、[つながり方のしくみ](connection.ja.md)。

## 8. 証明書と、時計

- **暗号化しない道（HTTP）は、ない。** HubShip は、HTTPS と WSS だけを受ける。鍵がアドレスに入っているので、暗号なしでは、通り道のだれにでも読めてしまう。
- 相手が本物かを確かめる証明書は、ESP32 のコアに入っている束を使う（`useBuiltinCACertBundle()`）。**貼りつけるものも、期限で入れ替えるものも、ない。**
- 端末の時計は、合わせなくてよい。値は「何秒前か」で送る。

> **こうしないと**
> サーバーの証明書そのものを、プログラムに貼りつける作り方がある。証明書は、数か月で入れ替わる。入れ替わった日に、全部の端末が、つながらなくなる。直すには、1台ずつ、手で書きこむことになる。

## 9. つながらないとき

シリアルモニタに、ライブラリが気づいた困りごとを出すと、切り分けやすい。

```cpp
  static const char *said = "";
  if (device.problem() != said) { said = device.problem(); if (*said) Serial.println(said); }
```

| こう見える | よくある原因 |
|---|---|
| ポートが出ない | 充電だけのケーブル。ドライバー |
| Wi-Fi で止まる | まず、40秒ほど待つ（ふつうは数秒。ときどき、30秒をこえる）。それでもだめなら、5 GHz の名前を入れている。パスワード。電波が遠い |
| Wi-Fi はつながるが、一覧に出ない | アドレスのはじめが `http://` や `ws://`。鍵の写しまちがい（前後の空白、最後の文字）。鍵を替えたあと、古いままになっている |
| つながっては、切れる | 同じ鍵を、2台に書きこんだ。電源（USB の口）が弱い |
| 値が出るが、LED が点かない | 項目の名前が違う（`led` と `LED`）。値の書き方が違う（`"on"` と `true`）。ボードの LED の番号が違う |
| 親機が何台もある所で、調子が悪い | ESP32 は、強い親機ではなく、先に見つけた親機につなぐ。`WiFi.begin()` の前に `WiFi.setScanMethod(WIFI_ALL_CHANNEL_SCAN);` を書く |

鍵が違うときの答えは、ほかの知らない道と同じ「ない」。「惜しい」とは、教えてくれない。迷ったら、鍵を替えて、入れ直す。

## 10. ESP32 のほかでは

| 動かす所 | 使うもの |
|---|---|
| Raspberry Pi、パソコン、Node.js、ブラウザー | JavaScript のライブラリ（1ファイル） |
| Raspberry Pi、パソコン | Python のライブラリ（1ファイル。ほかのパッケージは要らない） |
| ほかのマイコン | TLS を話せる `Client` があれば、Arduino のライブラリが使える見込み。確かめたのは、ESP32 だけ |
| どれでもないもの | HTTPS で POST できれば、つながる（[つながり方のしくみ](connection.ja.md)の10章） |

3つのライブラリは、同じ呼び方にそろえてある（[ライブラリ](library.ja.md)）。

## 11. 机から離す前に

- [ ] 電源を抜いて、入れ直しても、ひとりでにつながる
- [ ] Wi-Fi を切って、入れ直しても、ひとりでに戻る。切れていた間の値が、あとから埋まる
- [ ] 動かしたら、State で言っている（画面が「そろった」になる）
- [ ] プログラムの版を、State で言っている（`device.state("fw", "1.0")`）。あとで、どの端末が古いかがわかる
- [ ] 「黙った」の Workflow を作った
- [ ] 鍵の入ったプログラムを、公開の場所に置いていない
- [ ] 何台も作るなら、端末ごとの鍵ではなく、「加わるための鍵」にした（[端末を増やす](fleet.ja.md)）
- [ ] 遠くに置くなら、プログラムを遠くから替えられるようにした（[端末のプログラムを配る](updating-devices.ja.md)）

次へ: [守る](security.ja.md)
