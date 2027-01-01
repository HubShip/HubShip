# 確かめ 36

「作ってみる」の3つのスケッチ（[暑さ](https://github.com/HubShip/HubShip/blob/6babead/docs/guide/make-room.ja.md)、[ボタンと扉](https://github.com/HubShip/HubShip/blob/6babead/docs/guide/make-button.ja.md)、[店の画面](https://github.com/HubShip/HubShip/blob/6babead/docs/guide/make-screen.ja.md)）を、ページから読み出して、本物の ESP32 に書きこみ、手元の仮の本体につないで動かす。

    node check.mjs            # 3つとも
    node check.mjs make-room  # 1つだけ

`hubship-arduino` が隣にあり、その `tests/.env`（ポートと Wi-Fi）が要る。部品はつながない。代わりに、足の読み取りと I2C の返事を、シリアルから言って入れる。だから、確かめるのは**プログラムの側**で、線のつなぎ方と、部品そのものは、確かめていない。手元のネットワークなので TLS は使わない（TLS は、確かめ 35 で、別のスケッチで見た）。
