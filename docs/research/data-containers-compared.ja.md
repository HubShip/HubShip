# 値の入れ物の分け方を、ほかのサービスと比べた

2027-01-01。データセットの仕様を決める前の材料。**何も決めていない。**

- 「文書」は、その日に公式の文書を読んで確かめたこと。「知識」は、読めなかったので私の知識で書いたこと（確かめていない）。
- 3つの形に分けたのは、私の読み。

## 1. 見たこと

| サービス | 値が入る先 | 入る先を作るのは | 値の名前 | 送るとき、行き先を決めるもの | いまの状態と履歴を分けるか | まとめ方 | 出どころ |
|---|---|---|---|---|---|---|---|
| ThingSpeak | チャネル | 人が画面で | フィールド1〜8。番号が決まっていて、名前を付ける | チャネルごとの書き込み用のキー | 書いていない | タグ | 文書 |
| Adafruit IO | フィード（値1種類に1つ） | 人（「出どころ1つにフィード1つ」） | フィードの名前が、値の名前 | URL にフィードを書く。キーはアカウントに1つ | 最新の値を読む口が別にある | グループ | 文書 |
| サンドボックスの IoT（見本） | チャネル | 人が画面で。知らないチャネルはエラー | フィールド。送った名前がそのまま。50まで | URL にチャネルを書く。デバイスとチャネルは多対多 | 分ける（ステートとチャネル） | タグ（デバイス） | 手元の文書 |
| InfluxDB | バケット | 書いていない | メジャメント、タグ、フィールド | 要求にバケットを書く | ない | 組織 | 文書（要約） |
| Ambient | チャネル | 人が画面で | d1〜d8 | チャネルの ID と書き込み用のキー | — | — | 知識 |
| ThingsBoard | デバイス（エンティティ） | — | テレメトリのキー。送った名前がそのまま | デバイスのアクセストークン（URL に入る） | 分ける（アトリビュートは最新だけ、テレメトリは履歴） | 読んだページにはない | 文書 |
| Ubidots | デバイスの下の変数 | 送ると、デバイスも変数もできる | 変数のラベル。送った名前がそのまま | URL にデバイスのラベルを書く | 書いていない | デバイスの型 | 文書 |
| Blynk | デバイスのデータストリーム | 人がテンプレートで、前もって | データストリーム（仮想ピン）。前もって決める | デバイスのトークン | 分ける（変わらない値はメタデータ） | テンプレート | 文書 |
| SORACOM Harvest Data | リソース（SIM）ごと | グループで機能をオンにする | JSON のプロパティ。送った名前がそのまま | 送った SIM。決まった入口に送るだけ | 書いていない | グループ | 文書 |
| Azure IoT Central | デバイス | テンプレートを前もって作る | テレメトリ。テンプレートにある名前だけ | デバイスの身元 | 分ける（プロパティとテレメトリ） | テンプレート | 文書 |
| Arduino Cloud | Thing の変数 | 人が画面で | 変数 | デバイスの身元 | — | — | 知識 |
| AWS IoT Core | 持たない。ルールで、別の保存先へ | 利用者が保存先を用意 | 自由 | デバイスがトピックを書く。保存先はクラウドの側のルール | 分ける（シャドウ） | 読んだページにはない | 文書 |
| Azure IoT Hub | 持たない。ルーティングで、別の保存先へ | 利用者が保存先を用意 | 自由 | クラウドの側のルーティング。1通を何か所にも送れる | 分ける（デバイスツイン） | タグ（デバイスからは見えない） | 文書 |

## 2. 3つの形（私の読み）

| 形 | 値は、だれのものか | 行き先を決めるもの | 当たるサービス |
|---|---|---|---|
| **入れ物に送る** | 入れ物（チャネル、フィード、バケット）。デバイスという考えは、なくてもよい | 送る側が、入れ物を名指しする（URL か、入れ物ごとのキー） | ThingSpeak、Adafruit IO、サンドボックスの見本、InfluxDB、Ambient |
| **デバイスに付く** | デバイス。入れ物は、別にない | デバイスの身元。送る側は、名前と値を送るだけ | ThingsBoard、Ubidots、Blynk、SORACOM Harvest Data、Azure IoT Central、Arduino Cloud |
| **運ぶだけ** | 利用者が別に用意した保存先 | クラウドの側のルール | AWS IoT Core、Azure IoT Hub |

