# 用語の直し（対応表の案）

> **作り直す。** サンドボックスキットの IoT の用語（デバイス、ワークスペース、チャネル、フィールド、ステート、デバイストークン、プロビジョニングトークン…）を見ずに作った。食い違いは、[突き合わせ](sandbox-iot-fit.ja.md)の6章。用語のページ（`docs/guide/words.md`）も、この表で書き直したので、表を作り直したあとに直す。

2026-12-31。持ち主の指示: 「全部用語を修正して、基本は英語で整備してから日本語にして。カタカナのままの方が一般的なのはカタカナで」「用語が一般単語の造語なのでわかりにくい」。

いまの文書と画面は、ふつうの単語を当てた言い方（加わる鍵、戸口、ためる先、できごと…）で書いてある。英語の側も、それを訳したもの（joining key、door、place…）になっている。これを、IoT とウェブのサービスで広く使われている言い方に直す。

進め方:

1. この表を決める（英語が先。日本語は、英語に合わせる）。
2. 英語の文書と画面を直す。
3. 日本語の文書と画面を直す。

利用者向けの説明では、やさしい言い方を添えてよい。ただし、用語そのものは表の言い方にする（例: 「プロビジョニング用 URL を使って、端末を加えます」）。

**この表は案。** 「迷う」の欄に印があるものは、ほかの候補も書いた。

## 1. 入口と URL

「鍵」とまとめて呼んでいたものは、どれも実体が URL なので、URL として名付ける。

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| the door | 戸口、画面の戸口 | Console URL | 管理画面の URL | |
| key of a device | 端末の鍵 | Device URL | 端末の URL | |
| joining key | 加わる鍵、加わるための鍵 | Provisioning URL | プロビジョニング用 URL | |
| to join | 加わる | Provisioning（to provision / to register a device） | プロビジョニング（端末の登録） | |
| key of a Workflow | Workflow の鍵 | Webhook URL | Webhook の URL | |
| key of an app | アプリの鍵 | API key | API キー | 「API URL」とする手もある（これも実体は URL）。API キーのほうが、一般的 |
| （AI に渡すアドレス） | AI に使わせる鍵 | MCP endpoint | MCP エンドポイント | |
| mark | 印 | signature | 署名 | |
| a new key | 鍵を替える | regenerate（the URL / the API key） | 再発行 | |
| the entrance | 入口 | entry point / routing | エントリーポイント | |
| path | 道 | path | パス | |
| address | アドレス | URL（origin のときは Worker URL） | URL | |

## 2. もの

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| Place (Namespace) | 場所（Namespace） | Namespace | ネームスペース | API の名前は `namespaces`。ほかのサービスでは Workspace、Project、Site とも言う |
| Device | 端末 | Device | 端末 | 「デバイス」も一般的。日本語は「端末」のままにした |
| Tag、group | タグ、まとまり | Tag | タグ | |
| Dataset | ためる先 | Dataset | データセット | |
| Value | 値 | Value（data point） | 値（データ） | Telemetry とも言う。やや専門的なので、Value のまま |
| Event | できごと | Event | イベント | |
| Notice | 知らせ | Notification | 通知 | |
| Board | Board | Board | ボード | 中身は、値を並べて端末の画面に配るもの |
| Relay | 中継 | Gateway | ゲートウェイ | |
| Secret | Secret、預かる Secret | Secret | シークレット | |
| Allowed hosts | 呼んでよいあて先 | Allowed hosts（allowlist） | 許可するホスト | |
| file | ファイル | File | ファイル | |

## 3. 画面

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| the screen | 管理の画面 | Console | 管理画面 | |
| the screen for values | 値を見る画面 | Dashboard | ダッシュボード | |
| （タブ）Overview | 見わたす | Overview | 概要 | |
| （タブ）Devices | 端末 | Devices | 端末 | |
| （タブ）Values | 値 | Data | データ | |
| （タブ）Act | 動かす | Control | 操作 | |
| （タブ）Workflow | Workflow | Workflows | ワークフロー | |
| （タブ）Show | 見せる | Boards | ボード | |
| （タブ）Events | できごと | Events | イベント | |
| （タブ）This place | この場所 | Namespace settings | ネームスペースの設定 | |
| （タブ）Everything | 全体 | Settings | 全体の設定 | |
| Send in its place | 端末のまねをして送る | Simulate a device | 端末のシミュレート | |
| a device that is a page of a browser | ブラウザーを、そのまま画面にする | Browser display | ブラウザー表示 | |

