# Test a device automatically

Every time you change the sketch: upload, change a setting on the screen, look at the board. From the third time on, you begin to skip it. Leave it to a program.

## 1. The shape: ask, wait, compare

![The test sets the setting to on, the board lights up and reports its state. The test waits until the state is on, and fails when that does not come in time](img/fig-test.svg)

The board needs no special wire. The test uses the same road as in everyday use. So it checks the Wi-Fi, the connection and your sketch all together.

## 2. Where to check what

| Where | What to check | Speed |
|---|---|---|
| Only on the computer | Calculations: converting units, comparing with a limit | Under a second |
| A pretend device and HubShip | Automations, your own screens, the test itself | A few seconds |
| The real board and HubShip | Wiring, Wi-Fi, memory, restarts | From tens of seconds |

The lower, the slower, so check as much as you can further up. Put calculations into functions of their own, and you can try them without a board.

## 3. Prepare

**Keep the HubShip for tests apart from the one you use.** Deploy under another name and you have a second one. Test values then do not get into your real records.

Make an API key, and install the tools on your computer.

```sh
pip install pytest hubship
export HUBSHIP_URL='https://<address>/<API key>'
export HUBSHIP_CONNECT='https://<address>/<connection>'
```

Both URLs are secrets. Do not write them in files; hand them over as environment variables.

## 4. First write it with a pretend device

If you start with the board and it fails, you do not know whether the test, the sketch or the wiring is at fault. Finish the test first, against something you know works.

```python
# test_light.py
import os
import pytest
from hubship import App, Device

app = App(os.environ["HUBSHIP_URL"])

@pytest.fixture
def device():
    d = Device(os.environ["HUBSHIP_CONNECT"], id="test-light")
    d.on_settings(lambda s: d.report({"light": s.get("light", "off")}))
    d.start()
    assert d.sync()                                      # wait until it is connected
    yield "test-light"
    d.stop()

def test_light_turns_on(device):
    app.set(device, {"light": "off"})                    # always begin from the same state
    app.wait_state(device, {"light": "off"}, timeout=30)
    app.set(device, {"light": "on"})                     # ask
    app.wait_state(device, {"light": "on"}, timeout=30)  # wait until it is so
```

Run it with `pytest test_light.py`. When it passes, change `device` to the identifier of the real board, and the same test runs on the board.

## 5. A sketch that is easy to test

**Report what you checked, not what you were asked.**

```cpp
// Not good: it just returns what it was told
state["fan"] = on;

// Good: it reads the pin and reports how it really is
digitalWrite(2, on);
delay(2);
state["fan"] = digitalRead(2) == HIGH;
```

Written the first way, the test passes even with a broken pin.

Even so, you only know the voltage of the pin. Whether the fan really turned, you would have to measure by current or by wind. Know **how far your check reaches**.

## 6. How to wait

Many tests that "fail now and then" do so because of how they wait.

| How it is written | What happens |
|---|---|
| Compare after `sleep(5)` | It fails on the day it takes 6 seconds. On the days it takes 1, you still wait 5 |
| Wait until it is so, and fail at a limit | It goes on the moment it arrives. If it fails, it really did not come |

- **Do not let it pass on the old value.** If it was `on` from the start, it passes without doing anything. Set it to `off` first.
- **Do not let it pass on yesterday's record.** The channel still has older values. Look only at those newer than the start of the test.

## 7. Make sure it can fail

Once it passes, break something on purpose. Remove the line with `report` and watch the test fail. A test that cannot fail checks nothing.

## 8. Tests to add next

| What to check | How |
|---|---|
| The sensor value is in a possible range | Wait for a new record and look at `0 < temp < 45` |
| After a restart it comes back as the same device | Make a Command `restart` and wait for the connection after it |
| Memory does not keep shrinking | Repeat the same thing 100 times and compare the free memory before and after |
| It goes on after its own URL runs out | Revoke that device's URL on the screen. Does the next value arrive without a gap? |
| No value is lost when the signal drops | Make a Command that stops the Wi-Fi for 30 seconds. Look at the times for holes |

For every bug you fixed, make one test.

## 9. Checklist

- [ ] It passed with the pretend device first
- [ ] Every test begins from the same state
- [ ] Waiting has a limit
- [ ] You broke it on purpose and saw it fail
- [ ] The URL and the API key are not in the repository
- [ ] If the test stops halfway, whatever is running stops by itself

---

See also: [The library](library.md) / [The protocol](protocol.md)
