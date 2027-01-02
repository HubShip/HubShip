# メールで知らせる、メールで動かす

通知をメールで送り、届いたメールをきっかけにオートメーションを動かします。停電や紙づまりを、**メールでしか知らせられない機器**もつなげます。

メールを使わないなら、このページは要りません。

## 要るもの

**自分のドメイン**（`example.com` のようなもの）を、Cloudflare に置いておきます。無料のプランで足ります。

| したいこと | ドメインの条件 |
|---|---|
| 送る | いまメールに使っているドメインでもよい。`iot.example.com` のようなサブドメインを使えば、いまのメールとぶつからない |
| 受ける | **メールに使っていないドメイン。** サブドメインだけで受けるときも、ドメイン全体の受け取りが Cloudflare に切り替わる |

動いているドメインを Cloudflare に移すと、Web サイトやメールの設定も、全部写すことになります。写し漏れがあると、そこが止まります。**使っていないドメインか、新しく取ったドメインをすすめます。**

ドメインがなくても、[近いことはできます](#ドメインがないとき)。

## 1. 送れるようにする

Cloudflare の画面で、2つします。

1. 「Email Service」→「Email Sending」で、送るのに使うドメイン（例: `iot.example.com`）を登録する。
2. 「Email Routing」の「宛先アドレス」に、**知らせを受け取る人のアドレス**を足す。その人に確かめのメールが届くので、リンクを開いてもらう。

無料のプランで届くのは、2 を済ませたアドレスだけです。

次に、HubShip の画面です。

1. 「全体の設定」の「メール」に、HubShip のアドレス（例: `hubship@iot.example.com`）を入れる。
2. 「通知」で通知先を作り、届け方に「メール」を選んで、あて先を入れる。
3. 「試しに通知する」を押す。

届かなければ、理由がその場に出ます。あとはオートメーションの「通知する」で、その通知先を選びます。

## 2. 受けられるようにする

Cloudflare の「Email Routing」で、最初に1回だけします。

1. ドメインを登録する。サブドメインで受けるなら、「設定」の「サブドメイン」に足す。
2. 「設定」の「サブアドレス」を有効にする。
3. 「ルーティング ルール」で、HubShip のアドレス（`hubship@iot.example.com`）あてを、HubShip の Worker に渡すルールを作る。

ルールは、使えるようになるまで1分ほどかかります。

## 3. メールをきっかけに動かす

オートメーションのトリガーで、「メールが届いた」を選びます。保存すると、`hubship+k7m2…@iot.example.com` のような、**そのオートメーションだけのアドレス**が出ます。機器のほうに、このアドレスを送り先として入れます。

例: 停電の知らせを、記録して、知らせる。

| 欄 | 入れるもの |
|---|---|
| トリガー | 「メールが届いた」。受け取る差出人は `ups@example.com` |
| 判定 | `subject` が「停電」を含む |
| アクション | `{subject}` と通知する。チャネル `power` に `{"what": "{subject}"}` を書く |

使えるのは、次の4つです。

| 名前 | 中身 |
|---|---|
| `from` | 差出人のアドレス |
| `name` | 差出人の名前 |
| `subject` | 件名 |
| `text` | 本文。文字だけ。添付したファイルは読まない |

**「受け取る差出人」は、決めておくことをすすめます。** 空なら、アドレスを知っている人は、だれでも動かせます。決めておくと、差出人を偽ったメールも断ります。本物かどうかは、Cloudflare が確かめた結果で決めます。

断ったメールも、オートメーションの履歴に残ります。

## ドメインがないとき

### 自分にだけ、メールで知らせる

[Resend](https://resend.com) のようなメールを送るサービスを、「外を呼ぶ」で使います。Resend では、ドメインなしで送れるのは、**登録した自分のアドレスだけ**です。試すための送り方とされているので、大事な知らせには、ほかの届け方も足しておきます。

1. Resend に登録し、API キーを作る。
2. HubShip の「全体の設定」で、キーを `RESEND` という名前のシークレットに入れ、ホスト `api.resend.com` を許可する。
3. オートメーションのアクションで「外を呼ぶ」を選び、次を入れる。

| 欄 | 入れるもの |
|---|---|
| URL | `https://api.resend.com/emails` |
| ヘッダー | `{"Authorization": "Bearer {secret.RESEND}"}` |

本文:

```json
{
  "from": "onboarding@resend.dev",
  "to": "you@example.com",
  "subject": "暑い",
  "text": "{device} が {temp} 度です"
}
```

### Gmail に届いたメールで動かす

Google の [Apps Script](https://developers.google.com/apps-script) に、5分ごとに見てもらいます。

1. HubShip で、トリガーが「Webhook を受け取った」のオートメーションを作り、URL を写す。
2. Apps Script で新しいプロジェクトを作り、次を貼って、URL と、探す言葉を直す。

```js
const HUBSHIP = 'https://…';                       // Webhook の URL
const SEARCH = 'from:ups@example.com is:unread';   // Gmail の検索と同じ書き方

function check() {
  for (const thread of GmailApp.search(SEARCH, 0, 10)) {
    for (const mail of thread.getMessages().filter((m) => m.isUnread())) {
      const body = { from: mail.getFrom(), subject: mail.getSubject(), text: mail.getPlainBody() };
      UrlFetchApp.fetch(HUBSHIP, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body) });
      mail.markRead();                             // 同じものを、2回送らない
    }
  }
}
```

3. 「トリガー」で、`check` を「時間主導型」、5分おきにする。

判定では、`subject` や `text` を、メールのトリガーと同じように使えます。

## うまくいかないとき

| こと | 見るところ |
|---|---|
| 「Cloudflare で確かめが済んでいません」と出る | 「宛先アドレス」に足したか。確かめのメールのリンクを開いたか |
| 「送れるようになっていません」と出る | HubShip のアドレスの `@` の後ろと、「Email Sending」に登録したドメインが同じか |
| 送れたのに、届かない | 迷惑メールのフォルダー |
| 送ったメールが「Address does not exist」と戻ってくる | ルールを作って1分たったか。「サブアドレス」が有効か。アドレスの写し間違い、オートメーションが「切」でないか |
| 履歴に「メールを断った」と出る | 「受け取る差出人」に合っているか。機器が、差出人のドメインの正しいサーバーから送っているか |

---

関連: [自動で動かす](automation.ja.md) ／ [オートメーションの作例](recipes.ja.md)
