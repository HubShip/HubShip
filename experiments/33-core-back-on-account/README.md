# 確かめ 33: 仮の本体で、場所を、前の時点へ戻す

結果は [docs/research/check-33-core-back-on-account.ja.md](../../docs/research/check-33-core-back-on-account.ja.md)。

```
cd experiments
npm run check:33              # 名前で控えた時点へ戻す、戻したことを戻す。約3分
node 33-core-back-on-account/check.mjs time   # 時刻だけで戻す。待ち時間が入るので、約10分
```

仮の本体（`core/`）を、テスト用の置き方（`test/stage.mjs account`）で、ログインしているアカウントに1つ置き、終わると消す。アドレスと鍵は、画面に出ない。結果は `.check/` に入る（Git に入らない）。
