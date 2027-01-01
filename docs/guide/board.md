# Connecting a real board (draft)

From getting an ESP32 to sending one value and turning on its LED from the Console. Also how to find out why it does not connect.

- **For people who use it.** This is step 3, "Make a Workspace and connect a device", of [From beginning to end](tour.md).
- You can try all of this without a board, with **"Simulate the device"** in the Console. There is no hurry to get hardware.
- 【Undecided: how the library is distributed, and whether it will be in the Arduino library list. Here it is installed from a ZIP】

On this page

- [1. What you need](#1-what-you-need)
- [2. Prepare your computer](#2-prepare-your-computer)
- [3. Add the device in the Console](#3-add-the-device-in-the-console)
- [4. First, send one value](#4-first-send-one-value)
- [5. Turn on the LED from the Console](#5-turn-on-the-led-from-the-console)
- [6. Take a one-time Command](#6-take-a-one-time-command)
- [7. What happened](#7-what-happened)
- [8. Certificates and the clock](#8-certificates-and-the-clock)
- [9. When it does not connect](#9-when-it-does-not-connect)
- [10. Other than an ESP32](#10-other-than-an-esp32)
- [11. Before it leaves your desk](#11-before-it-leaves-your-desk)

## 1. What you need

| What | Keep in mind |
|---|---|
| An ESP32 development board | One with an LED and a button on it is easiest to try |
| A USB cable | **One that carries data.** With a charging cable, the computer does not see the board |
| A computer | For the Arduino IDE |
| Wi-Fi | **2.4 GHz.** Most ESP32 boards cannot use 5 GHz. Have the name and the password ready |
| HubShip | Deployed, and you can sign in to the Console ([Deploying](install.md)) |

You do not need a sensor yet. The ESP32 has a thermometer inside.

## 2. Prepare your computer

1. Install the [Arduino IDE](https://www.arduino.cc/en/software).
2. Add ESP32 to its boards: search for `esp32` in the Boards Manager and install it, version 3 or later.
3. Install the HubShip library. Download [hubship-arduino](https://github.com/HubShip/hubship-arduino) as a ZIP, then choose Sketch → Include Library → Add .ZIP Library.
4. Connect the board, and choose the board type and the port under Tools.

You need no other library. WebSocket and reading JSON are inside the HubShip library.

## 3. Add the device in the Console

1. Open the Workspace and add a device. Name it "ESP32 on my desk".
2. **Its Device URL is shown once.** Copy the top one, which begins with `wss://`. After you close it, you cannot see it again. If you lose it, use **"Regenerate its Device URL"**.

```text
wss://<Worker hostname>/<Device URL path>
```

`<Worker hostname>` is the first part of the URL in which the Console is open (after `https://`, up to the first `/`).

## 4. First, send one value

```cpp
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <HubShip.h>

const char *WIFI_NAME = "name of your Wi-Fi";
const char *WIFI_PASSWORD = "its password";
const char *ADDRESS = "wss://<Worker hostname>/<Device URL path>";

NetworkClientSecure net;
HubShipDevice device(net);

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(200);
  net.useBuiltinCACertBundle();           // the certificates that come with the board

  device.onMeasure([] {                   // called whenever it is its turn to report
    device.measured("temp", temperatureRead());
  });
  device.begin(ADDRESS);
}

void loop() {
  device.loop();                          // connects, sends, receives, reconnects
}
```

Upload it and look at the list of devices. "ESP32 on my desk" starts to report, and `temp` appears under the values.

- Inside `onMeasure` you only measure and report the value. **You do not write when to send.** The Worker sets the reporting interval, 60 seconds at first.
- If you cannot wait 60 seconds, set the reporting interval of this device to 10 in the Console. The program stays as it is.

## 5. Turn on the LED from the Console

First, add the number of the LED pin at the top, below the `#include` lines. With the board type "ESP32 Dev Module", `LED_BUILTIN` is not defined and compiling stops (`'LED_BUILTIN' was not declared`). On many development boards it is 2. If yours differs, use its number.

```cpp
#ifndef LED_BUILTIN
#define LED_BUILTIN 2
#endif
```

Then add this in `setup()`, before `device.begin(ADDRESS);`.

```cpp
  pinMode(LED_BUILTIN, OUTPUT);
  device.onDesired([](const char *json) {            // the desired state has arrived
    char led[8] = "";
    HubShipJson::text(json, "led", led, sizeof led);
    bool on = !strcmp(led, "on");
    digitalWrite(LED_BUILTIN, on);
    device.state("led", on ? "on" : "off");          // report what it is like now
  });
  device.state("led", "off");
```

On the **"Act"** tab, choose "ESP32 on my desk" as the target and set `led` to `on`. It lights up in about a second, and the Console shows that it is in sync.

- What arrives is **the whole desired state as it is now.** It also arrives right after connecting. Even if you cut the power and restore it, the LED goes back to what was set.
- If you forget `device.state(...)`, the LED lights up but the Console never shows it as in sync.

## 6. Take a one-time Command

```cpp
  device.onCommand("blink", [](const char *args) -> const char * {
    int times = (int)HubShipJson::number(args, "times", 3);
    for (int i = 0; i < times && i < 20; i++) {
      digitalWrite(LED_BUILTIN, HIGH); delay(150);
      digitalWrite(LED_BUILTIN, LOW);  delay(150);
    }
    return "blinked";                                // the result, shown in the Console
  });
```

On the **"Act"** tab, send the Command `blink` with `{"times": 5}`. It blinks five times, and the Console shows that it is done, with `blinked`. If the connection breaks and the same Command arrives again, it still blinks only once.

To report that a button was pressed, send an Event.

```cpp
  if (pressed) { device.event("press"); device.flush(); }   // flush: send now, without waiting for its turn
```

## 7. What happened

![When the ESP32 connects, the clock, the reporting interval and desired come back. When it sends the temperature, a point appears on the graph of the open screen. When you set led to on on the screen, it reaches the ESP32, which lights it, and the screen shows that it is in sync](img/fig-board.svg)

1. The ESP32 connects. Its Device URL says which device it is.
2. It gets the clock, the reporting interval (60 seconds) and the whole desired state.
3. It sends `temp: 41.2`. HubShip passes it on to every open screen, and the graph gets a point.
4. You set `led` to `on`. HubShip tells the ESP32 at once: `desired: {"led": "on"}`.
5. The ESP32 lights the LED and answers `state: {"led": "on"}`. The Console shows that it is in sync.

There is no sign-in and no step to identify the device. The path of the Device URL says which device it is.

## 8. Certificates and the clock

- **There is no road without encryption (HTTP).** HubShip takes HTTPS and WSS only. The Device URL is a secret, so without encryption anyone along the way could read it.
- To check that the other side is genuine, the bundle of certificates inside the ESP32 core is used (`useBuiltinCACertBundle()`). **There is nothing to paste in, and nothing that you have to replace when it expires.**
- The clock of the device does not have to be right. Values say how many seconds ago they were measured.

> **If you did not**
> Some programs have the server's certificate pasted in. Certificates are replaced every few months. On that day, every device stops connecting, and you have to reload them one by one, by hand.

## 9. When it does not connect

Printing the problems the library noticed to the Serial Monitor helps to find the cause.

```cpp
  static const char *said = "";
  if (device.problem() != said) { said = device.problem(); if (*said) Serial.println(said); }
```

| What you see | Likely cause |
|---|---|
| No port appears | A charging cable. A missing driver |
| It stops at Wi-Fi | Wait about 40 seconds first; it usually takes a few seconds, but sometimes over 30. If that does not help: a 5 GHz network, the password, a weak signal |
| Wi-Fi works, but the device is not in the list | The URL begins with `http://` or `ws://`. The Device URL was copied wrongly (a space before or after, the last character). An old Device URL after you regenerated it |
| It connects and drops again and again | The same Device URL is on two boards. The USB port gives too little power |
| Values appear, but the LED does not light | A different name (`led` and `LED`). A different value (`"on"` and `true`). A different LED pin |
| Trouble where there are several access points | The ESP32 joins the first access point it finds, not the strongest. Write `WiFi.setScanMethod(WIFI_ALL_CHANNEL_SCAN);` before `WiFi.begin()` |

A wrong Device URL gets the same answer as any unknown path: not found. It will not tell you that you were close. If in doubt, regenerate the Device URL and load it again.

## 10. Other than an ESP32

| Where it runs | What to use |
|---|---|
| Raspberry Pi, a computer, Node.js, a browser | The JavaScript library (one file) |
| Raspberry Pi, a computer | The Python library (one file, no other packages) |
| Another microcontroller | With a `Client` that speaks TLS, the Arduino library should work. Only the ESP32 has been checked |
| Anything else | If it can POST over HTTPS, it can connect ([How connections work](connection.md), chapter 10) |

The three libraries use the same names for the same things ([Libraries](library.md)).

### The smallest way to send

POST this to the Device URL. You can try it from a computer, too.

```sh
curl -X POST "https://<Worker hostname>/<Device URL path>" -d '{"now": {"temp": 21.5}}'
```

| Part | Meaning |
|---|---|
| `https://<Worker hostname>` | The hostname of your HubShip Worker. It is set when you deploy |
| `/<Device URL path>` | Which device it is. Shown once in the Console, when you add the device |
| `{"now": {"temp": 21.5}}` | "The value named temp, measured now, is 21.5." You choose the name (the field) |

`now` is the simplest way, and one that **can lose values**: what was measured while the connection was down is kept nowhere. The way that loses nothing adds a sequence number and "how many seconds ago" to each value ([Designing values](data.md), [How connections work](connection.md)).

## 11. Before it leaves your desk

- [ ] After you cut the power and restore it, it connects by itself
- [ ] After you turn Wi-Fi off and on, it comes back by itself, and the values from in between are filled in
- [ ] After it moves something, it says so in its reported state (the Console shows that it is in sync)
- [ ] It puts the version of its program in its reported state (`device.state("fw", "1.0")`), so you can tell later which devices are old
- [ ] You made an Automation for when it goes offline
- [ ] No program with a Device URL in it is in a public place
- [ ] If you build many, they use a Provisioning URL and not a Device URL for each ([More devices](fleet.md))
- [ ] If it goes far away, you can replace its program from afar ([Updating the programs of devices](updating-devices.md))

Next: [Handling URLs and keys](security.md). To build something first: [Collect the temperature of a room](make-room.md)