## 4. 端末とのやりとり

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| staying connected | つないだまま | Persistent connection（WebSocket） | 常時接続（WebSocket） | |
| visiting now and then | ときどき | Periodic reporting（HTTP POST） | 定期送信（HTTP POST） | |
| message | 通 | Message | メッセージ | |
| talks、says | 話す、言う | reports、sends | 送信する、報告する | |
| silent | 黙った | Offline | オフライン | |
| talking | 話している | Online | オンライン | |
| time it may be silent | 黙ってよい時間 | Offline timeout | オフライン判定の時間 | |
| pace（`every`） | ペース | Reporting interval | 送信間隔 | |
| seconds ago（`ago`） | 何秒前か | Age（seconds ago） | 経過秒数 | |
| running number（`n`） | 通し番号 | Sequence number | シーケンス番号 | |
| mark of the start（`boot`） | 動き直した印 | Boot ID | ブート ID | |
| heard（`ack`） | 聞いた | Acknowledged | 受信済み（ACK） | |
| written（`kept`） | 書いた | Persisted | 保存済み | |
| single values | 値そのもの | Raw data | 生データ | |
| summary | まとめ | Hourly aggregate | 1時間ごとの集計 | |
| time zone | 時差 | Time zone | タイムゾーン | |
| updating the programs of devices | 端末のプログラムの更新 | OTA update | OTA アップデート | |

## 5. 操作

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| Desired state（`desired`） | こうあってほしい状態 | Desired state | 目標の状態（desired） | AWS の日本語は「望ましい状態」。カタカナは一般的でない |
| State | State、端末が伝えた今の状態 | Reported state | 現在の状態（reported） | API の名前は `state` のまま |
| as it should be | そろった | In sync | 同期済み | |
| Command | Command | Command | コマンド | |
| time limit | 期限 | Expiry（TTL） | 有効期限 | |
| Target | 宛先 | Target | 対象 | 「ターゲット」も一般的 |
| leave the exceptions（`keep`） | 例外を残す | Keep overrides | 個別設定を残す | |
| take back | 取り消す | Clear | 取り消し | |
| little by little | 少しずつ広げる | Staged rollout | 段階的ロールアウト | |
| only by hand | 人の手だけ | Manual only | 手動のみ | |
| give way | 譲る | Manual override hold | 手動操作の優先 | |
| who wins | 食い違うとき、誰の言ったことが効くか | Conflict resolution（precedence） | 競合の解決（優先順位） | |

## 6. Workflow

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| Workflow | Workflow | Workflow | ワークフロー | ほかのサービスでは Rule、Automation。Cloudflare Workflows と名前が重なる |
| what starts it（`when`） | きっかけ | Trigger | トリガー | |
| Step | Step | Step | ステップ | |
| when it is over（`after`） | 治まったとき | On clear | 解除時 | |
| line | 境め | Threshold | しきい値 | |
| for how long（`for`） | 続いたら | Duration | 継続時間 | |
| the way back（`back`） | 戻る幅 | Hysteresis | ヒステリシス | |
| calm（`calm`） | 治まっていたら | Cooldown | クールダウン | |
| run | 経過 | Run（execution log） | 実行履歴 | |
| trying it on the past | 過去で試す | Backtest | 過去データでのテスト | |
| from outside（`hook`） | 外から | Webhook | Webhook | |
| by hand（`hand`） | 人の手 | Manual trigger | 手動トリガー | |
| depth | 深さ | Chain depth | 連鎖の深さ | |
| ask | 人に聞く | Approval step | 承認ステップ | |

## 7. 人と入り方

