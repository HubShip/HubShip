# 確かめ 36: 「作ってみる」のスケッチを、本物の ESP32 で動かした

2026-12-30。[作ってみる](../guide/README.ja.md#作ってみる目的ごとのチュートリアル)の3ページのスケッチを、ページから読み出して、ESP32 に書きこみ、手元のネットワークに置いた仮の本体につないだ。プログラムは [experiments/36-tutorial-sketches](../../experiments/36-tutorial-sketches/README.md)。

**部品はつないでいない。** 足の読み取りと、I2C のセンサーの返事だけを、外から言って入れた。だから、分かったのはプログラムの側だけで、線のつなぎ方、部品の癖、電気の揺れは、分からない。変えた所は、ほかに2つ: Wi-Fi の名前などと、TLS を使わないこと（手元のネットワークのため。TLS は、[確かめ 35](check-35-headed-on-account.ja.md)で、別のスケッチで見た）。

| スケッチ | 見たこと | 結果 |
|---|---|---|
| [暑くなったら、知らせる](https://github.com/HubShip/HubShip/blob/6babead/docs/guide/make-room.ja.md) | センサーがない（本物の、空の I2C） | `sensor` が `no answer` になり、値は1つも送らない |
| | センサーが答える（`6666`、`8000`） | 25 度、50 %。計算が合う |
| | 28度をこえる。下がる | `fan` が、ひとりでに `on`、そのあと `off` |
| [ボタンと扉](https://github.com/HubShip/HubShip/blob/6babead/docs/guide/make-button.ja.md) | 扉を閉める、開ける | `door` が、`closed`、`open` |
| | ボタンを2回押す | できごと `press` が、2つ。離したときは、増えない |
| [店の画面に、数を並べて出す](https://github.com/HubShip/HubShip/blob/6babead/docs/guide/make-screen.ja.md) | 3回押す。0 に戻す | 1、2、3 と届き、`reset` で 0 |

ボタンの揺れ（押した瞬間に、細かく入り切りすること）は、起こしていない。`30` ミリ秒と `50` ミリ秒が足りるかは、本物のスイッチで見る。
