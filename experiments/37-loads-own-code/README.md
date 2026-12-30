# 確かめ 37

人の手も、組み立ても使わずに更新する道の、部品を2つ見る。結果は [docs/research/check-37-loads-own-code.ja.md](../../docs/research/check-37-loads-own-code.ja.md)。

    node check.mjs account   # 中身を自分で読み込むワーカーを、置いて、たずねて、消す
    node check.mjs reach     # ワーカーの中から、Cloudflare の API に届くかを見る。置いて、たずねて、消す
    node check.mjs delete    # 途中で止まったときに、消す
    node keeper.mjs          # 手元だけ。係のワーカーの中で、いまの更新の処理（owner/update.mjs）を動かす
