// The words of the figures of the guides (site/figures.mjs). A figure is drawn in English when all of its words are here.
// The others are used only by guides that are in Japanese so far.
export default {
  '端末': 'Devices', 'センサー': 'Sensor', '電源': 'Power', '扉': 'Door',
  // whole
  '端末と人は、直接は話さない。どちらも、あいだにある HubShip に話しかける': 'Devices and people do not talk to each other directly. Both talk to HubShip in between',
  '人': 'People', '値を送る\n指示を受け取る': 'send values,\nget Commands', '見る、指示を書く\n決まりを作る': 'look, set,\nmake rules',
  '自分の Cloudflare のアカウントの中': 'in your own Cloudflare account', '値をためる　渡すものを預かる\n決まりを動かす': 'keeps values, holds what is to be\nhanded over, runs the rules',
  // two-ways
  'つないだままの端末には、指示がすぐ届く。ときどき来る端末には、次に来たときに届く': 'A Command reaches a connected device at once. It reaches a device that visits now and then at its next visit',
  'つないだまま': 'Connected', '電源のある端末。動かされる端末': 'Devices with power. Devices that are moved', '指示': 'Command', 'すぐ届く（1秒ほど）': 'arrives at once (about a second)',
  'ときどき': 'Now and then', '電池で眠る端末。測るだけの端末': 'Devices that sleep on a battery, or only measure', '次に来たときに届く': 'arrives at the next visit',
  // make-room
  '温度センサーの値を ESP32 が HubShip に送る。28度を5分こえたら、スマホに知らせ、ESP32 につないだ fan を on にする。治まったら off にする': 'An ESP32 sends the temperature to HubShip. When it is above 28°C for 5 minutes, your phone is told and the fan on the ESP32 goes on. When it is over, the fan goes off',
  '知らせる': 'tells you', 'fan を on に': 'fan on', '28度を5分こえたら、知らせて、回す': 'Above 28°C for 5 minutes: tell me, run the fan', '治まったら、fan を off に': 'When it is over, fan off',
  // make-button
  'ボタンが押されると、入口の ESP32 ができごとを送り、HubShip が照明の led を反対にする。扉が10分開いたままなら、スマホに知らせる': 'When the button is pressed, the ESP32 at the entrance sends an Event and HubShip switches the led of the light. When the door stays open for 10 minutes, your phone is told',
  '「入口」': 'entrance', '「照明」': 'light', 'ボタン': 'Button', '押されたら、led を反対に': 'Pressed: switch the led', '10分、開いたままなら、知らせる': 'Open for 10 minutes: tell me',
  // make-screen
  '1号店と2号店が、客の数を HubShip に送る。店の画面には、多い順に並んで出る': 'Shop 1 and shop 2 send their number of visitors to HubShip. The screen in the shop shows them, largest first',
  '1号店': 'Shop 1', '2号店': 'Shop 2', '店の画面（何台でも）': 'shop screens, any number',
  // node
  'センサーノードの中身は、測る部品、小さなコンピューター、つながり方、電源の4つ。HubShip に話しかける': 'Inside a sensor node: a part that measures, a small computer, a way to connect, and power. It talks to HubShip',
  'センサーノード': 'Sensor node', '測る部品': 'Sensor', '温度、扉…': 'heat, door…', 'コンピューター': 'Computer', 'ESP32 など': 'ESP32 etc.', 'つながり方': 'Connection', 'USB、電池': 'USB, battery',
  // node-types
  '置く所で、つなぎ方が決まる。コンセントと Wi-Fi があれば A。Wi-Fi だけなら B。どちらもなければ C。C には、Wi-Fi のある所に中継が1台要る': 'Where you place it decides how it connects. With a socket and Wi-Fi, A. With Wi-Fi only, B. With neither, C, which needs one relay where there is Wi-Fi',
  'コンセントも、Wi-Fi もある': 'A socket and Wi-Fi', 'つないだまま。すぐ動く': 'Stays connected. Acts at once', 'Wi-Fi で、つないだまま': 'Wi-Fi, connected',
  'Wi-Fi だけ、届く': 'Wi-Fi only', '電池で眠り、ときどき起きて送る': 'Sleeps on a battery, wakes now and then to send', 'Wi-Fi で、ときどき': 'Wi-Fi, now and then',
  'どちらも、ない': 'Neither', '遠くまで届く無線で、中継へ': 'A long-range radio to a relay', '無線': 'radio', '中継から、Wi-Fi': 'relay, by Wi-Fi',
};
