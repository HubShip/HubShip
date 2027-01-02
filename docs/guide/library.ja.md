# ライブラリ

ライブラリの役目は、**「送って」と「届いたら呼んで」だけを書けば済むようにする**ことです。ボードやセンサーが替わっても、この役目は変わりません。

## 1. 受け持ちの分け方

| だれが | すること | しないこと |
|---|---|---|
| **あなたのプログラム** | 測る、点ける、コマンドを実行する、Wi-Fi につなぐ | 通信のやり直し |
| **ライブラリ** | いつ送るか、いつ受け取るか、失敗したらどうするか | センサーや画面に触る、値の意味を決める |
| **HubShip** | ためる、渡すものを預かる、自動で動かす | デバイスを呼び出す |

ライブラリは、センサーのことを何も知りません。だから、どの部品とも組み合わせられ、部品が新しくなっても直さずに済みます。

## 2. 受け持つこと

| 受け持つこと | 自分で書いて忘れると |
|---|---|
| 接続して、専用の URL を受け取り、消えない所に置く | 起動するたびに接続し直して、遅くなる |
| 断られたら接続し直し、**断られた分をもう一度送る** | 1週間で止まる。または、1件抜ける |
| つながらない間の値を、測った時刻と一緒にためる | グラフに穴があく。または、戻ったときに1か所に固まる |
| やり直す間隔を、だんだん延ばす | ルーターが戻った瞬間に、全部のデバイスが押し寄せる |
| 設定を、いつも全体で渡す | 前との違いを数えるうちに、ずれる |
| 同じコマンドが2回届いても、1回だけ実行する | ブザーが2回鳴る |
| 相手が本物の HubShip かを確かめる | にせの相手に、URL を渡してしまう |
| 新しいプログラムでつながらなければ、前のものに戻す | 天井のボードを、外しに行く |

どれも、たまにしか起きません。だから、机の上では動いてしまい、置いてから止まります。

## 3. 受け持たないこと

- **Wi-Fi につなぐこと。** つなぎ方は、場所や製品で変わります。
- **電源を切っても残すこと。** つながらない間の値は、メモリーにためます。電源が切れると消えます。いっぱいになったら、古いものから捨て、捨てた数を知らせます。
- **止めないと危ないものを、止めること。** 通信が切れても止まるように、自分のプログラムに書きます。

## 4. 呼び方

どの言葉でも、できることは同じです。

| すること | Arduino | JavaScript | Python |
|---|---|---|---|
| 始める | `begin(url)` | `start()` | `start()` |
| 識別情報を自分で決める | `begin(url, id)` | `id:` | `id=` |
| 送る | `send(channel, record)` | `send(channel, {…})` | `send(channel, {…})` |
| 設定を受け取る | `onSettings(f)` | `onSettings(f)` | `@on_settings` |
| コマンドを受け取る | `onCommand(name, f)` | `onCommand(name, f)` | `@on_command(name)` |
| デバイスの側で変えたと伝える | `change(name, value)` | `change({…})` | `change({…})` |
| いまの値を返す | `report(state)` | `report({…})` | `report({…})` |
| 何を動かせるかを伝える | `controls(what)` | `controls({…})` | `controls(settings=…, commands=…)` |
| 進める | `loop()` を何度も呼ぶ | 要らない | 要らない |
| 送って、受け取り終わるまで待つ | `sync()` | `await sync()` | `sync()` |

**受け取る所は、始める前に書きます。** 始めた直後に、設定が届くからです。

`change` と `report` は、別のものです。

| | 意味 | 画面の設定は |
|---|---|---|
| `change` | ボードのボタンで変えた | 変わる |
| `report` | いま、こうなっている | 変わらない。並べて出る |

受け取る所は、1つずつ順に呼ばれます。コマンドを実行している間は、次のコマンドも、新しい設定も待ちます。

