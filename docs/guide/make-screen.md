# Numbers on a screen in the shop (draft)

Put the visitors counted in two shops in order, largest first, and show them on a screen in the shop. For the screen, **you only open a URL in a browser.** An old tablet will do, or a computer.

- **A tutorial for people who use it.** You can follow it without a device that counts, using **"Simulate the device"**. [The demo](try.md) works, too.
- The screen of chapter 5 and the page of chapter 6 are checked in a real browser, exactly as written here ([the test](../../test/tutorials.test.mjs)). The sketch of chapter 7 was run on a real ESP32, with presses imitated ([the check](../research/check-36-tutorial-sketches.ja.md), in Japanese).

On this page

- [1. What you will have](#1-what-you-will-have)
- [2. What you need](#2-what-you-need)
- [3. Add three devices](#3-add-three-devices)
- [4. Decide the order](#4-decide-the-order)
- [5. Open it on the screen](#5-open-it-on-the-screen)
- [6. Make it look the way you like](#6-make-it-look-the-way-you-like)
- [7. Count with a button](#7-count-with-a-button)
- [8. When it does not work](#8-when-it-does-not-work)
- [9. Change it for your own use](#9-change-it-for-your-own-use)

## 1. What you will have

![Shop 1 and shop 2 send their number of visitors to HubShip. The screen in the shop shows them, largest first](img/fig-make-screen.svg)

## 2. What you need

| What | How many | Keep in mind |
|---|---|---|
| A screen with a browser | 1 or more | It can reach HubShip |
| A device that counts | 0 or more | Without one, send the numbers by hand. Chapter 7 shows how to build one |

## 3. Add three devices

On the **"Devices"** tab. The screen is a device, too.

| Name | Tag |
|---|---|
| `shop 1` | `desk` |
| `shop 2` | `desk` |
| `shop screen` | `screen` |

For `shop screen` you get three Device URLs. Copy the bottom one, which ends with `/screen`.

On the page of `shop 1`, under **"Simulate the device"**, send `{"now": {"guests": 12}}`. For `shop 2`, send `{"now": {"guests": 20}}`.

## 4. Decide the order

On the **"Show"** tab, fill in **"Show values on devices"** and press **"Show"**.

| Field | Enter |
|---|---|
| **"Name"** | `Visitors` |
| **"Field"** | `guests` |
| **"Order"** | **"highest first"** |
| **"Which devices"** | **"tag"**, `desk` |
| **"Shown on"** | **"tag"**, `screen` |

![The form "Show values on devices", filled in as in the table above](img/try-board.png)

The same tab shows the numbers as they stand now. You can see them here even before there is a screen.

## 5. Open it on the screen

In the browser that will be the screen in the shop, open the **bottom** Device URL of `shop screen`, the one that ends with `/screen`. That is all: the numbers appear in large letters, largest first.

![An example of the screen of a device: the numbers of three shops, largest first](img/shop.png)

Send `{"now": {"guests": 25}}` from `shop 1`, and within seconds the order changes.

- Leave it open. If the connection breaks, it reconnects by itself.
- Full screen, and keeping the screen from going dark, are settings of the browser and the tablet.
- For several screens, **add one device for each and give each its own Device URL.** If the same URL is open in two places, only the newer one works. If they all have the tag `screen`, the one setting of chapter 4 is enough.

> **This URL is a secret**
> Whoever knows it can see the numbers on this screen. That, and reporting as `shop screen`, is all they can do. They cannot see or move any other device. If it gets out, use **"Regenerate its Device URL"** on the page of the device.

## 6. Make it look the way you like

To change colours or layout, or to show it next to a photo, make a page of your own. If chapter 5 is enough, skip this.

Make a folder and copy `clients/js/device.js` from the source of HubShip into it. In the same folder, make `screen.html` with this content.

```html
<!doctype html>
<meta charset="utf-8">
<title>Shop screen</title>
<style>
  body { font: 6vw/1.5 system-ui, sans-serif; margin: 4vw; background: #111; color: #fff; }
  table { width: 100%; } td:last-child { text-align: right; } #line { font-size: 2vw; color: #999; }
</style>
<h1 id="title">Visitors</h1>
<table id="rows"></table>
<p id="line">Connecting</p>
<script type="module">
  import { Device } from './device.js';
  const ADDRESS = 'wss://<Worker hostname>/<Device URL path of the shop screen>';

  const device = new Device(ADDRESS);
  device.onShow((boards) => {
    const rows = boards['Visitors'] ?? [];
    document.getElementById('rows').replaceChildren(...rows.map(([name, value]) => {
      const tr = document.createElement('tr');
      for (const text of [name, value ?? '—']) tr.insertCell().textContent = text;
      return tr;
    }));
    document.getElementById('line').textContent = 'Last change: ' + new Date().toLocaleTimeString();
  });
  device.start();
</script>
```

Serve that folder:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/screen.html` in a browser. The numbers appear, largest first. Send `{"now": {"guests": 25}}` from `shop 1`, and within seconds the order changes.

- **Do not open the file directly** (`file://`). The browser would not let it read `device.js` next to it.
- To show it on another screen, use the IP address of that computer (`http://<IP of the computer>:8000/screen.html`).
- For several screens, **add one device for each and give each its own Device URL.** Two screens with the same Device URL cut each other off. If you give them all the tag `screen`, the one setting of chapter 4 is enough.

Whoever opens the page can see the Device URL. Do not publish this page on the internet.

## 7. Count with a button

Someone at the desk presses once for every visitor. The button is wired as in chapter 3 of [A button and a door](make-button.md).

```cpp
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <Preferences.h>
#include <HubShip.h>

const char *WIFI_NAME = "name of your Wi-Fi";
const char *WIFI_PASSWORD = "its password";
const char *ADDRESS = "wss://<Worker hostname>/<Device URL path>";
const int BUTTON_PIN = 25;

NetworkClientSecure net;
HubShipDevice device(net);
Preferences store;                                   // survives a loss of power
uint32_t guests = 0;

void tell() {
  store.putUInt("guests", guests);
  device.measured("guests", guests);
  device.flush();
}

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  store.begin("counter");
  guests = store.getUInt("guests", 0);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(200);
  net.useBuiltinCACertBundle();
  device.onCommand("reset", [](const char *) -> const char * { guests = 0; tell(); return "0"; });
  device.begin(ADDRESS);
}

void loop() {
  device.loop();
  static bool was = false;
  static uint32_t last = 0;
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  if (pressed != was && millis() - last > 50) {      // bounces do not count
    was = pressed; last = millis();
    if (pressed) { guests++; tell(); }
  }
}
```

Let an Automation set it back to 0 every morning. Set **"Shape"** to **"At a time of day, send a Command"**, **"Time"** to `05:00`, **"Target to set"** to the **"tag"** `desk`, and **"Command"** to `reset`.

## 8. When it does not work

| What you see | Where to look |
|---|---|
| The screen of chapter 5 has nothing to show | `shop screen` is not included in **"Shown on"** of chapter 4 |
| The screen says the same URL is open somewhere else | The same URL is open in two places |
| The page of chapter 6 keeps saying "Connecting" | Does `ADDRESS` begin with `wss://` (`ws://` in the demo)? Is it the Device URL of `shop screen`? |
| Nothing appears at all | Did you open it with `file://`? Is `device.js` in the same folder? |
| It connects, but there are no rows | Is the **"Name"** of chapter 4 the same text as in `boards['Visitors']`? |
| One shop is missing | That device has not sent `guests` yet (it shows `—`) |
| Two screens drop in turn | They use the same Device URL |

## 9. Change it for your own use

| Use | What to change |
|---|---|
| The total made in a factory | Set **"Order"** to **"only the total"** |
| The temperature of each greenhouse | **"Field"** `temp`, and the tag of the greenhouses |
| Pictures or announcements | Hand out a file instead of a list. See [Four ways to move things](control.md) |
| The small screen of a microcontroller | Use `onShow` of the library. See [Libraries](library.md), chapter 3 |

Next: [More devices](fleet.md), or back to the [guide index](README.md)
