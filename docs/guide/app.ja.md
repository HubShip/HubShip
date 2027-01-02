# 自分のプログラムから使う

集めた値を読んだり、デバイスを動かしたりするプログラムやページを、自分で作れます。このページの終わりには、温度が出て、ボタンで `light` を変えられるページが、ファイル1つで動きます。

## 1. プログラムは、デバイスとは直接話さない

プログラムが話す相手は、いつも HubShip です。デバイスが切れていても、電池で眠っていても、プログラムの書き方は変わりません。

| したいこと | 使うもの |
|---|---|
| 値を読む、デバイスを動かす | **API キー**（このページ） |
| 自分のプログラムから、値を送る | デバイスとしてつなぐ（[ライブラリ](library.ja.md)） |
| 何か起きたら、自分のプログラムを呼んでほしい | オートメーションのアクション「外を呼ぶ」（5章） |
| 外のサービスから、HubShip を動かしたい | オートメーションのトリガー「Webhook」（[作例](recipes.ja.md)） |

## 2. API キーを作る

「全体の設定」の「API キー」で作ります。選ぶのは、できることです。

| できること | 入れてよい場所 |
|---|---|
| **見る** | 人に見られるかもしれないページ |
| **見る・動かす** | 自分だけが触れるプログラム |

作ると、URL が1回だけ出ます。これも、知っている人が使える URL です。

```text
https://<アドレス>/<API キー>
```

## 3. 読む

```sh
A='https://<アドレス>/<API キー>'

curl "$A/devices"                                         # デバイスの一覧。設定と、いまの値
curl "$A/channels"                                        # チャネルの一覧と、フィールド
curl "$A/channels/climate?hours=24"                       # 直近の24時間
curl "$A/channels/climate?from=2027-01-01&to=2027-01-02"  # 期間を決めて

# 表。先月の、1日ごと、デバイスごとの、温度の平均と最低
curl "$A/channels/climate/table?rows=day&across=device&field=temp&how=avg,min&period=lastMonth"
```

```json
{
  "records": [
    {"time": "2027-01-01T09:00:00.000+09:00", "device": "d1", "data": {"temp": 23.5, "humidity": 41}}
  ],
  "next": null
}
```

- 期間は、必ず付けます。日付だけなら、HubShip のタイムゾーンの0時です。
- 多いときは分かれて届き、`next` に続きの URL が入ります。
- 何か月ものグラフを描くなら、レコードではなく、表（`/table`）を読みます。届く量が、ずっと少なくなります。

表は、管理画面の[表（レポート）](look.ja.md)と同じものです。

| 付けるもの | 選べるもの |
|---|---|
| `rows` | `hour`、`day`、`month` |
| `across` | `device`、`tag`、`field` |
| `field`、`tags` | 名前を `,` で区切る。省くと、全部 |
| `how` | `avg`、`max`、`min`、`sum`、`count`。`,` で区切る |
| 期間 | レコードと同じ `hours`、`from` と `to`。または `period` に `today`、`yesterday`、`week`（今日までの7日）、`lastWeek`（昨日までの7日）、`month`（30日）、`thisMonth`、`lastMonth`、`year`（12か月） |

## 4. 動かす

```sh
# 設定。1台（ID か識別情報）、タグ、全部
curl -X POST "$A/settings" -d '{"to": "d1", "set": {"light": "on"}}'
curl -X POST "$A/settings" -d '{"to": {"tag": "2階"}, "set": {"interval": 600}}'

# コマンド。timeout は秒
curl -X POST "$A/commands" -d '{"to": "d1", "name": "beep", "timeout": 60}'
```

`200` が返るのは、**HubShip が受け取った**という意味です。デバイスがそうなったかは、別です。

