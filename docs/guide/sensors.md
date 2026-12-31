# Reading sensors, moving things (draft)

For common parts: how to wire them, and a short program that reads them. Use these in place of the measuring part of the sketches in [Connecting a real board](board.md) and [Collect the temperature of a room](make-room.md).

- **For people who use it.** A page to open when you need it. Which part to choose is in [Uses, and the devices they need](uses.md).
- None of these needs another library. They were **checked to compile for the ESP32. They have not been run with the parts connected yet.**
- Pin numbers are for common ESP32 development boards.

On this page

- [1. The part you replace](#1-the-part-you-replace)
- [2. Before you wire](#2-before-you-wire)
- [3. Temperature and humidity (SHT30, SHT31, SHT40)](#3-temperature-and-humidity-sht30-sht31-sht40)
- [4. Temperature of water or a fridge (DS18B20)](#4-temperature-of-water-or-a-fridge-ds18b20)
- [5. Soil moisture (reading a voltage)](#5-soil-moisture-reading-a-voltage)
- [6. Distance to the water (ultrasound)](#6-distance-to-the-water-ultrasound)
- [7. Weight (HX711)](#7-weight-hx711)
- [8. People moving, leaks, doors (yes or no)](#8-people-moving-leaks-doors-yes-or-no)
- [9. Rain, turns (counting)](#9-rain-turns-counting)
- [10. Moving things: switching, servos](#10-moving-things-switching-servos)
- [11. Do not trust every value you read](#11-do-not-trust-every-value-you-read)

## 1. The part you replace

Every part becomes a function that reads once and returns whether it worked. The rest is the same.

```text
 onMeasure (our turn to report) ── read ──┬─ it worked   → measured("temp", value)
                                          └─ it did not  → send no value, state("sensor", "no answer")
```

Copy the function from a chapter below and call it inside `onMeasure`.

## 2. Before you wire

- **Cut the power before you connect or disconnect a wire.**
- The pins of an ESP32 take up to 3.3 V. **Never feed them a 5 V signal directly.** Lower it with two resistors, or put a converter in between.
- To read a voltage, use pins **32 to 39.** While Wi-Fi is in use, others may not work ([Espressif explains](https://docs.espressif.com/projects/esp-faq/en/latest/software-framework/peripherals/adc.html)).
- Pins 34 to 39 can only read. They cannot drive anything.
- Do not connect anything on mains power.

## 3. Temperature and humidity (SHT30, SHT31, SHT40)

VCC → 3V3, GND → GND, SDA → 21, SCL → 22. For SHT30 and SHT31, use the code in chapter 4 of [Collect the temperature of a room](make-room.md). The SHT40 is asked differently, and its humidity is calculated differently.

```cpp
#include <Wire.h>
// in setup(): Wire.begin(21, 22);
bool readSht40(float &temp, float &hum) {
  Wire.beginTransmission(0x44);
  Wire.write(0xFD);                                  // measure at high precision
  if (Wire.endTransmission() != 0) return false;
  delay(10);
  if (Wire.requestFrom(0x44, 6) != 6) return false;
  uint8_t b[6];
  for (int i = 0; i < 6; i++) b[i] = Wire.read();
  temp = -45 + 175 * ((b[0] << 8) | b[1]) / 65535.0f;
  hum = constrain(-6 + 125 * ((b[3] << 8) | b[4]) / 65535.0f, 0.0f, 100.0f);
  return true;
}
```

### CO2 (SCD41)

Wired the same way. It measures by itself every 5 seconds. For the first few minutes after power-on, the values are not steady.

```cpp
// in setup(): Wire.begin(21, 22); co2Start();
static bool co2Say(uint16_t what) { Wire.beginTransmission(0x62); Wire.write(what >> 8); Wire.write(what & 0xFF); return Wire.endTransmission() == 0; }
bool co2Start() { delay(1000); return co2Say(0x21B1); }  // start measuring every 5 seconds
bool readCo2(float &ppm) {
  if (!co2Say(0xE4B8)) return false;                 // is there a new value?
  delay(1);
  if (Wire.requestFrom(0x62, 3) != 3) return false;
  uint16_t ready = Wire.read() << 8; ready |= Wire.read(); Wire.read();
  if (!(ready & 0x07FF) || !co2Say(0xEC05)) return false;
  delay(1);
  if (Wire.requestFrom(0x62, 9) != 9) return false;  // CO2, temperature, humidity (2 bytes and 1 check byte each)
  uint16_t v = Wire.read() << 8; v |= Wire.read();
  while (Wire.available()) Wire.read();
  ppm = v;
  return v > 0;
}
```

Outdoor air has about 420 ppm. Open a window and see whether it gets there.

## 4. Temperature of water or a fridge (DS18B20)

Red → 3V3, black → GND, data → 4. **Put a 4.7 kΩ resistor between data and 3V3.** Without it, you cannot read it. The code below is for a single sensor on the wire.

```cpp
const int DS_PIN = 4;
static bool dsReset() {
  pinMode(DS_PIN, OUTPUT_OPEN_DRAIN);
  digitalWrite(DS_PIN, LOW);  delayMicroseconds(480);
  digitalWrite(DS_PIN, HIGH); delayMicroseconds(70);
  bool there = digitalRead(DS_PIN) == LOW;           // if it is there, it answers by pulling the line down
  delayMicroseconds(410);
  return there;
}
static bool dsBit(bool out) {                        // writing a 1 and reading look the same
  noInterrupts();
  digitalWrite(DS_PIN, LOW);  delayMicroseconds(out ? 3 : 60);
  digitalWrite(DS_PIN, HIGH); delayMicroseconds(out ? 9 : 5);
  bool in = digitalRead(DS_PIN);
  interrupts();
  delayMicroseconds(55);
  return in;
}
static void dsWrite(uint8_t v) { for (int i = 0; i < 8; i++) dsBit(v >> i & 1); }
static uint8_t dsRead() { uint8_t v = 0; for (int i = 0; i < 8; i++) v |= dsBit(true) << i; return v; }

bool readDs18b20(float &temp) {
  if (!dsReset()) return false;
  dsWrite(0xCC); dsWrite(0x44);                      // start measuring
  delay(750);
  if (!dsReset()) return false;
  dsWrite(0xCC); dsWrite(0xBE);                      // get the result
  uint8_t b[9], crc = 0;
  for (uint8_t &x : b) x = dsRead();
  for (int i = 0; i < 8; i++) for (int k = 0, v = b[i]; k < 8; k++, v >>= 1) crc = (crc ^ v) & 1 ? crc >> 1 ^ 0x8C : crc >> 1;
  if (crc != b[8]) return false;                     // garbled on the way
  temp = (int16_t)(b[1] << 8 | b[0]) / 16.0f;
  return true;
}
```

With several on one wire, each has to be called by its number. In that case it is easier to use the Arduino libraries OneWire and DallasTemperature.

## 5. Soil moisture (reading a voltage)

VCC → 3V3, GND → GND, signal → 34.

```cpp
const int SOIL_PIN = 34, DRY = 2600, WET = 1100;     // replace with what your own soil gives (millivolts)
bool readSoil(float &percent) {
  uint32_t sum = 0;
  for (int i = 0; i < 16; i++) { sum += analogReadMilliVolts(SOIL_PIN); delay(2); }
  int mv = sum / 16;
  if (mv < 100 || mv > 3100) return false;           // a wire is off
  percent = constrain(100.0f * (DRY - mv) / (DRY - WET), 0.0f, 100.0f);
  return true;
}
```

`DRY` and `WET` differ for each sensor. **Look at `mv` in dry soil and in soil you have just watered, and set them from that.** Current sensors and other parts that answer with a voltage are read the same way.

## 6. Distance to the water (ultrasound)

JSN-SR04T, HC-SR04 and others. 5V → 5V (VIN), GND → GND, Trig → 25, Echo → 26 **through resistors that lower it**. Echo may come back at 5 V.

```cpp
const int TRIG = 25, ECHO = 26;
// in setup(): pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT);
bool readDistance(float &cm) {
  float got[5]; int n = 0;
  for (int i = 0; i < 5; i++) {
    digitalWrite(TRIG, HIGH); delayMicroseconds(20); digitalWrite(TRIG, LOW);
    uint32_t us = pulseIn(ECHO, HIGH, 40000);
    if (us) got[n++] = us / 58.0f;                   // from the speed of sound
    delay(60);                                       // let the last sound die away
  }
  if (n < 3) return false;
  for (int i = 1; i < n; i++) for (int k = i; k && got[k] < got[k - 1]; k--) { float t = got[k]; got[k] = got[k - 1]; got[k - 1] = t; }
  cm = got[n / 2];                                   // the middle one: a single bad reading does not pull it
  return cm > 25;                                    // too close is unreliable
}
```

For the water level, take the height from the sensor to the bottom and subtract the distance.

## 7. Weight (HX711)

VCC → 3V3, GND → GND, DT → 32, SCK → 33.

```cpp
const int DT = 32, SCK_PIN = 33;
const float ZERO = 0, PER_KG = 1;                    // set by the steps below
// in setup(): pinMode(DT, INPUT); pinMode(SCK_PIN, OUTPUT);
bool readRaw(int32_t &raw) {
  for (uint32_t t = millis(); digitalRead(DT) == HIGH; delay(1)) if (millis() - t > 500) return false;
  uint32_t v = 0;
  noInterrupts();
  for (int i = 0; i < 25; i++) {                     // 24 bits, and one more pulse that sets the next measurement
    digitalWrite(SCK_PIN, HIGH); delayMicroseconds(1);
    if (i < 24) v = v << 1 | digitalRead(DT);
    digitalWrite(SCK_PIN, LOW); delayMicroseconds(1);
  }
  interrupts();
  raw = (int32_t)(v << 8) >> 8;                      // right for negative numbers, too
  return true;
}
bool readWeight(float &kg) { int32_t raw; if (!readRaw(raw)) return false; kg = (raw - ZERO) / PER_KG; return true; }
```

1. With nothing on it, look at `raw` and make that `ZERO`.
2. Put something of known weight on it and look at `raw`. `(raw − ZERO) ÷ that weight` is `PER_KG`.

Until you have set `ZERO` and `PER_KG`, the numbers mean nothing.

## 8. People moving, leaks, doors (yes or no)

A part with only two signals is sent as **reported state**, not as a value. Send it at once, and only when it changes. To remove the bouncing, use `Switch` from chapter 4 of [A button and a door](make-button.md).

| Part | Wiring | What to send |
|---|---|---|
| Magnetic switch | A pin and GND. `INPUT_PULLUP` | `state("door", "open")` |
| Motion sensor (such as HC-SR501) | 5V, GND, signal → 27. The signal is 3.3 V | `state("motion", "yes")`. Unreliable for about a minute after power-on |
| Leak (a plate that conducts when wet) | A pin and GND. `INPUT_PULLUP` | `state("leak", "wet")` |

A motion sensor notices **movement.** Someone who sits still counts as not there.

## 9. Rain, turns (counting)

In a tipping-bucket rain gauge, a switch closes once for each fixed amount. Keep counting while you wait for your turn to report.

```cpp
const int RAIN_PIN = 27;
const float MM_EACH = 0.2794;                        // mm per tip, from the description of the gauge
volatile uint32_t tips = 0;
void IRAM_ATTR onTip() { static uint32_t last = 0; uint32_t t = millis(); if (t - last > 100) { tips = tips + 1; last = t; } }
// in setup(): pinMode(RAIN_PIN, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(RAIN_PIN), onTip, FALLING);
float rainSinceLast() { noInterrupts(); uint32_t n = tips; tips = 0; interrupts(); return n * MM_EACH; }
```

Send it with `measured("rain", rainSinceLast())`. It is the amount since you last reported, so **"Sum"** on the Dashboard gives the rain of a day. A wind gauge or a water meter is counted the same way.

On a device that sleeps on a battery, this code misses what happens while it is asleep.

## 10. Moving things: switching, servos

**Do not drive anything straight from a pin.** A pin of the ESP32 gives enough for about one LED. For a fan or a pump, put a MOSFET or relay in between and take the power from another supply.

```cpp
const int OUT_PIN = 25, SERVO_PIN = 26;
// in setup(): pinMode(OUT_PIN, OUTPUT); ledcAttach(SERVO_PIN, 50, 14);
uint32_t offAt = 0;
void pump(uint32_t seconds) {                        // always give it an end
  digitalWrite(OUT_PIN, HIGH);
  offAt = millis() + min<uint32_t>(seconds, 300) * 1000;
}
void watchPump() {                                   // call it every time in loop()
  if (offAt && (int32_t)(millis() - offAt) >= 0) { digitalWrite(OUT_PIN, LOW); offAt = 0; }
}
void servo(int degrees) {                            // 0 to 180 degrees, told by a pulse of 0.5 to 2.4 ms
  ledcWrite(SERVO_PIN, (500 + 1900 * constrain(degrees, 0, 180) / 180) * 16384 / 20000);
}
```

- **For water, heat and locks, keep what stops them inside the device.** They should stop after a time even if "stop" never arrives.
- The infrared signal for an air conditioner or a television differs with each model. Use an Arduino library such as IRremoteESP8266 to learn the signal of the remote and send the same.
- "Run the pump for 30 seconds" suits a one-time Command. "The fan is running" suits the desired state. See [Four ways to move things](control.md).

## 11. Do not trust every value you read

| What happens | How to tell, how to prevent it |
|---|---|
| A wire is off, yet 0 or −127 keeps coming | If you cannot read it, do not send it. Say so in the reported state |
| One impossible value | Read several times and take the middle one. In the Automation, use **"For how many minutes"** |
| The value never changes | The sensor is stuck. An Automation can notice it: [Automation recipes](recipes.md), chapter 10 |
| Always a little high or low | Put another thermometer next to it for a day and compare. Add the difference in the program |

Next: to let it sleep on a battery, see [Running on a battery](battery.md)
