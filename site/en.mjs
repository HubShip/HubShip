// はじめのページの英語版の言葉。左が index.html と top.js の文、右が英語。長いものから順に置きかえる。
// 日本語を直したら、ここも直す。残りがあれば、組み立てが失敗で止まる（コメントは見ない）
export default [
  // 頭
  ['<html lang="ja">', '<html lang="en">'],
  ['HubShip — 離れた所の様子がわかる、ひとりでに動く', 'HubShip — know what is happening far away, and let things run by themselves'],
  ['温度計、ボタン、扉、照明、画面をつなぐ、自分専用のしくみ。家でも、畑でも、店でも。', 'Connect thermometers, buttons, doors, lights and screens in a system of your own. At home, on a farm, in a shop.'],
  ['本文へ', 'Skip to content'], ['HubShip の紹介', 'About HubShip'],
  ['山のふもとの、ビニールハウスと家と店。時刻を動かすと、換気扇が回り、照明が点き、扉が開く', 'A greenhouse, a house and a shop at the foot of the mountains. Move the time, and the fan turns, the lights come on, a door opens'],
  // はじめの絵
  ['だれもいなくても、動く。', 'It runs while you are away.'],
  ['温度計、ボタン、扉、照明、画面をつなぐ、自分専用のしくみ。「こうなったら、こうする」を自分で決めて、家でも、畑でも、店でも。', 'Connect thermometers, buttons, doors, lights and screens in a system of your own. You decide what happens when. At home, on a farm, in a shop.'],
  ['さわってみる', 'Try it here'], ['使い道を見る', 'See the uses'], ['1日を動かす、止める', 'Play or pause the day'], ['aria-label="時刻"', 'aria-label="Time of day"'],
  ['ハウスが32度をこえた。換気扇が回りはじめる。', 'The greenhouse passes 32°C. The fan starts.'],
  ['1号ハウスが暑い', 'Greenhouse 1 is hot'], ['32.4度。換気扇を回しました', '32.4°C. The fan is on'],
  ['明け方、霜がおりそうな寒さ。知らせが来る。', 'Before dawn, cold enough for frost. You are told.'], ['霜がおりそうです', 'Frost is likely'], ['1号ハウスの外、2.1度', 'Outside greenhouse 1, 2.1°C'],
  ['朝7時。家の照明が、ひとりでに点く。', '7 in the morning. The lights at home come on by themselves.'], ['店が開く時刻。画面が、昼の表示に替わる。', 'The shop opens. Its screen changes for the day.'],
  ['涼しくなった。換気扇が止まる。', 'Cooler now. The fan stops.'], ['治まりました', 'Back to normal'], ['1号ハウス、27.8度', 'Greenhouse 1, 27.8°C'],
  ['温度計の電源が抜けた。黙ったことにも、気づける。', 'A thermometer lost its power. Silence is noticed too.'], ['温度計が答えません', 'The thermometer is silent'], ['1号ハウス。電源を見てください', 'Greenhouse 1. Check its power'],
  ['日が暮れた。帰る前に、家の照明が点く。', 'The sun is down. The lights at home come on before you get back.'],
  ['閉店のあと、扉が開いたまま10分。', 'After closing, a door has been open for 10 minutes.'], ['店の扉が開いたまま', 'The shop door is open'], ['10分たちました', 'For 10 minutes now'],
  ['枕元のボタンを1回。家じゅうの照明が消える。', 'One press at the bedside. Every light in the house goes out.'], ['みんな寝ている。温度は、ためつづけている。', 'Everyone is asleep. Temperatures are still being kept.'],
  // さわると、わかる
  ['さわると、わかる', 'Touch it and see'], ['どれも、このページの中だけの絵。本物の機器には、つながっていません。', 'These are drawings on this page. No real device is connected.'],
  ['部屋の温度計と換気扇', 'A thermometer and a fan in a room'], ['<b>暑い</b>', '<b>It is hot</b>'],
  ['暑くなったら、回る', 'Hot, so the fan turns'], ['温度を動かすと、決めた温度をこえたところで換気扇が回り、知らせが来る。境目も、自分で決める。', 'Move the temperature. Past the point you set, the fan turns and you are told. The point is yours to choose.'],
  ['部屋の温度 <b', 'Room temperature <b'], ['26.0度', '26.0°C'], ['換気扇を回す温度', 'Fan starts above'], ['30度', '30°C'], ['換気扇は、止まっています。', 'The fan is off.'],
  ["'度'", "'°C'"], ['${t.toFixed(1)}度。換気扇を回しました', '${t.toFixed(1)}°C. The fan is on'], ['換気扇が、回っています。${l - 2}度まで下がると止まります。', 'The fan is on. It stops at ${l - 2}°C.'],
  ['離れたランプを切り替えるボタン', 'Button that switches the distant lamp'], ['ボタンを押すと、離れたランプが点く', 'Press here, a lamp lights there'], ['隣の部屋でも、隣の町でも。もう一度押すと、消える。', 'In the next room or the next town. Press again to turn it off.'],
  ['ランプは、消えています。', 'The lamp is off.'], ['ランプが、点きました。', 'The lamp is on.'],
  ['玄関が開いたまま', 'The front door is open'], ['開けっぱなしに、気づく', 'Notice a door left open'],
  ['開けて、すぐ閉めれば、何も来ない。10分そのままなら、知らせが来る。ここでは、10分を5秒に縮めています。', 'Close it soon and nothing happens. Leave it for 10 minutes and you are told. Here, 10 minutes take 5 seconds.'],
  ['扉を開ける', 'Open the door'], ['扉を閉める', 'Close the door'], ['閉まっています。', 'It is closed.'], ['開いています。', 'It is open.'], ['開いて、${left}分。', 'Open for ${left} min.'], ['10分たちました。知らせが来ました。', '10 minutes. You have been told.'],
  ['数が変わると、画面が並び替わる', 'The numbers change, the screen reorders'], ['店の入口で数えた来店が、離れた店の画面に、大きい順に出る。お客さんを入れてみてください。', 'Visitors counted at each door appear on a screen in another shop, largest first. Send some customers in.'],
  ['きょうの来店', 'Visitors today'], ["'駅前'", "'Station'"], ["'港'", "'Harbour'"], ["'山手'", "'Hillside'"], ["'本町'", "'Main St.'"], ['${s[0]}に3人', '${s[0]} +3'],
  ['手前のボタンと、離れた所のランプ', 'A button up close and a lamp far away'], ['開け閉めできる扉', 'A door that opens and closes'], ['自分の家の中に、記録と決まりが置いてある絵', 'Records and rules kept inside your own house'],
  // 組み合わせ
  ['組み合わせは、自分で決める', 'You choose the combination'], ['きっかけと、することを、1つずつ選ぶ。', 'Pick one thing that happens and one thing to do.'],
  ['こうなったら', 'When'], ['こうする', 'Do'], ['土が乾いたら、水を出す。', 'When the soil dries out, turn the water on.'], ['測る側', 'To sense'], ['動く側', 'To act'], ['おまかせで選ぶ', 'Surprise me'],
  ['測る側と動く側には、それぞれ小さなコンピューター（ESP32 など）を1つずつ付けます。', 'Each side has one small computer, such as an ESP32.'],
  ['`${WHEN[w][1]}、${DO[d][1]}。`', '`${WHEN[w][1]}, ${DO[d][1].toLowerCase()}.`'],
  ['暑くなったら', 'When it gets hot'], ['温湿度センサー', 'Temperature and humidity sensor'], ['土が乾いたら', 'When the soil dries out'], ['土の水分センサー', 'Soil moisture sensor'], ['扉が開いたら', 'When a door opens'], ['磁石のスイッチ', 'Magnetic switch'],
  ['ボタンが押されたら', 'When a button is pressed'], ['押しボタン', 'Push button'], ['水もれしたら', 'When water leaks'], ['水もれセンサー', 'Leak sensor'], ['空気がこもったら', 'When the air is stale'], ['CO2 センサー', 'CO2 sensor'],
  ['川の水が増えたら', 'When the river rises'], ['水位のセンサー', 'Water level sensor'], ['朝7時になったら', 'When it is 7 a.m.'], ['要らない（時刻で始まる）', 'Nothing (the clock starts it)'], ['機器が黙ったら', 'When a device goes silent'], ['要らない（来ないことで気づく）', 'Nothing (its silence is the sign)'],
  ['スマホに知らせる', 'Tell my phone'], ['いつものスマホ', 'The phone you have'], ['換気扇を回す', 'Run the fan'], ['換気扇を入り切りする部品', 'A part that switches the fan'], ['照明を点ける', 'Turn the light on'], ['照明を入り切りする部品', 'A part that switches the light'],
  ['水を出す', 'Turn the water on'], ['水の弁かポンプ', 'Water valve or pump'], ['エアコンを入れる', 'Start the air conditioner'], ['リモコンのまねをする赤外線の LED', 'Infrared LED that acts as the remote'], ['音で呼ぶ', 'Sound a buzzer'], ["'ブザー'", "'Buzzer'"],
  ['画面を替える', 'Change the screen'], ['ブラウザーが動く画面', 'Any screen with a browser'], ['水を止める', 'Shut the water off'], ['電動の弁', 'Motorised valve'], ['記録に残す', 'Keep a record'], ["'要らない'", "'Nothing'"],
  // 場所
  ['家から、山の中まで', 'From the house to the hills'], ['場所ごとに、何ができて、どんなセンサーを置くかを集めました。', 'What you can do in each place, and which sensors it takes. (These pages are in Japanese.)'],
  ['<h3>家</h3>', '<h3>Home</h3>'], ['暑さ、開けっぱなし、照明、水もれ、水槽', 'Heat, open doors, lights, leaks, aquariums'], ['畑、牧場', 'Farm'], ['ハウス、霜、土の乾き、わな、いけす', 'Greenhouses, frost, dry soil, traps, fish pens'],
  ['店、宿', 'Shop, inn'], ['冷蔵庫、来店の数、掲示の画面', 'Fridges, visitor counts, signs'], ['工場、倉庫', 'Factory, warehouse'], ['動いている機械、作った数、呼び出し', 'Running machines, output, call buttons'], ['山、川、学校、趣味', 'Hills, rivers, schools, hobbies'], ['水位、雨量、教室の空気、発酵、気象台', 'Water level, rain, classroom air, brewing, weather'],
  // 本物の画面
  ['できあがりを、先に見る', 'See it before it is finished'], ['ここからは絵ではなく、いま動いている試しの作りの画面です。データは見本。', 'Not drawings from here on: these are screens of the trial build, showing sample data.'],
  ['2つのハウスの、きのうの温度のグラフ', 'Graph of yesterday in two greenhouses'], ['きのうの夜、何度まで下がったか。2つのハウスを並べて見る。', 'How cold did it get last night? Two greenhouses side by side.'],
  ['来た知らせの一覧', 'List of notices'], ['来た知らせ。暑い、治まりました、開いたまま。', 'Notices: hot, back to normal, left open.'], ['つないだものの一覧', 'List of connected things'], ['どれが動いていて、どれが止まっているか。', 'What is running, and what has stopped.'],
  ['img/view.png', 'img/en-view.png'], ['img/told.png', 'img/en-told.png'], ['img/devices.png', 'img/en-devices.png'],   // node tools/shots.mjs en
  // あなたのもの
  ['これは、あなたのもの', 'It belongs to you'], ['0円で続けられる見こみ', 'Expected to cost nothing to run'], ['家や1つの店のふだんの使い方なら、Cloudflare の無料の枠に収まる計算です。つなぐ機器の代金は、別にかかります。', 'By our estimate, everyday use in a home or one shop fits within the free tier of Cloudflare. The devices you connect cost extra.'],
  ['記録は、自分のアカウントの中', 'Records stay in your account'], ['HubShip を作った側には、届きません。', 'Nothing is sent to the makers of HubShip.'], ['いつでも持ち出せて、やめられる', 'Take it out, or stop, at any time'], ['記録も決まりも、書き出して持っていけます。', 'Export your records and your rules and take them with you.'],
  ['理由が読める', 'You can read why'], ['なぜ動いたか、なぜ動かなかったかが、あとからわかります。', 'Afterwards you can see why something ran, or why it did not.'],
  // 向かないこと
  ['向かないことも、先に', 'What it is not for'], ['命や財産の、ただ1つの守り', 'The only guard of life or property'], ['火災、医療、防犯。回線が切れると止まるので、気づくための助けとして使います。', 'Fire, medical care, security. It stops when the line is cut, so use it as a help in noticing.'],
  ['買ってきた家電を、どれでも', 'Any appliance off the shelf'], ['つながらないものが多く、自分で作った小さな機器をつなぐのが基本です。', 'Many will not connect. It is mainly for small devices you build yourself.'],
  ['映像の録画、機械の細かい制御', 'Video recording, fine machine control'], ['絶え間なく送りつづけるものは、対象の外です。', 'Anything that streams without a pause is out of scope.'], ['何千台もの機器', 'Thousands of devices'], ['家から、中小の規模のためのものです。', 'It is made for homes up to small and medium sites.'],
  // いま
  ['いま、ここまで来ています', 'Where it stands today'], ['HubShip は、作っている途中で、まだ配っていません。このページに書いたのは、できあがったときの姿です。配りはじめる時期は、決まっていません。', 'HubShip is still being made and is not yet released. This page describes it as it will be when finished. There is no release date yet.'],
  ['自分のパソコンで試す', 'Try it on your computer'], ['GitHub で見る', 'See it on GitHub'], ['試しの作りは、アカウントも機器もなしで、パソコンの中だけで動きます。コマンドを2つ打てる人向けです。', 'The trial build runs inside your computer, with no account and no device. You will need to type two commands. The steps are written in Japanese.'],
];
