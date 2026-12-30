# Libraries: Arduino, JavaScript, Python (draft)

These libraries connect, store and try again for you. This page explains what they take care of, and why. What is left to your own program is only **measuring and moving.**

- **For people who use it.** Open it when you need it.
- See also: [Connecting a board](board.md), [How connections work](connection.md), [Making it hard to break](reliable.md)
- 【Undecided: how they are handed out (the Arduino library list, npm, PyPI)】

On this page

- [1. It connects without one. Why use one, then?](#1-it-connects-without-one-why-use-one-then)
- [2. Who takes care of what](#2-who-takes-care-of-what)
- [3. The calls side by side](#3-the-calls-side-by-side)
- [4. Arduino (ESP32)](#4-arduino-esp32)
- [5. JavaScript (Node.js, browsers, small computers)](#5-javascript-nodejs-browsers-small-computers)
- [6. Python](#6-python)
- [7. What happens when you call `measured()`](#7-what-happens-when-you-call-measured)
- [8. Losing nothing in a restart](#8-losing-nothing-in-a-restart)
- [9. When it does not work](#9-when-it-does-not-work)

## 1. It connects without one. Why use one, then?

A device that can send a POST over HTTPS can connect (chapter 4 of [Your first HubShip](start.md)). To try it out, that is enough.

To install it and keep it running, you need the following. Each takes many lines, and each is easy to get wrong.

| What you need | Without it |
|---|---|
| Holding on to values, and letting go when told "written" | The values of the time without a connection are lost |
| Running numbers, and a mark of the start | The same value goes in twice |
| Counting "how many seconds ago" | Values go to the wrong time |
| Waiting longer each time before trying again | It uses up the allowance while it is being refused |
| Doing a Command only once | The valve opens twice |
| Connecting again when the line breaks | Once broken, it stays so |
| Receiving a file from where it stopped | A large file never arrives |

The libraries take care of all this. Each is **one file that uses no other library** (two files for Arduino), small enough to read.

## 2. Who takes care of what

![Your program measures, moves, says its state and does Commands. The library stores, numbers, connects, sends, connects again, sends only what changed, and calls you only once](img/fig-library.svg)

**Do not write "when to send" into your own program.** The Worker decides the pace, and the library follows it. You write only what to measure when it is time (`onMeasure`). Call `flush()` only when you want to send at once.

The library sends three things without waiting for its turn.

| What it sends at once | Reason |
|---|---|
| The result of a Command | Whoever gave it is waiting to see whether it is done |
| **The State you corrected after receiving a desired state** | Whoever said it is waiting to see whether it is so. "As they should be" on the screen changes at once |
| Values it can no longer hold | So that they are not lost |

- Only when the content of the desired state **differs from before.** A device that visits receives the same content each time it sends. That is no reason to hurry.
- Only when you **changed** the State while receiving it. Saying the same value again is no reason to hurry.
- For what happens by itself, such as a button, call `flush()` as before.

The library does two more things in place of your program.

| What it does | Reason |
|---|---|
| **It says its name** (`User-Agent: HubShip-arduino/<version>` and so on) | At the free address, Cloudflare may refuse, before HubShip runs, whoever does not say a name or uses the bare name of a network tool |
| **When Cloudflare refuses it early, it waits an hour** (429 without a number of seconds, or 403) | When the day's free allowance is used up, trying every minute does not bring it back. `problem()` says why |

- On an open line, the JavaScript library cannot see the status with which it was refused. If the line does not open three times in a row, it sends one ordinary request to see it.
- In a browser it cannot change the name (the browser sends its own).

## 3. The calls side by side

The three libraries use the same calls.

| What to do | Arduino | JavaScript | Python |
|---|---|---|---|
| Make one | `HubShipDevice device(net);` `device.begin(ADDRESS);` | `new Device(ADDRESS)` | `Device(ADDRESS)` |
| Measure when it is time | `device.onMeasure(fn)` | `device.onMeasure(fn)` | `device.on_measure(fn)` |
| Say a value | `device.measured("temp", 21.5)` | `device.measured({temp: 21.5})` | `device.measured({"temp": 21.5})` |
| Say the State | `device.state("led", "on")` | `device.state({led: "on"})` | `device.state({"led": "on"})` |
| Say an Event | `device.event("press")` | `device.event("press", {long: true})` | `device.event("press", {"long": True})` |
| Receive desired state | `device.onDesired(fn)` | `device.onDesired(fn)` | `device.on_desired(fn)` |
| Receive a Command | `device.onCommand("open", fn)` | `device.onCommand("open", fn)` | `device.on_command("open", fn)` |
| Receive what to show on a screen | `device.onShow(fn)` | `device.onShow(fn)` | `device.on_show(fn)` |
| Receive a file | `device.onFile("image", fn)` | `device.onFile("image", fn)` | `device.on_file("image", fn)` |
| Keep going (staying connected) | `device.loop()` inside `loop()` | `device.start()` | `device.run()` |
| Send once (visiting) | `device.visit()` | `start()` with an address that begins with `https://` | `device.visit()` |
| Send at once | `device.flush()` | `device.flush()` | `device.flush()` |
| Join by itself | `device.join(…)` | `join(address, {chip})` | `join(address, chip)` |
| Be a relay | `device.behind("c1", side)` | `device.behind("c1")` | `device.behind("c1")` |

**The address decides the road.** With `wss://…` it stays connected; with `https://…` it visits.

## 4. Arduino (ESP32)

- All it needs is a `Client` that can talk TLS (`NetworkClientSecure` on an ESP32).
- **Once it runs, it takes no more memory** (it does not use `String`). After months, memory would otherwise break into small pieces, and the device would stop.
- You decide the size of the store: `HubShipKeep<240, 1> kept;` (240 times, one kind of value). A device that sleeps puts it where sleep does not erase it (`RTC_DATA_ATTR`).
- One message is at first up to 2,048 bytes (`HUBSHIP_BUFFER`). A longer one is dropped.
- Samples: staying connected, a sleeping device, many that join by themselves, receiving a program, a relay.
- Replacing the program (`HubShipUpdate.h`) is in [Updating the programs of devices](updating-devices.md).

Only the ESP32 was checked on real hardware.

## 5. JavaScript (Node.js, browsers, small computers)

```js
import { Device } from './device.js';

const device = new Device('wss://<address>/<key>');
device.onMeasure(() => ({ temp: readTemperature() }));
device.onDesired((want) => { setFan(want.fan === 'on'); device.state({ fan: want.fan }); });
device.onCommand('open', async (args) => { await openValve(args.sec); return 'opened'; });
device.start();
```

- All it needs is WebSocket and `fetch`. The same file runs in Node.js and in a browser.
- It holds up to 1,000 values.
- To show only a list of numbers, you need not write a page (chapter 5 of [Showing numbers side by side on a shop screen](make-screen.md). On trial).
- A page in a browser can be a device (the tablet at the reception becomes the screen at the entrance). Mind that **whoever opens the page can see the key.**

## 6. Python

```python
from hubship import Device

device = Device("wss://<address>/<key>")
device.on_measure(lambda: {"temp": read_temperature()})
device.on_command("open", lambda args: "opened")
device.run()
```

- It runs with the standard library alone. There is nothing to install.
- A script that runs now and then (every 10 minutes, with cron) uses an `https://` address and calls `device.visit()` once. What must last until the next time (values not yet "written", Commands already done) you take out with `device.saved()`, put into a file, and give back next time with `device.restore(…)`.

## 7. What happens when you call `measured()`

```text
 measured("temp", 21.5)
   │
   ▼ puts it into the store, with a running number and the time (seconds inside the device)
   │
   │  … waits until it is time by the pace, or until flush() is called …
   ▼
 turns what was not yet "heard" into "how many seconds ago" and sends it as one message
   │
   ├─ an answer came ─▶ removes everything up to "written" from the store,
   │                    and hands desired state and Commands to your program
   │
   └─ no answer ─▶ the store stays as it is. It waits longer, connects again
                   and sends them again with the next message
```

`measured()` returns at once. It does not wait for the sending, so that a slow connection does not hold up your measuring.

## 8. Losing nothing in a restart

| Device | Where the store is | What stays |
|---|---|---|
| Stays connected, mains power | Memory (as it is at first) | A restart loses what was not yet sent. Without a restart, nothing is lost even when it is cut off |
| Sleeps | Memory that sleep does not erase | It lasts through sleep. It is lost when the power goes |
| A script that runs now and then | A file (`saved()` and `restore()`) | It stays |

**The key of the device itself** (the one it received with a joining key) must always be put where it does not vanish. If the device loses it, it cannot get in any more (under the same name it gets no new key). A person has to give it a new one.

## 9. When it does not work

| What you see | Common cause |
|---|---|
| `onMeasure` is not called | You do not keep calling `device.loop()`. There is a long `delay()` in `loop()` |
| It should stay connected, but instructions are slow | The address begins with `https://` |
| There are gaps in the values | The store is smaller than the time without a connection |
| A Command ran twice | A script that runs now and then does not use `saved()` and `restore()` (it forgets which it has done) |
| On Arduino, large messages do not arrive | They are over 2,048 bytes. Make the desired state smaller, or `HUBSHIP_BUFFER` larger |
| A device in a browser stops when you close the tab | Browsers stop pages that are not visible. Keep a screen that must stay on visible |