- 設定は、`$A/devices/d1` の `state`（デバイスが返した、いまの値）が同じになったかを見ます。
- 何を動かせるかは、`$A/devices/d1` の `controls` にあります。デバイスが伝えたものと、人が書いたものです。
- コマンドは、返事に入っている番号で `$A/commands/<番号>` を見ます。成功、失敗、タイムアウトのどれかになります。

## 5. 呼んでもらう

10秒ごとに読みに行って、変わったかを調べるプログラムは、無料で使える回数を早く使います。起きたときに呼んでもらうほうが、速くて軽くなります。

オートメーションのアクションで「外を呼ぶ」を選び、自分のプログラムの URL を入れます。届いたレコードを、本文に入れて送れます。

- 呼べるのは、管理者が許した相手だけです。相手のキーは「シークレット」に入れておけば、画面にも記録にも出ません。
- 返事が途切れると、**同じ呼び出しが、もう一度届くことがあります。** 付いている `Idempotency-Key` が同じなら、2回目は何もしないようにします。

## 6. 温度とスイッチのページ

このまま `room.html` という名前で保存し、上の2行を書き換えて、ブラウザーで開きます。

```html
<!doctype html>
<meta charset="utf-8">
<title>居間</title>
<p style="font-size: 4em" id="temp">…</p>
<button id="on">点ける</button> <button id="off">消す</button>
<p id="said"></p>
<script>
const A = 'https://<アドレス>/<API キー>';
const DEVICE = 'd1';                                // デバイスの画面にある ID
const $ = (id) => document.getElementById(id);

async function show() {
  const r = await (await fetch(`${A}/channels/climate?hours=1`)).json();
  const last = r.records.filter((x) => x.device === DEVICE).at(-1);
  $('temp').textContent = last ? `${last.data.temp.toFixed(1)}℃` : '値がありません';
}

async function light(to) {
  $('said').textContent = '頼んでいます';
  const r = await fetch(`${A}/settings`, {
    method: 'POST', body: JSON.stringify({ to: DEVICE, set: { light: to } }),
  });
  $('said').textContent = r.ok ? '頼みました' : `できませんでした（${r.status}）`;
}

$('on').onclick = () => light('on');
$('off').onclick = () => light('off');
show();
setInterval(show, 60_000);
</script>
```

「点けました」ではなく「頼みました」と出しているのは、ボードが切れているかもしれないからです。

> **このファイルを、そのまま公開しないでください。** ページを見た人は、中の API キーも読めます。人に見せるなら、「見る」だけの API キーを使い、スイッチは付けません。

## 7. API キーの置き場所

| 置く所 | 入れてよいもの |
|---|---|
| 自分のサーバーやパソコンのプログラム | 見る・動かす |
| 自分だけが開くファイル | 見る・動かす |
| だれでも開けるページ、配るアプリ | 見る だけ |
| GitHub などの公開の場所 | **入れない。** 環境変数など、別の所に置く |

API キーで見えるのは、その HubShip の全部のデータです。見せたくないものがあるなら、HubShip をもう1つ置いて分けます。

## 8. AI から使う

API キーを作るときに「AI に使わせる」を選ぶと、MCP に対応した AI に渡せる URL になります。「先週いちばん暑かったのは」と聞いたり、オートメーションの案を作らせたりできます。

はじめは「見る」だけにします。AI が動かそうとしたことは、**お願い**として管理画面に並び、人が「はい」と言うまで動きません。

## 9. うまくいかないとき

| こと | 見るところ |
|---|---|
| `404`、`405` | API キーの写しまちがい。消した API キー |
| `403` | 「見る」の API キーで、動かそうとしている。または、「手動のみ」の印が付いている |
| `429` | 1日の回数のリミットをこえた。読む間隔を空けるか、呼んでもらう形にする |
| 値が空で返る | 期間。チャネルとフィールドの名前 |
| 頼んだのに変わらない | デバイスが切れている。または、オートメーションがあとから戻している |

---

関連: [ライブラリ](library.ja.md) ／ [URL とキーを守る](security.ja.md)
