# あとでやること

いまは手をつけず、あとでまとめて直すものの置き場。内部の覚え書きなので、日本語だけ。

## 用語を、全面的に見直す

オーナーの言葉（2026-12-31）:「用語もかなり特殊なのであとで全面的に見直してね」。その前に「全部用語を修正して、基本は英語で整備してから日本語にして。カタカナのままの方が一般的なのはカタカナで」。

- ふつうの単語を当てた造語（加わる鍵、戸口、ためる先、場所、段、小さな機器 など）をやめて、業界でふつうに使う言葉にする（プロビジョニング、エンドポイント、Webhook、デバイス など）。
- 英語で表を作ってから、日本語にする。始める所は、[あるべき姿](vision.ja.md)の7章。
- 当たる所: 用語の表（`docs/guide/words.md`、`words.ja.md`）、管理画面の言葉、仕様の案、README、ガイド、公開ページ（`site/`）。

### 合意した英語の用語（オーナー、2026-12-31「推奨でお願い」）

もとは、いまの用語の表（`docs/guide/words.md`）。そこから変える所:

- Workflow（Trigger、Step）→ **Automation**（Trigger、Condition、Action）。Cloudflare の「Workflows」という別の製品と、取り違えられるため。実行の記録は Run。
- Name（値の名前）→ **Field**。同じ時刻の値の組は **Record**。
- 端末の登録の総称は **Provisioning**（Manual provisioning、Auto-provisioning、Pairing）。

そのまま: HubShip Worker、Namespace、Device、Tag、Gateway、Child device、Console、Dashboard、Dataset、Value、Retention、Raw data、Hourly aggregate、Reporting interval、Offline timeout、Online / Offline、Last seen、Sequence number、Boot ID、Acknowledged、Persisted、Desired state、Reported state、In sync、Command、Expiry、Result、Target、Staged rollout、OTA update、Manual only、Manual override、Event、Notification、Cloudflare account owner、Admin、Viewer、Role、Authentication、Passkey、Invite link、Console URL、Device URL、Provisioning URL、Webhook URL、API key、Secret、Allowed hosts、Regenerate、Deploy、Update、Roll back、Reset、Export、Restore、Point-in-time recovery、Free plan、Limits、Usage、Daily limit。

名前を仮のままにするもの（機能が試しの段階）: Board、Shared device URL、Operator、Capability / Control、Custom page。

Namespace は、そのまま（「用語は Cloudflare に寄せる」。使う人向けの一般的な言葉なら Workspace、という別案は採らなかった）。JSON の項目名は、用語のあとに見る。日本語の対応は、このあと決める。

## はじめのページ（`site/index.html`、日本語は `site/lang/ja.mjs`）

2026-12-31 の指摘6件（デモの断り書き、6つの使い方を絵で先に見せる、「集めるだけで」、「1つだけでも、組み合わせても」、「3人来店」、お金の話を最初にも置く）は、直した。残り:

- ページの言葉も、上の用語の見直しの対象。
- リンクを貼ったときに出る絵と、README の上の絵（`img/og.png`、`img/banner.png`）は、作り直していない（ページの上の部分は、変えていない）。

## ガイドを、決めた入れ方・更新・入り方に合わせる

2026-12-31 に決めた形（[確かめ 38](research/check-38-fork.ja.md) の5章、6章）に、ガイドがまだ合っていない。仕様書の15章と README は直した。ガイドは、書き方（どの入れ方を先に案内するか、はじめての人にどこまで説明するか）を決めてから直す。直すときは、英語と日本語の両方。

古くなった話:

- 入れ方: Node の道具（`site.mjs install`）で置く、乱数の名前、置いたときに出る「はじめのリンク」。→ フォークして Cloudflare につなぐ、または、クローンして `npx wrangler deploy`。
- 更新: 署名つきの版の一覧、更新の処理、「ここまで上げてよい」、守りの修正を自動で入れる、おかしければ自動で前の版に戻す。→ Sync fork、または `git pull` して `npx wrangler deploy`。戻すのは Cloudflare の画面か Git。
- 入り方: 持ち主のパスキーと、場所ごとに招いた人。パスキーをなくしたら新しいリンクを作る。→ アドレスは1つ、はじめはログインなし、管理人とビュアー、戻すときは `RESET` の Secret。

直したもの: install（置く。2026-12-31 に、2つの置き方、管理画面の URL、認証のオン、更新、`RESET` で書き直した）。operate（運用する）、security（守る）、pitfalls、leaving、tour の、置き方・更新・入り方にかかわる所。ほかのガイドの「持ち主」は、意味が決まっている所だけ「管理者」「Cloudflare アカウントの所有者」に直した。

まだ直していない所（Namespace ごとに人を招いて、見る・使う・変えるを選ぶ形の説明。この形をどうするかが、決まっていない）: invited（招かれた人へ）の全体、fleet の8章、recipes の「知らせる相手」（`to: "owner"`）、limits・start・data の「人を招く範囲」、words の表。

画面の役の名前は、文書に合わせた（管理者、閲覧者。英語は Admin、Viewer）。ほかの画面の言葉（「入り方」「アドレス」「ログイン」など）は、用語の見直しのときに、そろえる。

決まっていないので、いまは直せない所:

- 招いた人に場所ごとの段（見る、使う、変える）を渡す形を、どうするか。ビュアーに見せる範囲と、あわせて決める。
- 過去の確かめ（`experiments/29`、`37` など）は、消した道具（`owner/`、`release/`）を読みこんでいるので、そのままでは動かない。記録として残してある。
