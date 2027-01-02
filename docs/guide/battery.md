# Run on a battery

To run for long on a battery, repeat **measure, send, sleep**. What uses most of the power is Wi-Fi, so you keep the time it is connected short.

## 1. The program

What changes with the board (`startBoard()` and `readTemp()`) is the same as in [Connect a board](board.md).

```cpp
RTC_DATA_ATTR uint32_t interval = 600;         // kept during sleep

void setup() {
  startBoard();
  const float temp = readTemp();               // measure before joining the Wi-Fi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);

  hub.onSettings([](JsonObjectConst s) { interval = s["interval"] | 600; });
  hub.begin(CONNECT_URL);
  if (!isnan(temp)) {
    JsonDocument record;
    record["temp"] = temp;
    hub.send("climate", record);
  }
  hub.sync();                                  // send, and wait until the answer has been taken in
  esp_deep_sleep(interval * 1000000ULL);
}

void loop() {}
```

- After waking, the program starts from the beginning. That is why `loop()` is empty.
- **Instead of `hub.loop()`, call `hub.sync()` once.** It waits until everything is sent and the settings in the answer are received. If it cannot connect, it gives up and returns.
- The library keeps the device's own URL where it survives the sleep. It does not connect anew every time it wakes.

## 2. Instructions arrive at the next waking

While asleep it can receive nothing. A setting changed on the screen arrives in the answer, the next time it wakes and sends.

A Command easily times out during the sleep, so use settings for things on batteries.

## 3. The interval decides

| Interval | Wakes a day |
|---|---|
| 1 minute | 1,440 |
| 10 minutes | 144 |
| 1 hour | 24 |

If each waking is equally long, once in 10 minutes takes a tenth of once a minute. For the temperature of a room, 10 minutes are enough.

How many days it lasts differs a lot between boards, because on some the screen or the power parts use electricity even during sleep. If it is to stay for long, choose a board with **a low current during sleep**, leave it for a week, and see how fast the battery goes down.

If your board can read the voltage of its battery, send something like `{"battery": 85}` to the channel `_device`, and a graph appears on the page of the device. You can also be [told](recipes.md) when it is low.

## 4. Hold out of range, send later

Where there is no signal, keep the values with the time they were measured in a place that survives, and send them together when it is connected. Keeping them through a power cut is not something the library does. The form is in [The protocol](protocol.md#3-add-the-time). With the time attached, sending the same thing twice still makes one record.

---

See also: [The library](library.md) / [The protocol](protocol.md)
