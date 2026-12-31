# ライブラリ（Arduino、JavaScript、Python）（下書き）

つなぐ、ためる、やり直す、を受け持つライブラリ。何を受け持ち、なぜそうするのか。自分のプログラムに残るのは、**測ることと、動かすこと**だけ。

- **使う人向け。** 必要になったら、開くページ。
- 関連: [実機をつなぐ](board.ja.md)、[つながり方のしくみ](connection.ja.md)、[壊れにくくする](reliable.ja.md)
- 【未定: 配り方（Arduino のライブラリの一覧、npm、PyPI に載せるか）】

このページの内容

- [1. なくても、つながる。では、なぜ要るのか](#1-なくてもつながるではなぜ要るのか)
- [2. 受け持ちの分け方](#2-受け持ちの分け方)
- [3. 呼び方の対応](#3-呼び方の対応)
- [4. Arduino（ESP32）](#4-arduinoesp32)
- [5. JavaScript（Node.js、ブラウザー、小さなコンピューター）](#5-javascriptnodejsブラウザー小さなコンピューター)
- [6. Python](#6-python)
- [7. `measured()` を呼ぶと、何が起きるか](#7-measured-を呼ぶと何が起きるか)
- [8. 動き直しても、なくさないために](#8-動き直してもなくさないために)
- [9. うまくいかないとき](#9-うまくいかないとき)

## 1. なくても、つながる。では、なぜ要るのか

HTTPS で POST できれば、デバイスは、つながる（[はじめての HubShip](start.ja.md)の4章）。試すだけなら、それで足りる。

置いて、動かしつづけるには、次のものが要る。どれも、書くと長く、まちがえやすい。

| 要るもの | ないと |
|---|---|
| 値を持っておき、「保存済み」と返ってきたら手放す | 切れていた間の値が、なくなる |
| シーケンス番号と、ブート ID | 同じ値が、2つ入る |
| 「何秒前か」を数える | 値が、違う時刻に入る |
| やり直す間を、延ばす | 断られているときに、枠を使い切る |
| コマンドを、1回だけ実行する | 2回、弁が開く |
| 線が切れたら、つなぎ直す | 一度切れたら、そのまま |
| ファイルを、続きから受け取る | 大きなファイルが、いつまでも届かない |

ライブラリは、これを受け持つ。3つとも、**ほかのライブラリを使わない、1つのファイル**（Arduino は、2つ）。中を読める大きさにしてある。

## 2. 受け持ちの分け方

![自分のプログラムは、測る、動かす、状態を報告する、コマンドを実行する。ライブラリは、ためる、番号を付ける、つなぐ、送る、つなぎ直す、変わった分だけ送る、1回だけ呼ぶ](img/fig-library.ja.svg)

**自分のプログラムには、「いつ送るか」を書かない。** 送信間隔は、Worker が決め、ライブラリが従う。自分で書くのは、「番が来たら、何を測るか」（`onMeasure`）だけ。すぐ送りたいときだけ、`flush()` を呼ぶ。

ライブラリが、番を待たずに送るものは、3つ。

| すぐ送るもの | 理由 |
|---|---|
| コマンドの結果 | 出した人が、済んだかを待っている |
| **目標の状態を受けて直した、報告された状態** | 設定した人が、そうなったかを待っている。管理画面の「同期済み」かどうかが、すぐ変わる |
| 持ちきれなくなった値 | なくさないため |

- 目標の状態の中身が、**前と違うとき**だけ。定期送信のデバイスは、送るたびに、同じ中身を受け取る。それでは、急がない。
- 受け取った中で、報告された状態を**変えたとき**だけ。同じ値をもう一度報告しても、急がない。
- ボタンのような、自分から起きたことは、いままでどおり、`flush()` を呼ぶ。

ライブラリが、自分のプログラムに代わってしていることが、もう2つある。

| していること | 理由 |
|---|---|
| **自分の名前を、名のる**（`User-Agent: HubShip-arduino/<バージョン>` など） | 無料の URL では、名のらない相手や、通信の道具の名前のままの相手を、Cloudflare が、手前で断ることがある |
| **Cloudflare が手前で断ったら、1時間あける**（429 で、待つ秒数がない。403） | 1日の無料の枠を使い切ったときは、1分ごとに試しても、戻らない。`problem()` に、理由が出る |

- JavaScript のライブラリは、常時接続の線では、断りの番号が見えない。線が3回続けて開かなかったら、ふつうの要求を1回送って、番号を見る。
- ブラウザーの中では、名のりを変えられない（ブラウザーが、自分の名前で送る）。

## 3. 呼び方の対応

3つのライブラリは、同じ呼び方にそろえてある。

| すること | Arduino | JavaScript | Python |
|---|---|---|---|
| 作る | `HubShipDevice device(net);` `device.begin(ADDRESS);` | `new Device(ADDRESS)` | `Device(ADDRESS)` |
| 番が来たら、測る | `device.onMeasure(fn)` | `device.onMeasure(fn)` | `device.on_measure(fn)` |
| 値を送る | `device.measured("temp", 21.5)` | `device.measured({temp: 21.5})` | `device.measured({"temp": 21.5})` |
| 状態を報告する | `device.state("led", "on")` | `device.state({led: "on"})` | `device.state({"led": "on"})` |
| イベントを送る | `device.event("press")` | `device.event("press", {long: true})` | `device.event("press", {"long": True})` |
| 目標の状態を受ける | `device.onDesired(fn)` | `device.onDesired(fn)` | `device.on_desired(fn)` |
| コマンドを受ける | `device.onCommand("open", fn)` | `device.onCommand("open", fn)` | `device.on_command("open", fn)` |
| 画面に出すものを受ける | `device.onShow(fn)` | `device.onShow(fn)` | `device.on_show(fn)` |
| ファイルを受ける | `device.onFile("image", fn)` | `device.onFile("image", fn)` | `device.on_file("image", fn)` |
| 動かしつづける（常時接続） | `device.loop()` を、`loop()` の中で | `device.start()` | `device.run()` |
| 1回だけ送る（定期送信） | `device.visit()` | URL を `https://` にして `start()` | `device.visit()` |
| すぐ送る | `device.flush()` | `device.flush()` | `device.flush()` |
| 自動登録する | `device.join(…)` | `join(address, {chip})` | `join(address, chip)` |
| ゲートウェイになる | `device.behind("c1", side)` | `device.behind("c1")` | `device.behind("c1")` |

**つなぎ方は、URL で決まる。** `wss://…` なら、常時接続。`https://…` なら、定期送信。

## 4. Arduino（ESP32）

- 要るのは、TLS を使える `Client` だけ（ESP32 なら `NetworkClientSecure`）。
- **動きはじめたあとは、メモリを取らない**（`String` を使わない）。何か月も動かして、メモリが細切れになって止まる、を避けるため。
- 入れ物の大きさは、自分で決める。`HubShipKeep<240, 1> kept;`（240回ぶん、値は1種類）。眠るデバイスは、眠りで消えない所に置く（`RTC_DATA_ATTR`）。
- 1通は、はじめの設定で 2,048 バイトまで（`HUBSHIP_BUFFER`）。こえた通は、捨てる。
- 見本: 常時接続、眠るデバイス、何台もの自動登録、プログラムを受け取る、ゲートウェイ。
- プログラムの入れ替え（`HubShipUpdate.h`）は、[デバイスのプログラムを配る](updating-devices.ja.md)。

実機で確かめたのは、ESP32 だけ。

## 5. JavaScript（Node.js、ブラウザー、小さなコンピューター）

```js
import { Device } from './device.js';

const device = new Device('wss://<Worker のホスト名>/<デバイス用の URL のパス>');
device.onMeasure(() => ({ temp: readTemperature() }));
device.onDesired((want) => { setFan(want.fan === 'on'); device.state({ fan: want.fan }); });
device.onCommand('open', async (args) => { await openValve(args.sec); return 'opened'; });
device.start();
```

- 要るのは、WebSocket と `fetch` だけ。Node.js でも、ブラウザーでも、同じファイルが動く。
- 持っておく値は、1,000個まで。
- 並べた数を出すだけなら、ページを書かなくてよい（[店の画面に、数を並べて出す](make-screen.ja.md)の5章。試し）。
- ブラウザーのページを、デバイスにできる（受付のタブレットを、入口の画面にする）。**デバイス用の URL が、ページを開いた人に見える**ことに、気をつける。

## 6. Python

```python
from hubship import Device

device = Device("wss://<Worker のホスト名>/<デバイス用の URL のパス>")
device.on_measure(lambda: {"temp": read_temperature()})
device.on_command("open", lambda args: "opened")
device.run()
```

- 標準のライブラリだけで動く。入れるものは、ない。
- ときどき動かすスクリプト（cron で、10分ごと）は、`https://` の URL で、`device.visit()` を1回呼ぶ。次まで持ちこしたいもの（まだ「保存済み」になっていない値、済ませたコマンド）は、`device.saved()` で取り出して、ファイルに置き、次の回に `device.restore(…)` で戻す。

## 7. `measured()` を呼ぶと、何が起きるか

```text
 measured("temp", 21.5)
   │
   ▼ 入れ物に入れる。シーケンス番号を付ける。いまの時刻（デバイスの中の秒）を、控える
   │
   │  ……送信間隔の番が来るか、flush() が呼ばれるまで、待つ……
   ▼
 まだ「受信済み」になっていない分を、「何秒前か」に直して、1通にまとめて送る
   │
   ├─ 返事が来た ─▶ 「保存済み」までを、入れ物から消す。目標の状態とコマンドを、自分のプログラムに渡す
   │
   └─ 返事が来ない ─▶ 入れ物は、そのまま。間を延ばして、つなぎ直す。次の通で、また送る
```

`measured()` は、すぐ戻る。送るのを、待たない。測る所を、通信の遅さで止めないため。

## 8. 動き直しても、なくさないために

| デバイス | 入れ物の置き場所 | 何が残るか |
|---|---|---|
| 常時接続、電源あり | メモリ（はじめの形） | 動き直すと、まだ送っていない分は、なくなる。動き直さなければ、切れても、なくならない |
| 眠るデバイス | 眠りで消えないメモリ | 眠っても、残る。電源が切れると、なくなる |
| ときどき動かすスクリプト | ファイル（`saved()` と `restore()`） | 残る |

**そのデバイスの、デバイス用の URL**（プロビジョニング用 URL で受け取ったもの）は、必ず、消えない所に置く。なくすと、デバイスは、もうつなげない（同じ名乗りで来ても、新しい URL は渡されない）。人が、再生成することになる。

## 9. うまくいかないとき

| こう見える | よくある原因 |
|---|---|
| `onMeasure` が、呼ばれない | `device.loop()` を、呼びつづけていない。`loop()` の中で、長い `delay()` をしている |
| 常時接続のはずが、目標の状態やコマンドが遅い | URL が `https://` になっている |
| 値が、とぎれる | 入れ物が、切れていた時間より小さい |
| コマンドが、2回動いた | ときどき動かすスクリプトで、`saved()` と `restore()` を使っていない（済ませた番号を、忘れている） |
| Arduino で、大きな通が届かない | 2,048 バイトをこえている。目標の状態を、小さくする。`HUBSHIP_BUFFER` を大きくする |
| ブラウザーのデバイスが、タブを閉じると止まる | ブラウザーは、見えていないページを止める。置きっぱなしの画面は、見えたままにする |
