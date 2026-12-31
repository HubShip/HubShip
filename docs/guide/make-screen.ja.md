# 作ってみる: 店の画面に、数を並べて出す（下書き）

2つの店で数えた来場の数を、大きい順に並べて、店の画面に出す。画面は、**ブラウザーで URL を開くだけ**。古いタブレットでも、パソコンでもよい。

- **使う人向けのチュートリアル。** 数えるデバイスは、なくてもたどれる（**「デバイスのシミュレート」** を使う）。[手元のデモ](try.ja.md)でもできる。
- 5章の画面と、6章のページは、書いてあるとおりに、本物のブラウザーで動かして確かめてある（[テスト](../../test/tutorials.test.mjs)）。7章のスケッチは、本物の ESP32 で動かした（ボタンはつながず、押したことにして。[確かめ](../research/check-36-tutorial-sketches.ja.md)）。

このページの内容

- [1. できあがり](#1-できあがり)
- [2. 要るもの](#2-要るもの)
- [3. デバイスを3つ足す](#3-デバイスを3つ足す)
- [4. 並べ方を決める](#4-並べ方を決める)
- [5. 画面で開く](#5-画面で開く)
- [6. 見た目を、自分で作る](#6-見た目を自分で作る)
- [7. ボタンで数える](#7-ボタンで数える)
- [8. うまくいかないとき](#8-うまくいかないとき)
- [9. 自分の使い道に変える](#9-自分の使い道に変える)

## 1. できあがり

![1号店と2号店が、客の数を HubShip に送る。店の画面には、多い順に並んで出る](img/fig-make-screen.ja.svg)

## 2. 要るもの

| もの | 数 | 気をつけること |
|---|---|---|
| ブラウザーが動く画面 | 1〜 | HubShip につながること |
| 数えるデバイス | 0〜 | なければ、手で送って試す。作るなら7章 |

## 3. デバイスを3つ足す

**「デバイス」** のタブで。画面も、デバイスの1つ。

| 名前 | タグ |
|---|---|
| `1号店` | `受付` |
| `2号店` | `受付` |
| `店の画面` | `画面` |

`店の画面` のデバイス用の URL は3つ出る。いちばん下（`/screen` で終わるもの）をコピーしておく。

`1号店` のページの **「デバイスのシミュレート」** で `{"now": {"guests": 12}}`、`2号店` で `{"now": {"guests": 20}}` を送る。

## 4. 並べ方を決める

**「見せる」** のタブの **「値を、デバイスの画面に出す」** を埋めて、**「出す」** を押す。

| 欄 | 入れるもの |
|---|---|
| **「名前」** | `来場` |
| **「フィールド」** | `guests` |
| **「並べ方」** | **「大きい順」** |
| **「どのデバイス」** | **「タグ」** の `受付` |
| **「出す対象」** | **「タグ」** の `画面` |

![「値を、デバイスの画面に出す」を、上の表のとおりに埋めた画面](img/try-board.ja.png)

同じタブに、いま並んでいる数が出る。画面がまだなくても、ここで見える。

## 5. 画面で開く

店の画面にするブラウザーで、`店の画面` のデバイス用の URL の、**いちばん下**（`/screen` で終わるもの）を開く。それだけで、数が大きい順に、大きな字で並ぶ。

![デバイスの画面の例。3つの店の数が、大きい順に並んでいる](img/shop.ja.png)

`1号店` から `{"now": {"guests": 25}}` を送ると、数秒で、順番が入れかわる。

- 開いたままにしておく。線が切れても、自分でつなぎ直す。
- ブラウザーの「全画面」と、画面が消えない設定は、タブレットの側でする。
- 画面を何台も並べるなら、**1台ごとにデバイスを足し、デバイス用の URL を分ける。** 同じ URL を2か所で開くと、新しいほうだけが動く。タグを `画面` にしておけば、4章の設定は1つで足りる。

> **この URL は、秘密として扱う**
> 知っている人は、この画面に出ている数を見られる。できるのは、それと、`店の画面` のふりをすることだけで、ほかのデバイスは、見えも、動かせもしない。漏れたら、デバイスのページで **「デバイス用の URL を再生成する」**。

## 6. 見た目を、自分で作る

色や並べ方を変えたい、写真といっしょに出したいときは、自分のページを作る。5章で足りるなら、要らない。

フォルダを1つ作り、HubShip のソースの `clients/js/device.js` をコピーして入れる。同じフォルダに、次の内容で `screen.html` を作る。

```html
<!doctype html>
<meta charset="utf-8">
<title>店の画面</title>
<style>
  body { font: 6vw/1.5 system-ui, sans-serif; margin: 4vw; background: #111; color: #fff; }
  table { width: 100%; } td:last-child { text-align: right; } #line { font-size: 2vw; color: #999; }
</style>
<h1 id="title">来場</h1>
<table id="rows"></table>
<p id="line">つないでいます</p>
<script type="module">
  import { Device } from './device.js';
  const ADDRESS = 'wss://<Worker のホスト名>/<店の画面の、デバイス用の URL のパス>';

  const device = new Device(ADDRESS);
  device.onShow((boards) => {
    const rows = boards['来場'] ?? [];
    document.getElementById('rows').replaceChildren(...rows.map(([name, value]) => {
      const tr = document.createElement('tr');
      for (const text of [name, value ?? '—']) tr.insertCell().textContent = text;
      return tr;
    }));
    document.getElementById('line').textContent = '最後に変わった: ' + new Date().toLocaleTimeString();
  });
  device.start();
</script>
```

そのフォルダで、配る役を動かす。

```sh
python3 -m http.server 8000
```

ブラウザーで `http://localhost:8000/screen.html` を開くと、数が大きい順に並ぶ。`1号店` から `{"now": {"guests": 25}}` を送ると、数秒で、順番が入れかわる。

- **ファイルを、直接開かない**（`file://`）。ブラウザーが、となりの `device.js` を読ませないため。
- ほかの画面に出すには、そのパソコンの IP アドレスで開く（`http://<パソコンの IP>:8000/screen.html`）。
- 画面を何台も並べるなら、**1台ごとにデバイスを足し、デバイス用の URL を分ける。** 同じデバイス用の URL を2台で使うと、たがいに切りあう。タグを `画面` にしておけば、4章の設定は1つで足りる。

デバイス用の URL は、ページを開いた人に見える。このページを、インターネットに公開しない。

## 7. ボタンで数える

受付の人が、来るたびに1回押す。スイッチのつなぎ方は、[ボタンと扉](make-button.ja.md)の3章のボタンと同じ。

```cpp
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <Preferences.h>
#include <HubShip.h>

const char *WIFI_NAME = "Wi-Fi の名前";
const char *WIFI_PASSWORD = "Wi-Fi のパスワード";
const char *ADDRESS = "wss://<Worker のホスト名>/<デバイス用の URL のパス>";
const int BUTTON_PIN = 25;

NetworkClientSecure net;
HubShipDevice device(net);
Preferences store;                                   // 電源が切れても、消えない所
uint32_t guests = 0;

void tell() {
  store.putUInt("guests", guests);
  device.measured("guests", guests);
  device.flush();
}

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  store.begin("counter");
  guests = store.getUInt("guests", 0);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(200);
  net.useBuiltinCACertBundle();
  device.onCommand("reset", [](const char *) -> const char * { guests = 0; tell(); return "0"; });
  device.begin(ADDRESS);
}

void loop() {
  device.loop();
  static bool was = false;
  static uint32_t last = 0;
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  if (pressed != was && millis() - last > 50) {      // 細かい揺れは、数えない
    was = pressed; last = millis();
    if (pressed) { guests++; tell(); }
  }
}
```

毎朝 0 に戻すのは、オートメーションに任せる。**「形」** を **「決まった時刻に、コマンドを送る」** にして、**「時刻」** を `05:00`、**「変える対象」** を **「タグ」** の `受付`、**「コマンドの名前」** を `reset` にする。

## 8. うまくいかないとき

| こう見える | 見る所 |
|---|---|
| 5章の画面に「まだ、出すものがありません」 | 4章の **「出す対象」** に、`店の画面` が入っていない |
| 「ほかの所で、同じ URL が開かれています」 | 同じ URL を、2か所で開いている |
| 6章のページが「つないでいます」のまま | `ADDRESS` が `wss://` で始まっているか（デモなら `ws://`）。デバイス用の URL は `店の画面` のものか |
| 何も出ない | `file://` で開いていないか。`device.js` が、同じフォルダにあるか |
| つながるが、行が出ない | 4章の **「名前」** と、ページの `boards['来場']` が、同じ文字か |
| 1つの店だけ出ない | そのデバイスが、まだ `guests` を送っていない（`—` と出る） |
| 2台の画面が、かわるがわる切れる | 同じデバイス用の URL を使っている |

## 9. 自分の使い道に変える

| 使い道 | 変える所 |
|---|---|
| 工場で、作った数の合計を出す | **「並べ方」** を **「合計だけ」** |
| ハウスごとの温度 | **「フィールド」** を `temp`、対象をハウスのタグに |
| 絵や案内を出す | 並べるのではなく、ファイルを配る（[動かし方の使い分け](control.ja.md)） |
| マイコンの小さな画面に出す | ライブラリの `onShow` を使う（[ライブラリ](library.ja.md)の3章） |

次へ: [デバイスを増やす](fleet.ja.md)、または[ガイドの入口](README.ja.md)へ戻る
