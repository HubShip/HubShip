# 確かめ 35

道の頭と静的アセットを付けた仮の本体を、自分のアカウントに1つ置いて、アカウントの上でしか分からないことを見る。結果は [docs/research/check-35-headed-on-account.ja.md](../../docs/research/check-35-headed-on-account.ja.md)。

    node check.mjs up        # 置いて、入って、道の頭を見る
    node check.mjs names     # 名のりで、断られるか（1010）
    node check.mjs back      # 前の時点に戻す（大きめの場所、つないだ端末、移った端末）
    node check.mjs eu        # EU の中だけの場所
    node check.mjs live      # 自分のプログラムが聞く線
    node check.mjs board     # ガイドのスケッチを、書いてあるまま、本物の ESP32 で（hubship-arduino/tests の .env が要る）
    node check.mjs many      # つないだ端末300台、来る端末30台、読むプログラム1つ。75分
    node check.mjs press     # 画面の「ここへ戻す」を、ブラウザーで押す
    node check.mjs large     # 約950 MB の場所を、前の時点へ戻す
    node check.mjs large rows  # 細かい行が2万行の場所を、戻す（書く行を約4万使う）
    node check.mjs before    # いまの時点と値を控える。何時間かあとに:
    node check.mjs hours     # その時点へ、時刻で戻す
    node check.mjs renew     # いまの本体に入れ直す（中身は残る）
    node check.mjs quota     # 1日の枠を使い切る（日本時間の朝8時15分より前は、断る）
    node check.mjs down      # 消す

`quota` は、同じアカウントのほかの Worker も、朝9時ごろまで止めることがある。鍵とアドレスは `.check/` に置き、画面には出さない。終わったら、かならず `down`。
