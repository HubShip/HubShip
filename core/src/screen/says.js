// What the hub itself says (why something was refused, what a Workflow did) is in English, everywhere the same: in the
// trace, in the API, in an export. The screen puts the sentences that people meet into their own language. A sentence
// that is not here is shown as it is. Each: a pattern (the whole sentence, or a part of it), and what stands for it.
export const SAYS = {
  en: [],
  ja: [['^read (\\S+): nothing was there$', '$1 を読んだが、何もなかった'], ['^read (\\S+): ', '$1 を読んだ: '], ['^what started it: (\\S+) is ', '始めたものの $1 は '], ['^kept as (.+): nothing was there$', '$1 の値として入れようとしたが、何もなかった'], ['^kept as (.+): ', '$1 の値として入れた: '], ['^no such device to keep it as', '入れる先の端末がない'], 
    // why it started, and how it went
    ['^it lasted$', 'そうなった'], ['^it is over$', '治まった'], ['^schedule$', '時刻が来た'], ['^hook$', '外から呼ばれた'], ['^hand$', '人が手で始めた'],
    ['^told$', '知らせた'], ['^set: (\\d+) device\\(s\\), (\\d+) connected', '決めた: $1台（いま届いた $2台）'], ['^Command (\\d+): (\\d+) device\\(s\\), (\\d+) connected', '指示 $1: $2台（いま届いた $3台）'],
    ['; left alone, set by hand a moment ago: ', '。少し前に手で決めたので、そのままにした: '], ['; only a person may do this to: ', '。人の手だけなので、しなかった: '], ['^waiting up to (.+)$', '待つ（長くて $1）'], ['the limit passed', '待つ時間が過ぎた'],
    ['^it is so already', 'もう、そうなっている'], ['^it is (\\d\\d:\\d\\d)', 'いま $1'], [': "([^"]+)": ', ': 「$1」: '], [': the State is so: ', ': 状態がそうなった: '],
    [' is talking', ' は動いている'], [' is silent', ' は黙っている'], [' is not known', ' は、まだわからない'], ['^(\\S+) is (-?[\\d.]+)', '$1 は $2'], [': ([\\w.-]+) is ', ': $1 は '],
    [': went on$', ' → 先へ'], [': stopped$', ' → 止めた'], [': then$', ' → そのとき（then）'], [': else$', ' → そうでないとき（else）'],
    ['^stopped by hand$', '手で止めた'], ['^the Workflow was changed$', '設定が変わったので、止めた'], ['^the device was removed$', '端末が消された'], ['^this is (\\d+) s old: kept, nothing done$', '$1秒前のことなので、覚えただけ'],
    ['^caused by a chain of Workflows that is too long: stopped$', 'Workflow どうしが呼び合い続けたので、止めた'], ['^there is no "this": no device started it$', '「始めた端末」がない（端末が始めたのではない）'],
    ['^answered (\\d+)', '答え: $1'], ["^the answer's (\\S+) is ", '答えの $1 は '], [': again later$', '。あとで、もう一度'], ['^gave up after (\\d+) tries: ', '$1回試して、あきらめた: '], [' answered (\\d+)$', ' の答え: $1'], ['^no such Secret: ', 'ない Secret: '], ['^(\\S+) is not an allowed host$', 'あて先 $1 は、認められていない'],
    // why it was refused
    ['^you may only look$', '見ることだけ、できます'], ['^you may use what is here, not change it$', '動かせますが、変えることはできません'], ['^only the owner does this$', 'できるのは、持ち主だけです'], ['^only the owner makes a Workflow that calls another service or uses a Secret$', 'ほかのサービスを呼ぶ Workflow と、Secret を使う Workflow を作れるのは、持ち主だけです'], ['^only a person may do this: (.+)$', '$1 は、人の手だけ、に決めてあります'], ['^only a person may do this$', 'これは、人の手だけ、に決めてあります'],
    ['^allow the host (.+) first$', '先に、あて先 $1 を認めてください（全体 → ほかのサービス）'], ['^there is no Secret named (.+)$', '$1 という Secret が、ありません'], ['^it names a device or a Dataset that is not here$', 'ここにない端末か値の入れ物が、書かれています'],
    ['^a device still writes to it$', 'まだ、入れている端末があります'], ['^Asks: ', 'お願い: '], ['^no such thing is waiting$', 'もう、答えたか、時間が過ぎています'], ['^Giving out (.+) was stopped: it did not work on (.+)\\.$', '「$1」を配るのを、止めました。$2 で、うまくいきませんでした。'], ['^little by little: .*$', '少しずつ広げられるのは、1度に1つです'], ['^none of them is talking now$', 'いま、動いている相手がいません'], ['^there is no file x[0-9a-f]+$', 'そのファイルは、ここにありません'], ['^a file needs a name, .*$', 'ファイルには名前が要ります。大きさは 4 MB まで、空のものは置けません'], ['^a device should have it, or a Workflow says so$', 'まだ、配ってある相手か、これを配る Workflow があります'], ['^too large$', '大きすぎます'], ['^a zone is like Asia/Tokyo$', 'タイムゾーンは Asia/Tokyo のように書きます'], ['^a host is a name like api\\.example\\.com$', 'あて先は api.example.com のような名前です'],
    ['^a device needs a name; .*$', '名前（60字まで）と、まとまり（引用符・#・カンマは使えない）を確かめてください'], ['^a name, a list of tags, or silence in seconds$', '名前、まとまり、黙ったとみなすまでの秒数（30から）を確かめてください'], ['^a Workflow needs a name$', 'Workflow には、名前（60字まで）が要ります'],
    ['^a relay and those behind it stay together$', '中継する端末と、その後ろの端末は、移せません'], ['^the last passkey stays$', '最後のパスキーは、消せません'], ['^this passkey is already here$', 'このパスキーは、もうあります'], ['^not let in$', '入れませんでした'], ['^too late, or asked twice$', '時間が過ぎたか、2回目です。もう一度どうぞ'], ['^too many .*$', '数が、上限です'],
    ['^the export does not fit: ', '戻せません: '], ['this place already has data: import only into a newly installed one', 'もうデータがあります。全部を戻せるのは、新しく置いたところにだけです'], ['it is cut short', '途中で切れています'], ['rows are missing', '行が足りません'], ['not an export( this version can read)?', '書き出したファイルではないか、この版では読めません'],
    ['^the repository did not answer$', 'リポジトリが答えませんでした'], ['^not told where the newest version is read from$', '新しい版の番号を読む先が、設定されていません'], ['^the version file (is too large|holds no version)$', '版の番号のファイルを、読めませんでした'], ['^what comes from outside is not remembered$', '外から来たものは覚えていないので、試せません'], ['^from and to are seconds, not milliseconds$', 'from と to は、秒で書きます（ミリ秒ではなく）'], ['^no such .*$', 'ありません'], ['^something went wrong here$', 'こちらで、何かがうまくいきませんでした'],
  ],
};
/** What the hub tells its owner about itself, as a notice (home.js, #look). {0} and {1} are what it is about. */
export const HUB = {
  en: { title: 'HubShip', newer: 'Version {0} is out.', back: 'It is back at version {0} (it had been {1}).', tight: 'By its settings, this hub uses about {0}% of the free allowance of a day.', used: 'About {0}% of the free allowance of today is used up already.', full: 'This place has filled about {0}% of the room it has. When it is full, nothing more can be written.', rollout: 'Giving out {0} was stopped: it did not work on {1}.', ask: '{0} asks: {1}' },
  ja: { title: 'HubShip', newer: '新しい版 {0} が出ました。', back: '版 {0} に戻りました（その前は {1}）。', tight: 'いまの設定だと、1日の無料枠の、およそ {0}% を使います。', used: '今日の無料枠を、もう、およそ {0}% 使いました。', full: 'この場所の置き場が、およそ {0}% 埋まりました。いっぱいになると、書けなくなります。', rollout: '「{0}」を配るのを、止めました。{1} で、うまくいきませんでした。', ask: '{0} からのお願い: {1}' },
};
/** What the place itself writes into its record of events. What a device says has the device's own words. */
export const EVENTS = {
  en: {},
  ja: { state: '状態が変わった', 'first heard': 'はじめて話した', silent: '黙った', back: '戻った', added: '足した', joined: '自分で加わった', 'joined again': 'もう一度、加わった', 'asks to come back': '戻りたいと言っている', 'came back': '自分で戻った（新しい URL を出した）', 'controls changed': '操作の定義を変えた', 'day used up': '1日に送れる数を使い切ったので、断っている', 'found behind it': '後ろに、新しい端末がいた', approved: '入れた', changed: '設定を変えた', removed: '消した', 'key changed': '新しい鍵を出した', 'cut off': '話しすぎたので切った', 'same key twice': '同じ鍵で、つなぎ直しが続いている（同じ鍵が、2台に入っていないか）', 'values dropped': '入らなかった値がある', 'too old to start': '値が古かったので、Workflow を始めなかった', 'clock failed': '時計の中で、失敗があった',
    desired: 'こうなっていてと言った', 'joining allowed': '加わるための鍵を作った', 'dataset removed': '値の入れ物を消した', hook: '外から呼ばれた', 'too many calls': '呼ばれすぎたので断った', 'workflow added': 'Workflow を足した', 'workflow changed': 'Workflow を変えた', 'values removed': '値を消した', 'values put right': '値のずれを直した', 'value written': '値を書き残した', 'workflow started': 'Workflow を手で始めた', 'workflow on': 'Workflow を入れた', 'workflow off': 'Workflow を切った', 'workflow removed': 'Workflow を消した', 'app key added': 'プログラムの鍵を作った', 'app key changed': 'プログラムの鍵を替えた', 'app key removed': 'プログラムの鍵を消した',
    'only by hand': '人の手だけ、にした', 'no longer only by hand': '人の手だけ、をやめた', 'not signed': '署名が合わないものを断った', 'moved here': 'ほかの場所から来た', 'moved away': 'ほかの場所へ移した', 'file added': 'ファイルを置いた', 'file removed': 'ファイルを消した', 'rollout started': '少しずつ配りはじめた', 'rollout finished': '全部に配った', 'rollout stopped': '配るのを止めた', asked: 'お願いした', allowed: 'お願いに「はい」と言った', refused: 'お願いに「いいえ」と言った' },
};