`report` は、なくても動きます。頼んだとおりになったかを画面で見たいときや、[自動でテスト](test.ja.md)するときに使います。`report` を使うデバイスは、そうなったと返すまで、画面に「反映待ち」と出ます。

`controls` も、なくても動きます。書いておくと、画面に、スイッチやスライダーが出ます。

```js
device.controls({
  settings: {
    light: { type: 'switch', label: '明かり' },            // "on" か "off"
    level: { min: 0, max: 100, unit: '%' },                // スライダー
    mode: { values: ['auto', 'cool', 'heat'] },            // 選ぶ
  },
  commands: { turn: { args: { to: { min: 0, max: 180 } } } }, // 値を選んでから押すボタン
});
```

- `onCommand` で受け取るコマンドは、書かなくても、ボタンになります。出したくないものは、`null` にします。
- 伝えるのは、前と変わったときだけです。
- `label` は画面に出す名前、`confirm: true` は、動かす前にたずねる印です。くわしい形は、[プロトコル](protocol.ja.md)にあります。

## 5. Arduino

ESP32 の入ったボードで使えます。「ライブラリマネージャ」で `HubShip` を探して入れます。

```cpp
#include <WiFi.h>
#include <HubShip.h>

HubShip hub;

void setup() {
  // … Wi-Fi につなぐ …
  hub.onSettings([](JsonObjectConst s) { /* s["light"] を見て、そのとおりにする */ });
  hub.onCommand("beep", [](JsonObjectConst args) { /* する */ return true; });
  hub.begin("https://<アドレス>/<接続用>");
}

void loop() {
  hub.loop();
  // 送りたいときに hub.send("climate", record);
}
```

識別情報は、何も書かなければ MAC アドレスです。

## 6. JavaScript（Node.js、ブラウザー）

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

パソコンや Raspberry Pi で動かすと、それが1台のデバイスになります。**ボードが届く前に、画面やオートメーションを作っておけます。**

## 7. Python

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

`start()` は裏で動き、`stop()` を呼ぶまでプログラムを終わらせません。ときどき起動するだけのプログラムでは、`start()` を呼ばず、`send()` と `sync()` を呼んで終わります。

### 7-1. 専用の URL をしまう所

| | 場所 | 自分で決めるとき |
|---|---|---|
| Arduino | ボードの、設定用のメモリー（NVS） | — |
| Node.js、Python | ホームフォルダーの `.hubship`。自分だけが読める | `keep` に、ファイルの場所 |
| ブラウザー | そのページの `localStorage` | `keep` に、名前 |

`keep: false`（Python は `keep=False`）にすると、どこにもしまわず、起動のたびに接続し直します。

## 8. 長く使うための書き方

- **ボードで変わる所を、関数に分ける。** `readTemp()` や `showLight()` です。センサーを替えても、通信の側は触らずに済みます。
- **項目の名前は、部品の名前にしない。** `sht30` ではなく `temp` にします。部品を替えても、グラフが続きます。
- **変えるかもしれない数は、設定にする。** 送る間隔、しきい値、明るさ。天井に付けたあとで、変えられます。

## 9. うまくいかないとき

まず、ライブラリが何をしているかを表示します。Arduino では `hub.onLog([](const char *words) { Serial.println(words); });` と書き、JavaScript では `log: console.log`、Python では `log=print` を足します。URL は、ここには出ません。

| こと | 見るところ |
|---|---|
| ボタンの反応が遅い、操作が届かない | `loop()` の中に、長い `delay()` がないか |
| 値は届くのに、設定が届かない | `onSettings` を、`begin` より前に書いているか |
| 動かし直すたびに、デバイスが増える | `id` が、毎回変わっていないか。乱数や、プロセスの番号を使わない |
| 2台が、つながったり切れたりする | `id` が、同じになっていないか |

---

関連: [通信の決まり](protocol.ja.md) ／ [デバイスを自動でテストする](test.ja.md)
