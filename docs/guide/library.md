# The library

The job of the library is that **you only write "send this" and "call me when it arrives"**. Boards and sensors change; this job does not.

## 1. Who does what

| Who | Does | Does not |
|---|---|---|
| **Your program** | Measures, lights, carries out Commands, joins the Wi-Fi | Try again when sending fails |
| **The library** | When to send, when to receive, what to do after a failure | Touch sensors or screens, decide what a value means |
| **HubShip** | Keeps, holds what is to be handed over, automates | Call devices |

The library knows nothing about sensors. So it goes with any part, and does not have to change when the parts do.

## 2. What it takes care of

| What it does | If you write it yourself and forget |
|---|---|
| Connects, receives the device's own URL, and keeps it where it survives | It connects anew at every start, and is slow |
| When refused, connects again and **sends what was refused once more** | It stops after a week. Or one record is missing |
| While it cannot connect, holds values with the time they were measured | There is a hole in the graph. Or they all pile up at the moment it came back |
| Makes the pause between tries longer and longer | The moment the router is back, all devices rush in |
| Always hands over the settings as a whole | While you count differences, they drift apart |
| Carries out a Command once, even if it arrives twice | The buzzer sounds twice |
| Makes sure the other side is the real HubShip | It gives its URL to an impostor |
| Goes back to the old program if the new one cannot connect | You climb up to take the board off the ceiling |

All of these happen only now and then. So it works on your desk, and stops after you have placed it.

## 3. What it does not take care of

- **Joining the Wi-Fi.** How to do that depends on the place and the product.
- **Keeping values through a power cut.** While it cannot connect, values are held in memory. They are lost when the power goes. When the memory is full, it drops the oldest ones and tells you how many.
- **Stopping what is dangerous unless stopped.** Write that in your own program, so that it stops even when the connection is down.

## 4. How to call it

You can do the same things in every language.

| What to do | Arduino | JavaScript | Python |
|---|---|---|---|
| Begin | `begin(url)` | `start()` | `start()` |
| Choose the identifier yourself | `begin(url, id)` | `id:` | `id=` |
| Send | `send(channel, record)` | `send(channel, {…})` | `send(channel, {…})` |
| Receive settings | `onSettings(f)` | `onSettings(f)` | `@on_settings` |
| Receive Commands | `onCommand(name, f)` | `onCommand(name, f)` | `@on_command(name)` |
| Say that it was changed on the device | `change(name, value)` | `change({…})` | `change({…})` |
| Report the present state | `report(state)` | `report({…})` | `report({…})` |
| Say what can be moved | `controls(what)` | `controls({…})` | `controls(settings=…, commands=…)` |
| Keep it going | Call `loop()` again and again | Not needed | Not needed |
| Send, and wait until all is received | `sync()` | `await sync()` | `sync()` |

**Write what receives before you begin.** Settings arrive right after it starts.

`change` and `report` are different things.

| | Meaning | The setting on the screen |
|---|---|---|
| `change` | It was changed with a button on the board | Changes |
| `report` | This is how it is now | Does not change. Shown next to it |

What receives is called one thing after the other. While a Command is being carried out, the next one waits, and so do new settings.

It works without `report`. Use it when you want to see on the screen whether it did what you asked, or for [automatic tests](test.md). With `report`, the screen says "Waiting for the device" until the device says that it is so.

It works without `controls`, too. With it, the screen shows switches and sliders.

```js
device.controls({
  settings: {
    light: { type: 'switch', label: 'Light' },             // "on" or "off"
    level: { min: 0, max: 100, unit: '%' },                // a slider
    mode: { values: ['auto', 'cool', 'heat'] },            // one of these
  },
  commands: { turn: { args: { to: { min: 0, max: 180 } } } }, // a button, with a value to choose first
});
```

- Every Command you receive with `onCommand` is a button without writing it here. Set it to `null` if you do not want it.
- It is sent only when it is different from before.
- `label` is the name on the screen, and `confirm: true` asks before it moves. The whole form is in [the protocol](protocol.md).

## 5. Arduino

For boards with an ESP32. Find `HubShip` in the "Library Manager" and install it.

```cpp
#include <WiFi.h>
#include <HubShip.h>

HubShip hub;

void setup() {
  // … join the Wi-Fi …
  hub.onSettings([](JsonObjectConst s) { /* look at s["light"] and do as it says */ });
  hub.onCommand("beep", [](JsonObjectConst args) { /* do it */ return true; });
  hub.begin("https://<address>/<connection>");
}

void loop() {
  hub.loop();
  // whenever you want to send: hub.send("climate", record);
}
```

If you write nothing, the identifier is the MAC address.

## 6. JavaScript (Node.js, browsers)

```sh
npm install hubship
```

```js
import { Device } from 'hubship';

const device = new Device({
  url: 'https://<address>/<connection>',
  id: 'desk-pc',                                  // the identifier. Keep it the same when you start again
});
device.onSettings((s) => console.log('light', s.light));
device.onCommand('beep', (args) => true);         // true: it worked, false: it failed
device.start();

setInterval(() => device.send('climate', { temp: 20 + Math.random() * 5 }), 60_000);
```

Run it on a computer or a Raspberry Pi, and that is one device. **You can build your screens and Automations before the board arrives.**

## 7. Python

```sh
pip install hubship
```

```python
from hubship import Device

device = Device("https://<address>/<connection>", id="desk-pc")

@device.on_settings
def settings(s):
    print("light", s.get("light"))

@device.on_command("beep")
def beep(args):
    return True

device.start()
device.send("climate", {"temp": 23.5})
```

`start()` works in the background and keeps the program running until `stop()`. A program that is started now and then does not call `start()`: it calls `send()`, then `sync()`, and ends.

### 7-1. Where its own URL is kept

| | Place | To choose yourself |
|---|---|---|
| Arduino | The board's own memory for settings (NVS) | — |
| Node.js, Python | The folder `.hubship` in your home folder, readable by you only | `keep`: the path of a file |
| Browsers | `localStorage` of that page | `keep`: a name |

With `keep: false` (`keep=False` in Python) it is kept nowhere, and it connects anew at every start.

## 8. Writing it so that it lasts

- **Put what changes with the board into functions**, like `readTemp()` and `showLight()`. With another sensor you do not have to touch the connection.
- **Do not name fields after parts.** `temp`, not `sht30`. Change the part, and the graph goes on.
- **Make numbers you may want to change into settings.** How often to send, limits, brightness. You can change them after it is on the ceiling.

## 9. When something is wrong

First, let the library say what it is doing. In Arduino, write `hub.onLog([](const char *words) { Serial.println(words); });`; in JavaScript, add `log: console.log`; in Python, `log=print`. The URLs do not appear in it.

| What you see | Where to look |
|---|---|
| The button reacts slowly, instructions do not arrive | Is there a long `delay()` in `loop()`? |
| Values arrive, but settings do not | Is `onSettings` written before `begin`? |
| There is a new device every time you start it | Does `id` change every time? Do not use a random number or a process number |
| Two of them keep connecting and dropping | Do they have the same `id`? |

---

See also: [The protocol](protocol.md) / [Test a device automatically](test.md)
