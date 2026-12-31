# Testing devices automatically (draft)

Checking by hand in the Console each time you change the program of a device does not last. Make **ask, wait, compare** into one command line. This page shows how to build tests that notice when something is broken.

- **For people who use it.** Open it when you need it. For those who write the program of a device.
- See also: [From your own programs](app.md), [Making it hard to break](reliable.md)
- The examples are in Python. Any language that can call HTTPS works the same way.

On this page

- [1. The shape: ask, wait, compare](#1-the-shape-ask-wait-compare)
- [2. Keep a separate Workspace for trials](#2-keep-a-separate-workspace-for-trials)
- [3. First, write it without hardware](#3-first-write-it-without-hardware)
- [4. How to wait](#4-how-to-wait)
- [5. Run it on the real device](#5-run-it-on-the-real-device)
- [6. Make the program easy to test](#6-make-the-program-easy-to-test)
- [7. Check that it fails](#7-check-that-it-fails)
- [8. Tests to add next](#8-tests-to-add-next)
- [9. When it does not work](#9-when-it-does-not-work)
- [10. Checklist](#10-checklist)

## 1. The shape: ask, wait, compare

Testing a device is not like testing an ordinary program: **the other side is slow, and sometimes not there.**

```text
 test (computer)             HubShip Worker                 device
  │ ask: led to on ─────────▶│── desired ─────────────────▶│ switches on
  │                          │◀───────── state: led on ────│
  │ wait: in sync? ─────────▶│
  │◀─ not yet ───────────────│
  │ wait: in sync? ─────────▶│
  │◀─ in sync ───────────────│
  │ compare: is it as expected?
```

The test does not communicate with the device directly. With an **API key** it asks HubShip to do something, and asks HubShip how it is. It goes the same way as a person in the Console.

| What to do | With |
|---|---|
| Ask | Desired state, Commands (an API key that can "control") |
| Wait | How many are in sync (`progress`), the result of the Command, the reported state of the device |
| Compare | Reported state, values, the result of the Command |

## 2. Keep a separate Workspace for trials

Tests switch devices on and off many times, and put made-up values in. **Do not do that in the Workspace you normally use.**

- Make a Workspace called "trial" and add the device on your desk there.
- Make the API key in that Workspace, too. An API key belongs to one Workspace, so the test can never move anything in your normal Workspace.
- Raise the limit of requests a day of that API key (the 1,000 at first are soon used up by asking while waiting).
- If you test an installed device, the test cannot move what is marked "Manual only". That is as it should be.

## 3. First, write it without hardware

First see whether the test itself is right. In place of the device, run **a fake one written with the library** (Python or JavaScript. [Libraries](library.md)).

```python
# fake_device.py: a fake device that keeps the same promises as the real one
from hubship import Device

led = "off"
def desired(want):
    global led
    led = want.get("led", "off")
    device.state({"led": led})

device = Device("wss://<Worker hostname>/<Device URL path of the device for trials>")
device.on_desired(desired)
device.on_command("blink", lambda args: "blinked")
device.on_measure(lambda: {"temp": 21.5})
device.state({"led": led, "fw": "fake"})
device.run()
```

```python
# test_device.py
import json, time, urllib.request

A = "https://<Worker hostname>/<API key>"
DEVICE = "d…"

def ask(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    with urllib.request.urlopen(urllib.request.Request(f"{A}/{path}", data=data), timeout=10) as r:
        return json.load(r)

def until(what, seconds=30):
    """Waits until it is so. Fails if it does not become so."""
    end = time.time() + seconds
    while time.time() < end:
        got = what()
        if got: return got
        time.sleep(1)
    raise AssertionError("it did not happen in time")

def state(key):
    return ask(f"devices/{DEVICE}").get("state", {}).get(key)

def test_led_follows():
    ask("desired", {"to": DEVICE, "set": {"led": "on"}})
    until(lambda: state("led") == "on")
    ask("desired", {"to": DEVICE, "set": {"led": "off"}})
    until(lambda: state("led") == "off")

def test_blink_answers():
    c = ask("commands", {"to": DEVICE, "name": "blink", "args": {"times": 2}, "ttl": 30})
    done = until(lambda: [d for d in ask(f"commands/{c['id']}")["devices"] if d["done"]])
    assert done[0]["result"] == "blinked"
```

Let the fake device run, then `pytest test_device.py`. If it passes, the test is written correctly.

(These two were run just as they stand against the present build on a computer, with only the Worker hostname, the Device URL path, the API key and the ID put in: the [test](../../test/guide-samples.test.mjs).)

## 4. How to wait

- **Do not write "wait 2 seconds".** On a fast day it is needlessly slow; on a slow day it fails. **Wait until it is so, and fail beyond an upper limit.**
- The kind of connection decides the limit. With a persistent connection, a few seconds. With periodic reporting, twice the reporting interval.
- **Do not look at what the last test left behind.** Before waiting for "`led` is `on`", set it to `off` once and wait until it is `off`. Otherwise you may take an `on` from before for "it switched on".
- Asking while waiting uses up the requests of the API key. Once a second is enough.

| What you wait for | How to ask |
|---|---|
| Did the desired state arrive? | `same` in `progress?to=…`. Or the reported state of the device |
| Is the Command done? | `done` and `result` for each device in `commands/<number>` |
| Did the value arrive? | Read the Dataset for the time "from now". Wait for something newer than the start of the test |
| Is it connected? | `online` of the device, and when it was last seen |

## 5. Run it on the real device

Stop the fake device, and connect the real one with the same Device URL in it. **Do not change a single line of the test.**

On the real device, writing the program comes before the test.

```sh
arduino-cli compile --fqbn esp32:esp32:esp32 sketch/          # Build
arduino-cli upload  --fqbn esp32:esp32:esp32 -p /dev/ttyUSB0 sketch/   # Write
pytest test_device.py                                        # Test
```

- Let the first test be "is it connected?" (after writing, the device restarts; wait until it has connected).
- **Check that what you wrote is what is running.** Let the device send the version of its program in its reported state (`fw`), and compare it in the test. Otherwise, when writing failed, you test the old program.
- One real device at a time. Do not run two tests on the same device at once.

## 6. Make the program easy to test

| What to put into the program of the device | Why |
|---|---|
| After moving something, send the reported state | The reported state is all the test can compare |
| Send the version in the reported state (`fw`) | You know what you are testing |
| A Command that sets the value of a sensor (`fake` or so. Only in a program for trials) | You can test "above 32°C" without heating the room |
| A Command to restart (`restart`) | You can test how it behaves after a restart |
| The Event `boot` | You can wait for the restart |

If you cannot set the value of the sensor, do from the test what "Simulate the device" does in the Console (let the fake device send that value). Testing an Automation needs no hardware.

## 7. Check that it fails

A test that only ever passes may be checking nothing. **Break something on purpose and see it fail.**

| How to break it | The test that should fail |
|---|---|
| Remove the line that sends the reported state from the program | The `led` test (not in time) |
| Turn round the line that switches the LED | The reported state matches, so… **it does not fail.** The reported state only repeats the desired state. Change the program to read the real output back and report that |
| Change the result of the Command to another text | The `blink` test |
| Unplug the device | All of them (not in time) |

The second is the important one. **What the test looks at is what the device reports.** A device can report "I switched it on" when it is not on. Read the output pin back, measure the current, or watch it with another device (a light sensor), so that it reports what is really so.

## 8. Tests to add next

| Test | What to look at |
|---|---|
| After a restart | Send `restart`. Wait for `boot`. The LED returns to the desired state |
| A desired state set while cut off | Switch off the Wi-Fi of the real device (or stop the fake one). Switch on and off 3 times. Reconnect. The last one holds |
| A Command past its expiry | While it is stopped, send one with an expiry of 5 seconds. Reconnect. It does not become "done" |
| No value is missing | Let it run for 10 minutes. There are as many values as the interval says |
| An Automation | Let the fake device send a value beyond the threshold. Wait until the reported state of the fan changes |
| Replacing the program | Hand out a new version. Wait until `fw` changes. Hand out one that does not work on purpose, and wait until it is rolled back |

Run them all together at night. After each change, the first two (it connects, the LED) are enough.

## 9. When it does not work

| What you see | Common cause |
|---|---|
| It fails now and then | The limit for waiting is too short. It looks at what the last test left behind |
| It always passes, but the real device does nothing | The device only repeats the desired state as its reported state (chapter 7) |
| 429 | The requests a day of the API key. Raise the limit. Ask less often |
| 403 | An API key for "view" only. It is marked "Manual only" |
| The Automation test passes only every 15 minutes | After the test moved something, Automations do not change it for 15 minutes (manual override). Do not move from the test what the Automation moves |
| You wrote the program, but it behaves as before | Writing failed. Compare `fw` |

## 10. Checklist

- [ ] There is a separate Workspace and API key for trials
- [ ] The tests pass with the fake device
- [ ] You wait "until it is so", with an upper limit
- [ ] You undo the state from before once, and then wait
- [ ] You compare the version in the reported state
- [ ] You broke something on purpose and saw it fail
- [ ] The device reports what is really so, not just the desired state it received
