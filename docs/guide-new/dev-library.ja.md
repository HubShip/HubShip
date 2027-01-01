# ライブラリ

値を送るだけなら、ライブラリは要りません。[M5Stack をつなぐ](2-board.ja.md)のように、URL に送れば届きます。操作も受け取るデバイスを作ろうとすると、次のものが要ります。

| 自分で書くと要るもの | 忘れると |
|---|---|
| 専用の URL が切れたら取り直し、断られた分をもう一度送る | 1週間で止まる。または、1件抜ける |
| つながらない間の値を、測った時刻と一緒にためる | グラフに穴があく。または、1か所に固まる |
| やり直す間隔を、だんだん延ばす | ルーターが戻った瞬間に、全部のデバイスが押し寄せる |
| 通信している間も、ほかの処理を止めない | ボタンが効かない |
| 同じコマンドを、2回実行しない | ブザーが2回鳴る |

どれも、たまにしか起きません。だから、机の上では動いてしまい、置いてから止まります。ライブラリは、ここを受け持ちます。

## 受け持ちの分け方

| だれが | すること |
|---|---|
| あなたのプログラム | センサーを読む、明かりを点ける、コマンドを実行する、Wi-Fi につなぐ |
| ライブラリ | いつ送るか、いつ受け取るか、失敗したらどうするか |
| HubShip | ためる、渡すものを預かる、自動で動かす |

プログラムには、「送って」と「届いたら呼んで」だけを書きます。

## Arduino（M5Stack、ESP32）

「ライブラリマネージャ」で `HubShip` を探して、入れます。

```cpp
#include <HubShip.h>

HubShip hub;

void setup() {
  // … Wi-Fi につなぐ …
  hub.onSettings([](JsonObjectConst s) { /* s["light"] を見て、そのとおりにする */ });
  hub.onCommand("blink", [](JsonObjectConst args) { /* する */ return true; });
  hub.begin("https://<アドレス>/<接続用>");
}

void loop() {
  hub.loop();                       // 何度も呼ぶ。すぐに戻る

  JsonDocument record;
  record["temp"] = 23.5;
  // 1分ごとに hub.send("climate", record);
}
```

受け取った専用の URL は、電源を切っても消えない場所（NVS）に置きます。

## JavaScript（Node.js、ブラウザー）

```sh
npm install hubship
```

```js
import { Device } from 'hubship';

const device = new Device({
  url: 'https://<アドレス>/<接続用>',
  id: 'desk-pc',                                  // 識別情報。動かし直しても、同じ値にする
});
device.onSettings((s) => console.log('light', s.light));
device.onCommand('beep', (args) => true);         // true: 成功、false: 失敗
device.start();

setInterval(() => device.send('climate', { temp: 20 + Math.random() * 5 }), 60_000);
```

パソコンや Raspberry Pi で動かすと、それが1台のデバイスになります。ボードが届く前に、画面やオートメーションを作っておけます。

## Python

```sh
pip install hubship
```

```python
from hubship import Device

device = Device("https://<アドレス>/<接続用>", id="desk-pc")

@device.on_settings
def settings(s):
    print("light", s.get("light"))

@device.on_command("beep")
def beep(args):
    return True

device.start()
device.send("climate", {"temp": 23.5})
```

## 呼び方の対応

| すること | Arduino | JavaScript | Python |
|---|---|---|---|
| 始める | `begin(url)` | `start()` | `start()` |
| 識別情報を自分で決める | `begin(url, id)` | `id:` | `id=` |
| レコードを送る | `send(channel, record)` | `send(channel, {…})` | `send(channel, {…})` |
| 設定を受け取る | `onSettings(f)` | `onSettings(f)` | `@on_settings` |
| コマンドを受け取る | `onCommand(name, f)` | `onCommand(name, f)` | `@on_command(name)` |
| 設定を、デバイスの側で変える | `change(name, value)` | `change({…})` | `change({…})` |
| 今の値を返す | `report(state)` | `report({…})` | `report({…})` |
| 送って、受け取り終わるまで待つ | `sync()` | `await sync()` | `sync()` |

`change` と `report` は、別のものです。`change` は「変えた」で、画面の設定が変わります。`report` は「今こうなっている」で、設定は変わりません。頼まれたとおりになったかを画面で見たいときに、`report` を使います。

## つながらないとき

- 送ろうとした値は、測った時刻を付けて、メモリーにためます。つながったら、まとめて送ります。
- メモリーなので、電源を切ると消えます。いっぱいになったら、古いものから捨て、捨てた数を知らせます。
- やり直しは、だんだん間を空けます。

## うまくいかないとき

| こと | 見るところ |
|---|---|
| ボタンの反応が遅い、操作が届かない | `loop()` の中に、長い `delay()` がないか |
| 値は届くのに、設定が届かない | `onSettings` を、`begin` より前に書いているか |
| 動かし直すたびに、デバイスが増える | `id` が、毎回変わっていないか。乱数や、プロセスの番号を使わない |

---

関連: [通信の決まり](dev-protocol.ja.md) ／ [デバイスを自動でテストする](dev-test.ja.md)
