# Collect the temperature of a room (draft)

Put a thermometer in a room, keep its values, and look back at yesterday or last month. **It is complete at chapter 5.** What follows is only if you want it: when it gets hot, notify your phone and light an LED that stands in for a fan. **One device does it all.**

- **A tutorial for people who use it.** First do [Connecting a real board](board.md), up to "First, send one value".
- Without a device, you can follow the same steps with the program that plays the device in [the demo](try.md), and with **"Simulate the device"**.
- The sketch was run on a real ESP32, **but without a sensor: its answers were imitated** ([the check](../research/check-36-tutorial-sketches.ja.md), in Japanese).

On this page

- [1. What you will have](#1-what-you-will-have)
- [2. What you need](#2-what-you-need)
- [3. Wire it](#3-wire-it)
- [4. Upload the program](#4-upload-the-program)
- [5. Look and compare: it is complete](#5-look-and-compare-it-is-complete)
- [6. If you want: an Automation that notifies you](#6-if-you-want-an-automation-that-notifies-you)
- [7. If you want: an Automation that moves the fan](#7-if-you-want-an-automation-that-moves-the-fan)
- [8. Make it hot on purpose](#8-make-it-hot-on-purpose)
- [9. When it does not work](#9-when-it-does-not-work)
- [10. Change it for your own use](#10-change-it-for-your-own-use)

## 1. What you will have

![An ESP32 sends the temperature, HubShip keeps it, and you look at the graph. It is complete there. If you want, above 28°C for 5 minutes your phone is notified and the fan on the ESP32 goes on](img/fig-make-room.svg)

## 2. What you need

| What | How many | Keep in mind |
|---|---|---|
| ESP32 development board | 1 | |
| Board with an SHT30 or SHT31 temperature and humidity sensor | 1 | With four pins (I2C), for 3.3 V |
| Jumper wires | 4 | |
| HubShip, deployed | 1 | You can sign in to the Console |

No sensor yet? Make the inside of `readRoom()` in chapter 4 `temp = temperatureRead(); hum = NAN; return true;` and use the temperature inside the ESP32. It is much higher than that of the room.

## 3. Wire it

Unplug the USB first.

| Sensor | ESP32 |
|---|---|
| VCC (VIN) | 3V3 |
| GND | GND |
| SDA | 21 |
| SCL | 22 |

These numbers are for common ESP32 development boards. For an ESP32-S3 or C3, look at the description of the board and change `SDA_PIN` and `SCL_PIN` in chapter 4.

## 4. Upload the program

Add a device in the Console, with the name `room` and the tag `room`. Put the top Device URL (`wss://`) into `ADDRESS` below.

```cpp
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <Wire.h>
#include <HubShip.h>

const char *WIFI_NAME = "name of your Wi-Fi";
const char *WIFI_PASSWORD = "its password";
const char *ADDRESS = "wss://<Worker hostname>/<Device URL path>";
const int SDA_PIN = 21, SCL_PIN = 22, FAN_PIN = 2;   // 2: the LED on many boards
const uint8_t SENSOR = 0x44;                         // SHT30 / SHT31. On some boards it is 0x45

NetworkClientSecure net;
HubShipDevice device(net);

// Reads an SHT30 / SHT31 once. false if it cannot be read
bool readRoom(float &temp, float &hum) {
  Wire.beginTransmission(SENSOR);
  Wire.write(0x24); Wire.write(0x00);                // once, at high precision
  if (Wire.endTransmission() != 0) return false;
  delay(20);
  if (Wire.requestFrom(SENSOR, (uint8_t)6) != 6) return false;
  uint8_t b[6];
  for (int i = 0; i < 6; i++) b[i] = Wire.read();
  temp = -45 + 175 * ((b[0] << 8) | b[1]) / 65535.0f;
  hum = 100 * ((b[3] << 8) | b[4]) / 65535.0f;
  return true;
}

void setup() {
  Serial.begin(115200);
  pinMode(FAN_PIN, OUTPUT);
  Wire.begin(SDA_PIN, SCL_PIN);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(200);
  net.useBuiltinCACertBundle();

  device.onMeasure([] {                              // measure whenever it is our turn to report
    float temp, hum;
    bool ok = readRoom(temp, hum);
    device.state("sensor", ok ? "ok" : "no answer"); // report it when it cannot be read, too
    if (!ok) return;
    device.measured("temp", temp);
    if (!isnan(hum)) device.measured("hum", hum);
  });
  device.onDesired([](const char *json) {            // the desired state has arrived
    char fan[8] = "";
    HubShipJson::text(json, "fan", fan, sizeof fan);
    bool on = !strcmp(fan, "on");
    digitalWrite(FAN_PIN, on);
    device.state("fan", on ? "on" : "off");
  });
  device.state("fan", "off");
  device.begin(ADDRESS);
}

void loop() {
  device.loop();
}
```

**What you see now:** `temp` and `hum` appear on the **"Values"** tab. On the page of the device, its reported state shows `sensor` as `ok`. If it says `no answer`, go to chapter 9.

> **Do not send 0 when it cannot be read**
> If you send 0, a value stays that says it cooled down to 0°C, and Automations act on it. When it cannot be read, send no value and say so in the reported state.

## 5. Look and compare: it is complete

1. Open the Dashboard (the page that only shows values). Take the URL you have open, remove `#` and everything after it, and add `view/`. It is the same on a phone.
2. The graph of **"Today"** appears. While it stays open, new values are added as they arrive.
3. After a day, press **"Yesterday"**. You see how cold the night got, and at what hour it was hottest.
4. When there is more, press **"7 days"**, **"30 days"** or **"1 year"**. For a single day, use **"A day"**.

   ![The Dashboard, opened on a phone, with a graph of yesterday's temperature in two places](img/view-phone.png)
5. To measure one more place, add another device and upload the same sketch with its new Device URL. Select both in the Dashboard, and the two lines appear in one graph.
6. To use the values in a spreadsheet, press the device on the **"Values"** tab, then **"Export (CSV)"**.

**It is complete.** For many uses, keeping values and looking back at them is enough. The values go on being kept, even if you never make an Automation.

> **Automations work better once you have some values**
> How hot is "hot" differs from room to room. Collect for a week or so before you choose the threshold, and it will not notify you too often.

## 6. If you want: an Automation that notifies you

1. Sign in to the Console on the phone that should receive notifications, open the **"Events"** tab and press **"Notify this browser"**. Then press **"Send a test notification"** and see that it arrives. On an iPhone, add the page to the Home Screen first.
2. On the **"Automations"** tab, under **"Make one from a common shape"**, set **"Shape"** to **"Notify me when a value crosses a threshold"**.

| Field | Enter |
|---|---|
| **"Which devices"** | Choose **"tag"** and press `room` |
| **"Field"** | `temp` |
| **"When it goes"** | **"above"** |
| **"Threshold"** | `28` |
| **"For how many minutes"** | `5` |
| **"Notification text"** | `The room is hot: {{value}}°C` |

3. Press **"Backtest"** to see how often it would have notified you with the values so far. If that is too often, raise the threshold or the minutes.
4. Press **"Make it"**.

## 7. If you want: an Automation that moves the fan

In the same place, set **"Shape"** to **"While a value is beyond a threshold, let something run"**.

| Field | Enter |
|---|---|
| **"Which devices"** | **"tag"**, `room` |
| **"Field"**, **"When it goes"**, **"Threshold"** | `temp`, **"above"**, `28` |
| **"For how many minutes"** | `0` |
| **"Target to set"** | **"tag"**, `room` |
| **"What to set"** | `fan` |
| **"To what"** | `on` |
| **"And afterwards to"** | `off` |

> **Before you connect a real fan**
> Do not switch mains power with your own wiring. It can shock you or start a fire. Keep the LED at first, or switch a fan that runs on USB with a relay for low voltage.

## 8. Make it hot on purpose

You can follow it without waiting for a hot day.

1. On the page of the device, under **"Simulate the device"**, send `{"now": {"temp": 31}}`.
2. The LED lights up at once, because the Automation of chapter 7 waits 0 minutes.
3. When the next real value arrives and is below 28°C, the LED goes off after about 5 minutes.
4. The notification of chapter 6 comes only after 5 minutes. To see one at once, make an Automation with **"For how many minutes"** set to `0`, and remove it later.

What happened is kept under **"Runs"** when you open each Automation on the **"Automations"** tab.

## 9. When it does not work

| What you see | Where to look |
|---|---|
| `sensor` is `no answer` | SDA and SCL are swapped. VCC is not on 3V3. The sensor is one with the number 0x45 |
| The device is not in the list | [Connecting a real board](board.md), chapter 9 |
| The value is higher than the room | The sensor is right next to the ESP32. Move it away with wires |
| No notification comes | If **"Runs"** is empty, it did not start: it has not lasted 5 minutes, or the field differs. If it did start, notifications are not allowed |
| The LED does not light | On your board the LED has another number, such as 5. Is **"To what"** `on`? `ON` is something else |

## 10. Change it for your own use

| Use | What to change |
|---|---|
| Greenhouse | Threshold 32, tag `greenhouse`. With several, just add a device for each. One Automation stays enough |
| Fridge, freezer | Threshold 8, for 15 minutes, so that opening the door does not set it off. Use a waterproof sensor |
| Freezing | **"When it goes"** **"below"**, threshold 2 |
| Server room | Threshold 30. It matters if this stops, so also make **"Notify me when a device goes offline"** |
| On a battery | The sketch takes another form. See [Running on a battery](battery.md) |

For another sensor, see [Reading sensors, moving things](sensors.md).

Next: [A button and a door](make-button.md)
