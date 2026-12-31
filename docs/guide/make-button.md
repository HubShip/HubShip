# A button and a door (draft)

A button that turns a light far away on and off, with every press. A door that notifies you when it has been open for 10 minutes. For both, **you connect one switch to a device.**

- **A tutorial for people who use it.** First do [Connecting a real board](board.md), up to "Turn on the LED from the Console".
- Without a device, you can follow the same steps with the program that plays the device in [the demo](try.md) (`p` is the button, `o` the door).
- The sketch was run on a real ESP32, **but without switches: pressing them was imitated** ([the check](../research/check-36-tutorial-sketches.ja.md), in Japanese).

On this page

- [1. What you will have](#1-what-you-will-have)
- [2. What you need](#2-what-you-need)
- [3. Wire it](#3-wire-it)
- [4. Upload the program](#4-upload-the-program)
- [5. Turn the light on and off with the button](#5-turn-the-light-on-and-off-with-the-button)
- [6. Notify me when the door stays open](#6-notify-me-when-the-door-stays-open)
- [7. Why the button and the door report different things](#7-why-the-button-and-the-door-report-different-things)
- [8. When it does not work](#8-when-it-does-not-work)
- [9. Change it for your own use](#9-change-it-for-your-own-use)

## 1. What you will have

![When the button is pressed, the ESP32 at the entrance sends an Event and HubShip switches the led of the light. When the door stays open for 10 minutes, your phone is notified](img/fig-make-button.svg)

## 2. What you need

| What | How many | Keep in mind |
|---|---|---|
| ESP32 development board | 2 | If you have only one, let `node tools/device.mjs` on a computer play the light |
| Push button | 1 | The BOOT button on the board will do |
| Magnetic switch (reed switch, door sensor) | 1 | With two wires and no battery, **closed while the magnet is near** |
| Jumper wires | 4 | |

For the light, use the device you made in chapter 5 of [Connecting a real board](board.md) as it is. Give it the tag `light`.

## 3. Wire it

For each switch, one side goes to a pin of the ESP32 and the other to GND. Direction does not matter.

| What | ESP32 |
|---|---|
| Button | 25 and GND (with the BOOT button you need no wires; set `BUTTON_PIN` in chapter 4 to 0) |
| Magnetic switch | 26 and GND |

You need no resistors. `INPUT_PULLUP` uses the one inside the ESP32. Put the switch on the door frame and the magnet on the door.

## 4. Upload the program

Add a device in the Console, with the name `entrance` and the tag `entrance`.

```cpp
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <HubShip.h>

const char *WIFI_NAME = "name of your Wi-Fi";
const char *WIFI_PASSWORD = "its password";
const char *ADDRESS = "wss://<Worker hostname>/<Device URL path>";
const int BUTTON_PIN = 25, DOOR_PIN = 26;

NetworkClientSecure net;
HubShipDevice device(net);

// A switch bounces when it is pressed. It counts as changed once it stays the same for 30 ms
struct Switch {
  int pin; bool closed = false, last = false; uint32_t since = 0;
  bool changed() {
    bool now = digitalRead(pin) == LOW;              // LOW when closed
    if (now != last) { last = now; since = millis(); }
    if (now == closed || millis() - since < 30) return false;
    closed = now;
    return true;
  }
};
Switch button{BUTTON_PIN}, door{DOOR_PIN};

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(DOOR_PIN, INPUT_PULLUP);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(200);
  net.useBuiltinCACertBundle();
  device.state("door", digitalRead(DOOR_PIN) == LOW ? "closed" : "open");
  device.begin(ADDRESS);
}

void loop() {
  device.loop();
  if (button.changed() && button.closed) {           // pressed; nothing is sent on release
    device.event("press");
    device.flush();                                  // send now, without waiting for our turn
  }
  if (door.changed()) {
    device.state("door", door.closed ? "closed" : "open");
    device.flush();
  }
}
```

**What you see now:** press the button, and `press` is added under **"Events"** on the page of the device. Open the door, and `door` in its reported state changes to `open`.

## 5. Turn the light on and off with the button

On the **"Automations"** tab, under **"Make one from a common shape"**, set **"Shape"** to **"A button that turns something on and off"**.

| Field | Enter |
|---|---|
| **"Which devices"** | Choose **"tag"** and press `entrance` |
| **"Event"** | `press` (already there) |
| **"Device to turn on and off"** | The device with the light |
| **"What to set"** | `led` |
| **"To what"**, **"And afterwards to"** | `on`, `off` (already there) |

![The shape "A button that turns something on and off", filled in as in the table above](img/try-turn.png)

Press **"Make it"**, then press the button. The light comes on. Press again, and it goes off.

- It looks at **what the light is like now** (its reported state). If you turned it off in the Console and then press, it comes on.
- It works for one device. To turn off many lights at once, the shape in chapter 6 of [the demo](try.md) is enough.

> **The button works right after you used the Console, too**
> Ordinary Automations leave alone for 15 minutes what a person set in the Console (manual override). This shape is made with a mark that says a person pressed (`person`), so the manual override does not apply to it (on trial). Do not add the mark to Automations that follow a temperature or the clock.

## 6. Notify me when the door stays open

Under **"Make one from a common shape"**, set **"Shape"** to **"Notify me when something stays that way too long"**.

| Field | Enter |
|---|---|
| **"Which devices"** | **"tag"**, `entrance` |
| **"Which part of the reported state"** | `door` |
| **"Is"** | `open` |
| **"For how many minutes"** | `10` |
| **"Notification text"** | `The door at {{device}} is still open` |

To try it, use `1` in place of `10`, open the door and wait a minute. When you close it, you are notified that it is no longer so.

> **Do not make it your only protection against burglars**
> In a power cut, or when Wi-Fi is down, no notification comes. Use it as a help in noticing.

## 7. Why the button and the door report different things

The switches are the same, but what they report is not.

| | Button | Door |
|---|---|---|
| What it reports | An Event (it was pressed) | A reported state (it is open, it is closed) |
| What you want to know | That it happened, each time | What it is like now, and for how long |
| If the connection was down | It arrives later. **If it is older than 15 minutes, it is only kept and moves nothing** | What it is like when it connects again arrives |

If a door sent an Event "opened", you could not count 10 minutes, and if one went missing, the door would seem closed for ever. More about this: [Four ways to move things](control.md).

## 8. When it does not work

| What you see | Where to look |
|---|---|
| One press switches twice | The switch bounces. Change `30` to `50` |
| `door` is always `open` | The magnet is too far away. The switch is not connected to GND |
| `door` becomes `closed` when you open it | A kind that opens when the magnet is near. Swap `closed` and `open` |
| You press and the light does not change | Look at **"Runs"** of the Automation. If it is empty, `press` did not arrive |
| Every press turns it on, never off | The device with the light does not report the state `led` (`device.state` in chapter 5 of [Connecting a real board](board.md)) |

## 9. Change it for your own use

| Use | What to change |
|---|---|
| A bell for visitors | Notify with `press` as the trigger. See the [Automation recipes](recipes.md) |
| A fridge left open | Set the time in chapter 6 to `2` |
| Whether a room is free | Look at `door` in the list of devices |
| One button that turns everything off | Use the shape in chapter 6 of [the demo](try.md), with the **"tag"** `light` and **"To what"** `off` |

Next: [Numbers on a screen in the shop](make-screen.md)
