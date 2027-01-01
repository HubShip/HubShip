# HubShip を置く

自分の Cloudflare アカウントに HubShip を置いて、管理画面を開きます。サーバーは要りません。置いたものは、自分だけのものです。

## 置き方を選ぶ

置かれるものは、どちらも同じです。

| 置き方 | 向いている人 | あとで新しくするとき |
|---|---|---|
| **A. 画面だけで置く** | コマンドを使わない人 | GitHub で「Sync fork」を押す |
| **B. コマンドで置く** | [Node.js](https://nodejs.org/) と Git が入っている人 | `git pull` と `npx wrangler deploy` |

## 1. Cloudflare のアカウントを用意する

1. [Cloudflare のアカウント](https://developers.cloudflare.com/fundamentals/account/create-account/)を作ります。無料のままで使えます。
2. **2段階の認証**を付けます。このアカウントに入れる人は、置いたものを全部変えられるからです。
3. はじめて Workers を使うときに、**サブドメイン**（`○○.workers.dev`）を決めます。この名前は、HubShip のアドレスに入り、外からも見えます。**自分の名前や会社の名前は、入れないでください。**

## 2. 置く

### A. 画面だけで置く

1. GitHub で [HubShip/HubShip](https://github.com/HubShip/HubShip) を開き、「Fork」を押す。自分のアカウントに、写しができる。
2. Cloudflare の画面で、「Workers & Pages」→「Create application」→「Import a repository」を開く。
3. GitHub とつなぐよう求められたら、つなぐ。許すリポジトリは、いま作った写しだけでよい。
4. 写しを選び、何も変えずに「Deploy」を押す。

### B. コマンドで置く

```sh
git clone https://github.com/HubShip/HubShip
cd HubShip
npx wrangler login     # ブラウザーが開くので、許す。はじめの1回だけ
npx wrangler deploy
```

終わると、アドレス（`https://hubship.○○.workers.dev`）が出ます。

## 3. 管理画面を開く

1. **置いたら、すぐに** `https://hubship.○○.workers.dev/` を開く。管理画面へ送られる。
2. 開いたページを、**ブックマークする**。これが、**管理画面の URL** です。長い乱数が入っています。

管理画面が1回開かれると、`/` は何もないページ（404）になります。それまでは、`/` を開いた人がだれでも管理画面に入れます。だから、すぐに開いてください。

次に、「全体の設定」でタイムゾーンが `Asia/Tokyo` になっているかを見ます。グラフの時刻と、1日の区切りは、これで決まります。

## 4. だれが入れるか

はじめは、**管理画面の URL を知っている人が、全部を操作できます。** 1人や家族で使うなら、このままで足ります。URL は、人に見せないでください。

人ごとに分けたくなったら、あとからパスキーでの認証を足せます（[URL とキーを守る](security.ja.md)）。

## 新しくする

置いたものは、そのまま動き続けます。新しくするのは、欲しい機能や直しがあるときだけで足ります。

| 置き方 | すること |
|---|---|
| A | GitHub の自分の写しで、「Sync fork」→「Update branch」。Cloudflare が、ひとりでに置き直す |
| B | `git pull` のあとに、`npx wrangler deploy` |

つないだデバイス、ためた値、設定、URL は、そのまま続きます。うまく動かなければ、Cloudflare の画面の「Deployments」から、前のものに戻せます。

## もう1つ置く

名前を変えて置くと、同じアカウントに、別の HubShip をもう1つ置けます。中身は別々です。**試すためのもの**と、ふだん使うものを分けるときに使います。

A なら、同じ写しからアプリケーションをもう1つ作り、名前を変えます。B なら、`npx wrangler deploy --name 別の名前` です。

## うまくいかないとき

| こと | すること |
|---|---|
| 置いた直後に、`/` が `not found` になる | 1分ほど待って、もう一度開く |
| 管理画面の URL をなくした。だれも入れなくなった | 下の「最初の状態に戻す」 |

### 最初の状態に戻す

Cloudflare のアカウントに入れる人が、します。

1. Cloudflare の画面で、Worker の「Settings」→「Variables and Secrets」に、`RESET` という名前の Secret を足す。値は、何でもよい。
2. `https://hubship.○○.workers.dev/` を、1回開く。新しい管理画面の URL へ送られるので、ブックマークする。

**消えるのは、** パスキーと人の一覧、前の管理画面の URL です。**デバイス、ためた値、設定、デバイスの URL は残ります。** もう一度戻したいときは、`RESET` の値を変えます。

---

次へ: [1回送って、見る](send.ja.md)