今日決めた入り方（[確かめ 38](check-38-fork.ja.md) の5章）の言葉も、ここで合わせる。

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| whoever holds the Cloudflare account | Cloudflare のアカウントを持つ人 | Cloudflare account owner | Cloudflare アカウントの所有者 | |
| manager | 管理人 | Admin | 管理者 | 持ち主の言葉は「管理人」。一般的なのは「管理者」 |
| viewer | ビュアー | Viewer | 閲覧者 | 持ち主の言葉は「ビュアー」。カタカナなら「ビューアー」 |
| owner | 持ち主 | Owner（前の形の言葉。新しい形では Admin） | 所有者 | |
| invited person | 招いた人 | Member | メンバー | 前の形の言葉 |
| level（see、use、edit） | 段（見る、使う、変える） | Permission（Viewer、Operator、Editor） | 権限（閲覧、操作、編集） | 前の形の言葉 |
| the way in | 入り方 | Access、Sign-in | アクセス、ログイン | |
| no signing in | ログインなし | No authentication | 認証なし | |
| signing in | ログイン | Authentication、Sign in | 認証、ログイン | |
| passkey | パスキー | Passkey | パスキー | |
| invitation link、a link that works once | 招待のリンク、1回だけのリンク | Invite link（one-time） | 招待リンク（1回限り） | |
| a new address for the screen | 新しいアドレスを作る | Regenerate the Console URL | 管理画面の URL を再発行 | |
| back to the beginning（`RESET`） | 最初の状態に戻す | Reset access | アクセスのリセット | |
| accounts | アカウント | Users | ユーザー | |

## 8. 置くこと、動かすこと

| いまの英語 | いまの日本語 | 新しい英語 | 新しい日本語 | 迷う |
|---|---|---|---|---|
| install、place | 置く、入れる | Deploy | デプロイ | |
| update | 更新 | Update | アップデート | 「更新」も一般的 |
| version | 版 | Version | バージョン | |
| go back to the version before | 前の版に戻す | Roll back | ロールバック | |
| free allowance | 無料枠 | Free tier（quota） | 無料枠 | |
| estimate of the allowance | 無料枠の見積もり | Usage estimate | 使用量の見積もり | |
| export | 書き出し | Export | エクスポート | |
| import | 読み込み | Import | インポート | |
| back to a moment | 前の時点に戻す | Point-in-time restore | 時点を指定して復元 | |
| moment | 時点の名前 | Restore point | 復元ポイント | |
| trial | 試し | Experimental | 試験的 | |
| check（docs/research） | 確かめ | Check | 検証 | 内部の文書の言葉 |
| the distributor | 配る側 | Upstream（repository） | 本家のリポジトリ | |

## 9. そのままにするもの

- **コンセプトの中の言葉。** 「ハブ」は、コンセプトの文書だけで使う。
- **API の名前と、JSON の項目。** `namespaces`、`state`、`desired`、`ago`、`n`、`boot`、`ack`、`kept`、`every`、`when`、`after`、`back`、`calm`、`hook` など。変えると、端末のライブラリとテストが全部変わる。言葉の直しとは、分ける。
- **Cloudflare の言葉。** Worker、Durable Object、Secret、Workers Builds、Custom Domain など。

## 10. 直す範囲と、順番

| 順 | もの | 数 |
|---|---|---|
| 1 | 用語のページ（`docs/guide/words.md`）を、この表で書き直す | 1 |
| 2 | 管理画面の言葉（`core/src/screen/words.js`、`says.js`）。英語、日本語 | 2 |
| 3 | 仕様書（`docs/spec.md`）、README | 2 |
| 4 | ガイド（`docs/guide/*.md`）。入れ方・更新・入り方の書き直し（[あとでやること](../TODO.ja.md)）と、いっしょにする | 約35 |
| 5 | 公開ページ（`site/`） | — |
| 6 | 上の文書（あるべき姿、ユースケースと範囲）。持ち主が確かめた文書なので、直す所を出してから | 2 |
| 7 | それぞれの日本語 | 同じ数 |

調査メモ（`docs/research/`）と、過去の確かめ（`experiments/`）は、書いた時点の記録なので、直さない。