## 3. HubShip のいまの形を、並べる

| 点 | HubShip のいまの形 | ほかと比べて |
|---|---|---|
| 値の名前 | 送った名前が、そのままフィールドになる | 多いやり方（ThingsBoard、Ubidots、SORACOM、見本）。同じ |
| いまの状態と履歴 | 分ける（報告された状態と、値） | 多いやり方。同じ |
| 送るとき | デバイスは、行き先を書かない。デバイス用の URL で、だれかが決まる | 「デバイスに付く」と同じ |
| 値が入る先 | データセット。デバイスを足すと1つできる。デバイスとは別のもの | 「入れ物に送る」に近い。ただし、その形では、送る側が入れ物を名指しする |
| 行き先を決めるもの | 管理画面の設定（デバイスの `dataset`、フィールドごとの `routes`） | **同じなのは、「運ぶだけ」の2つだけ。** 置いてすぐ使うサービスには、ない |

- 違うのは1点。**送り方は「デバイスに付く」、ためる先は「入れ物」で、その間を管理画面の設定でつないでいる。** 読んだ中で、この組み合わせのサービスはない。
- だから、デバイスのプログラム（フィールドの名前）と、管理画面（データセット、行き先）の、2か所で決めることになる。
- この違いは、Cloudflare の事情では説明できない（保存の表は、いまも、データセット・名前・時間・デバイスで1行。デバイスは、もう鍵に入っている）。

## 4. データセットを別に持った理由と、ほかの形での満たし方

| 理由（[突き合わせ](sandbox-iot-fit.ja.md)、[仕様の案](../spec.ja.md)） | 「デバイスに付く」形では |
|---|---|
| デバイスを替えても、記録が続く | デバイスは、もの自体ではなく、登録の1件。「デバイス用の URL を再生成する」で替えれば続く（いまの[たくさん管理するとき](../guide/fleet.ja.md) 7章に、もうある） |
| 何台もを、1つにまとめて見る・判断する | タグで選ぶ（場所や役割の違いは、もうタグで分けている） |
| 保存期間を、入れ物ごとに変える | HubShip 全体か、タグごとか、デバイスごと。決めていない |
| デバイスでないところから来る値（外のサービス、アプリ） | いまも「デバイスが報告したこととして入れる」（`keep`）。送り主を1件、登録する |

## 5. まだ薄い所

- Ambient と Arduino Cloud は、ページが読めなかった。表のその行は、私の知識。
- Adafruit IO のフィードとグループ、InfluxDB は、ページの要約からで、原文の引用ではない。
- 使い道の一覧（[ユースケースを広げて…](use-case-catalog.ja.md)）を、「デバイスに付く」形に当てて、困る所がないかは、見ていない。
- 1台が、性質の違う値を送るとき（室温と、機械の稼働の記録など）に、ほかのサービスでどう分けているかは、名前で分ける以上のことを読めていない。

## 6. 読んだページ

- ThingSpeak: mathworks.com/help/thingspeak の writedata、collect-data-in-a-new-channel、channel-settings
- Adafruit IO: io.adafruit.com/api/docs/http.html、learn.adafruit.com/adafruit-io-basics-feeds/overview
- Ubidots: docs.ubidots.com/v1.6/reference の send-data-to-a-device、how-ubidots-works
- Blynk: docs.blynk.io の templates/datastreams、device-https-api/update-datastream-value、template-quick-setup
- ThingsBoard: thingsboard.io/docs の user-guide/telemetry、reference/http-api、user-guide/attributes
- SORACOM: users.soracom.io/ja-jp/docs/harvest、harvest/send-data
- AWS IoT Core: docs.aws.amazon.com/iot/latest/developerguide の topics、iot-device-shadows、iot-rules
- Azure: learn.microsoft.com の iot-hub-devguide-messages-d2c、iot-hub-devguide-device-twins、iot-central concepts-device-templates
- InfluxDB: docs.influxdata.com/influxdb/v2 の data-elements、write-data/developer-tools/api
- サンドボックスの見本: 手元の `concepts.ja.md`、`device-api.ja.md`
