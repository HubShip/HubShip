# 画面から動かす

ここまでは、送るだけでした。次は、画面のスイッチで、手元のボードの明かりを点けます。ボードの側のボタンで変えると、画面のスイッチも変わります。

動かし方は、2つあります。**設定**と**コマンド**です。

## 1. 受け取る所を足す

[前のスケッチ](board.ja.md)に足します。上の3つは、ボードで変わる所です。

```cpp
bool light = false;
uint32_t interval = 60;   // 送る間隔（秒）

// ---- ボードで変わる所 ----
void showLight(bool on) { /* 明かりか画面を、点ける・消す */ }
void beep() { /* 音を鳴らす。なければ、何度か光らせる */ }
bool buttonPressed() { return false; /* 押された瞬間だけ true */ }
```

M5Stack なら、たとえばこうなります。

```cpp
void showLight(bool on) { M5.Display.fillScreen(on ? TFT_YELLOW : TFT_BLACK); }
void beep() { M5.Speaker.tone(2000, 200); }
bool buttonPressed() { M5.update(); return M5.BtnA.wasPressed(); }
```

ここから下は、どのボードでも同じです。

```cpp
void setup() {
  startBoard();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);

  hub.onSettings([](JsonObjectConst s) {             // 設定は、いつも全部が届く
    light = s["light"] == "on";
    interval = s["interval"] | 60;                   // 入っていなければ 60
    showLight(light);
  });
  hub.onCommand("beep", [](JsonObjectConst args) {   // 1回きりの指示
    beep();
    return true;                                     // 成功した
  });
  hub.begin(CONNECT_URL);                            // 受け取る所を書いてから、始める
}

void loop() {
  hub.loop();

  if (buttonPressed()) {
    light = !light;
    showLight(light);
    hub.change("light", light ? "on" : "off");       // ボードの側で変えた
  }

  static uint32_t last = 0;
  if (last == 0 || millis() - last >= interval * 1000) {
    last = millis();
    const float temp = readTemp();
    if (!isnan(temp)) {
      JsonDocument record;
      record["temp"] = temp;
      hub.send("climate", record);
    }
  }
}
```

書き込んでも、デバイスは増えません。同じ「居間の温度計」として戻ってきます。

## 2. 設定を変える

デバイスの画面の「設定」で、項目を2つ作ります。

| 項目 | 値 |
|---|---|
| `light` | `on` |
| `interval` | `10` |

保存すると、明かりが点き、温度の点が10秒ごとに増えます。`interval` を `60` に戻すと、また1分ごとになります。**プログラムを書き直さずに、外から変えられました。**

次に、ボードのボタンを押してください。明かりが消え、画面の `light` も `off` になります。

電源を抜いて、`light` を `on` に変えてから、また挿してみてください。つながると、点きます。切れている間に変えたことも、次につながったときに届きます。

## 3. コマンドを送る

「コマンド」で、名前を `beep` にして送ります。1回鳴って、画面に「成功」と出ます。

電源を抜いて、もう一度送ってみてください。今度は、しばらくすると「タイムアウト」になります。あとで挿しても、鳴りません。

## 4. 使い分け

| | 設定 | コマンド |
|---|---|---|
| 意味 | こうなっていてほしい | 1回だけ、これをして |
| 例 | 明かりは点、間隔は60秒 | 音を鳴らす、再起動する |
| 切れていたとき | 次につながったときに、**最後の状態**が届く | **タイムアウト**を過ぎたら、届かない |
| 2回届いたら | 同じ状態になるだけ | 困ることがあるので、ライブラリが1回にする |

![設定は貼り紙と同じで、眠っていたデバイスが起きたときに読める。コマンドは呼び鈴と同じで、時間までに起きなければ届かない](img/fig-note-bell.ja.svg)

迷ったら、「1時間あとに届いても、うれしいか」を考えます。うれしければ設定、困るならコマンドです。玄関の鍵を「開ける」をコマンドにしておけば、電波が戻った夜中に開くことはありません。

## 5. 受け取る側の決まり

ライブラリに任せられないことが、3つだけあります。

- **設定は、届いたもので丸ごと置き換える。** `light` だけを変えても、全部が届きます。前と何が違うかを、考えなくて済みます。入っていない項目は「設定なし」なので、`| 60` のように、ないときの値を書いておきます。
- **ボードの側で変えたら、`hub.change` で伝える。** 伝えないと、次に設定が届いたときに、元に戻ります。画面とボタンの両方で変えたら、あとから HubShip に届いたほうが有効です。
- **`loop()` を、長く止めない。** `delay(60000)` があると、その間は受け取れません。だから、間隔は `millis()` で測っています。

## 6. うまくいかないとき

| こと | 見るところ |
|---|---|
| 設定を変えても、変わらない | 項目の名前。`light` と `Light` は、別のもの |
| 起動した直後の設定だけ、届かない | `onSettings` を、`begin` より前に書いているか |
| 反応が遅い | `loop()` の中に、長い `delay()` がないか |
| つながったり切れたりを、くり返す | 同じ識別情報が、2台に入っていないか |

---

前へ: [集めたものを見る](look.ja.md) ／ 次へ: [自動で動かす](automation.ja.md)
