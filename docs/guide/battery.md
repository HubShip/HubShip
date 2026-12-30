# Running on a battery (draft)

What uses up the battery? This page shows how to estimate how many days it lasts from how often the device wakes, and how to get instructions to a device that sleeps.

- **For people who use it.** Open it when you need it. For those who write the program of a device.
- See also: [How connections work](connection.md), [Making it hard to break](reliable.md)

On this page

- [1. Where the power goes](#1-where-the-power-goes)
- [2. Working out how many days it lasts](#2-working-out-how-many-days-it-lasts)
- [3. Separate measuring from sending](#3-separate-measuring-from-sending)
- [4. The shape of the program](#4-the-shape-of-the-program)
- [5. What to cut first](#5-what-to-cut-first)
- [6. Getting instructions to a sleeping device](#6-getting-instructions-to-a-sleeping-device)
- [7. Telling an empty battery from silence](#7-telling-an-empty-battery-from-silence)
- [8. In the free allowance](#8-in-the-free-allowance)
- [9. When it is empty sooner than you thought](#9-when-it-is-empty-sooner-than-you-thought)

## 1. Where the power goes

Rough numbers for an ESP32 (boards differ greatly. Measure your own).

| What it does | Current | In a word |
|---|---|---|
| Deep sleep | 0.01–0.15 mA | Decided by the other parts on the board (the power chip, the USB chip, the LED) |
| Awake and measuring (no radio) | 30–50 mA | Done in some tens of milliseconds |
| Sending over Wi-Fi | 100–250 mA | **Just connecting takes 2–5 seconds** |

What decides is almost only **how long the Wi-Fi is on in total,** not how much it sends.

- Connecting (finding the access point, getting an address): 1–3 seconds
- Agreeing on encryption (TLS): 1–2 seconds
- Sending and getting the answer: 0.1–0.3 seconds

Sending one value takes almost the same power as sending 100 together.

## 2. Working out how many days it lasts

```text
 Power a day (mAh) = current asleep × 24 hours
                   + times sent × (current while sending × seconds of sending ÷ 3600)
                   + times measured × (current while measuring × seconds of measuring ÷ 3600)

 Days = capacity of the battery (mAh) × 0.7 ÷ power a day
```

The 0.7 is there because you cannot use all of a battery (cold, it stops when the voltage falls, it drains by itself).

For example: a battery of 2,000 mAh. Asleep 0.1 mA. Sending 150 mA for 4 seconds. Measuring 40 mA for 0.05 seconds, every minute.

| How often it sends | Power a day | Days it lasts |
|---|---|---|
| Every minute (1,440 a day) | 2.4 + 240 + 0.8 = about 243 mAh | **About 6** |
| Every 10 minutes (144) | 2.4 + 24 + 0.8 = about 27 mAh | **About 52** |
| Every hour (24) | 2.4 + 4 + 0.8 = about 7 mAh | **About 200** |

Send 10 times less often, and it lasts almost 10 times longer. At once an hour, the current asleep begins to matter.

![Days a 2,000 mAh battery lasts, worked out: about 6 when sending every minute, about 52 every 10 minutes, about 200 every hour](img/fig-battery-days.svg)

## 3. Separate measuring from sending

"It sends only once an hour" does not mean "it measures only once an hour".

```text
 measure  ..............................   every minute (no radio, an instant)
 send     #                            #   every 30 minutes (30 together)
```

- Each value says how many seconds ago it was measured. In the graph, there is one every minute.
- You need not set the clock of the device. The Worker corrects the drift of the clock during sleep (up to about 20%).
- Keep the measured values where sleep does not erase them.

**Send only what is urgent at once.** Normally every 30 minutes; only when the line is crossed, switch on the Wi-Fi and send right away. The device watches the line itself.

> **Values you store up may not start a Workflow**
> Values older than 15 minutes are only kept and start no Workflow. If you store up 30 minutes, the first 15 minutes start nothing. Send what you want to be told about as soon as it crosses the line.

## 4. The shape of the program

A device that sleeps begins from the start each time it wakes. It does not use `loop()`.

```cpp
RTC_DATA_ATTR HubShipKeep<240, 1> kept;   // A store that sleep does not erase. 240 times, one kind of value
RTC_DATA_ATTR uint32_t left = 0;          // How many more times to measure before sending

void setup() {
  device.remember(kept);
  device.measured("temp", readTemperature());
  if (left) { left--; sleepFor(60); }     // Most times it goes back to sleep here, without the radio

  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);   // Only when it sends
  // … wait up to 10 seconds for the connection …
  uint32_t away = 600;
  if (WiFi.status() == WL_CONNECTED) {
    device.begin("https://<address>/<key>");   // https, not wss
    device.visit();                           // Send and get the answer. Instructions arrive here, too
    away = device.wait();                     // The pace the Worker decided
  }
  left = away / 60 - 1;
  sleepFor(60);
}
```

- If it did not connect, give up and sleep. **Do not wait until it connects.** The values are still in the store and go out next time.
- How often it sends follows the pace of the Worker. You can change it on the screen without rewriting the program.
- The whole program is the sample "sleeping device" of the library.

## 5. What to cut first

What helps most comes first.

1. **Send less often.** Send together.
2. **Cut the current asleep.** Choose the board (many development boards draw several mA even asleep). Remove the LED. Power the sensor only while awake.
3. **Shorten connecting.** Give up after 10 seconds. Move it closer to the access point. Use a fixed address.
4. **Shorten measuring.** Look again at how long you wait for the sensor to settle.
5. If that is still not enough, use a larger battery, add a solar cell, or change the radio (put it behind a relay: [Relays](relay.md)).

## 6. Getting instructions to a sleeping device

Nothing outside can wake the device. **Instructions arrive when it next comes to send.**

| What to say | With | For a sleeping device |
|---|---|---|
| A setting (how often to measure, a line) | Desired state | When it next comes, it gets all that holds now. If you changed it three times in between, only the last one arrives |
| Something once (restart, send a log) | Command | **Make the time limit longer than the time between two visits.** With the first 60 seconds, it will hardly ever arrive |
| A new program | Desired state (a file) | It receives it when it comes. That time, it is awake for long |

- The result (State) appears on the screen one visit later. If you are in a hurry, send once more after moving something.
- A device that needs "right now" does not suit a battery. Use mains power, or leave it to a device nearby that has it (a relay).
- With a faster pace, instructions arrive sooner and the battery is empty sooner. Change it on the screen, for example to every minute just while you work on it.

## 7. Telling an empty battery from silence

On the screen, both look "silent".

- **Send the voltage of the battery as a value** (`battery`). If the graph goes down and then breaks off, it was the battery.
- Make a Workflow for "the voltage is below the line". It tells you before the battery is empty.
- **Match the time it may be silent to how often it sends.** Every 30 minutes: 2 hours. Once a day: 2 days.
- Send the signal strength (`rssi`), too. If it breaks off with battery left, it was the signal.

## 8. In the free allowance

A device that sleeps visits. **Each message counts 1 at the entrance and 1 at the place** ([Money and the free allowance](costs.md)).

| How often it sends | One device, a day | 100 devices |
|---|---|---|
| 1 minute | 1,440 | 144,000 (**beyond the allowance**) |
| 10 minutes | 144 | 14,400 |
| 1 hour | 24 | 2,400 |

What is good for the battery is good for the allowance.

## 9. When it is empty sooner than you thought

| What is going on | How to tell | How to put it right |
|---|---|---|
| It keeps waiting without a connection | It drains faster on days with a weak signal | Give up after 10 seconds and sleep |
| The current asleep is large | Sending less often does not help | The board. The LED. The power of the sensor |
| It fetches a program each time | `program-failed` keeps coming among the Events | Are you still handing out a program that does not work? |
| It wakes more often than you thought | The number of `boot` Events | What wakes it (a pin, a timer) |
| It is cold | In winter, the time suddenly gets short | The kind of battery. Allow for more capacity |
| You meant once an hour, and it sends every minute | The devices that use the most, in "Everything" on the screen | The pace. Where the program counts the times to send |
