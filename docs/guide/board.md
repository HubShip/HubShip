# Connect a board

Now a small board does what your computer just did. At the end, the temperature of the room is recorded every minute, all by itself.

This guide has in mind an [M5Stack](https://docs.m5stack.com/) board with a temperature unit plugged in by a cable, because that needs no soldering. **With other boards and sensors you do the same things.** What changes with the board and what does not are written apart.

## 1. Settle who does what first

The work falls into three parts.

![Your program takes care of sensors and lights, the library of sending, holding and trying again, and HubShip of keeping, showing and automating](img/fig-split.svg)

| Who | Does what | With another board |
|---|---|---|
| **You** | Read the sensor, turn on the light | You rewrite it |
| **The library** | Connect, send, receive, try again after a failure | Stays the same |
| **HubShip** | Keep, show, automate | Stays the same |

How to read a sensor is written in the instructions of that part. How to send is the same for every part. If you do not mix the two, then changing the sensor later means changing one place.

## 2. What to prepare

| Thing | What to check when choosing |
|---|---|
| A board with Wi-Fi | One with an ESP32 inside, certified for radio use in your country |
| A temperature sensor | One that simply plugs into the board is easiest |
| A USB cable | **One that carries data.** With a charging-only cable the computer does not see the board |
| Wi-Fi at 2.4 GHz | Many boards cannot use 5 GHz |

On your computer, install the [Arduino IDE](https://www.arduino.cc/en/software) and follow the instructions of your board until you can select it. Then find `HubShip` in the "Library Manager" and install it. If it asks whether to install what it depends on, install all of it.

## 3. First, check the connection with made-up values

Do not connect the sensor yet. If you start the sensor and the connection together and something fails, you cannot tell which one it was.

Copy the **connection URL** from "Connections" in the console. It is not the shared sending URL of the page before.

```cpp
#include <WiFi.h>
#include <HubShip.h>

const char *WIFI_SSID = "your-ssid";
const char *WIFI_PASSWORD = "your-password";
const char *CONNECT_URL = "https://<address>/<connection>";

HubShip hub;

// ---- What changes with the board ----
void startBoard() {}
float readTemp() { return 20 + random(50) / 10.0; }   // made up, for now

// ---- From here on, the same for every board ----
void setup() {
  Serial.begin(115200);
  startBoard();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  Serial.println("Wi-Fi: OK");
  hub.begin(CONNECT_URL);
}

void loop() {
  hub.loop();                                  // call it again and again. It returns at once

  static uint32_t last = 0;
  if (last == 0 || millis() - last >= 60000) { // every minute
    last = millis();
    const float temp = readTemp();
    if (!isnan(temp)) {                        // send only what could be read
      JsonDocument record;
      record["temp"] = temp;
      hub.send("climate", record);
    }
  }
}
```

Upload it, and one more entry appears in "Devices" of the console. Name it "Living room thermometer". In "Data", `climate` gets a new point every minute.

> **Do not publish the sketch as it is now.** It contains your Wi-Fi password and the connection URL.

## 4. Make the temperature real

Connect the sensor, and rewrite only the inside of `startBoard()` and `readTemp()`.

```cpp
void startBoard() {
  // start using the sensor: copy it from the example of the part's own library
}

float readTemp() {
  // read with the part's own library and return the value. If it cannot be read, return NAN
  return NAN;
}
```

What to write depends on the part. For M5Stack units there are examples on the [product pages](https://docs.m5stack.com/). First check that the example alone shows a temperature, then copy from it.

- Warm the sensor with your finger. The graph goes up.
- **Do not return 0 when it could not be read.** Later you could not tell a loose cable from a real 0°C.
- If it measures humidity too, add `record["humidity"] = …` and send it in the same record.

## 5. What is going on

Behind the one line `hub.send`, the library does this.

![The library sends the identifier to the connection URL and gets a URL of its own, and sends to that from then on. When refused, it connects again and sends what was refused once more](img/fig-connect.svg)

- It keeps its own URL where it survives a power cut.
- While it cannot connect, it holds the values together with the time they were measured, and tries again after a pause.

If the identifier is the same, HubShip treats it as **the same device**. Rewrite the program or reset the board, and it comes back as "Living room thermometer". If you write nothing, the identifier is the MAC address of the board.

Try switching your router off for a few minutes. When it is back, the points in between are filled in as well.

## 6. When it does not connect

Check from the top. If an earlier step has not worked, looking further down finds nothing.

| What you see | The usual cause |
|---|---|
| The computer does not see the board | A charging-only cable |
| `Wi-Fi: OK` does not appear | Wi-Fi at 5 GHz only, or a mistyped password. Try the hotspot of your phone |
| It does not appear in "Devices" | The connection URL was not copied correctly, or it is the shared sending URL |
| The device is there, but no values come | `readTemp()` returns `NAN`. Does the sensor's own example work? |
| It says the program is too big | In the settings of the board (Partition Scheme), choose one with more room for the program |

---

Previous: [Send once, and look](send.md) / Next: [Look at what you collected](look.md)
