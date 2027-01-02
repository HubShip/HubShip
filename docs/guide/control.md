# Move it from the screen

So far it only sent. Next, a switch on the screen turns on the light of the board in front of you. Change it with a button on the board, and the switch on the screen changes too.

There are two ways to move something: **settings** and **Commands**.

## 1. Add the part that receives

Add this to [the sketch from before](board.md). The three functions are what changes with the board.

```cpp
bool light = false;
uint32_t interval = 60;   // how often to send (seconds)

// ---- What changes with the board ----
void showLight(bool on) { /* turn a light or the screen on or off */ }
void beep() { /* make a sound. If it cannot, blink a few times */ }
bool buttonPressed() { return false; /* true only at the moment it is pressed */ }
```

With an M5Stack it could look like this.

```cpp
void showLight(bool on) { M5.Display.fillScreen(on ? TFT_YELLOW : TFT_BLACK); }
void beep() { M5.Speaker.tone(2000, 200); }
bool buttonPressed() { M5.update(); return M5.BtnA.wasPressed(); }
```

From here on it is the same for every board.

```cpp
void setup() {
  startBoard();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);

  hub.onSettings([](JsonObjectConst s) {             // the settings always arrive as a whole
    light = s["light"] == "on";
    interval = s["interval"] | 60;                   // 60 if it is not there
    showLight(light);
  });
  hub.onCommand("beep", [](JsonObjectConst args) {   // an instruction for one time only
    beep();
    return true;                                     // it worked
  });
  hub.begin(CONNECT_URL);                            // first write what receives, then begin
}

void loop() {
  hub.loop();

  if (buttonPressed()) {
    light = !light;
    showLight(light);
    hub.change("light", light ? "on" : "off");       // it was changed on the board
  }

  static uint32_t last = 0;
  if (last == 0 || millis() - last >= interval * 1000) {
    last = millis();
    const float temp = readTemp();
    if (!isnan(temp)) {
      JsonDocument record;
      record["temp"] = temp;
      hub.send("climate", record);
    }
  }
}
```

Uploading it does not add a device. It comes back as the same "Living room thermometer".

## 2. Change a setting

In "Settings" on the page of the device, make two items.

| Item | Value |
|---|---|
| `light` | `on` |
| `interval` | `10` |

Save, and the light goes on and there is a new point every 10 seconds. Put `interval` back to `60`, and it is every minute again. **You changed it from outside, without rewriting the program.**

Now press the button on the board. The light goes off, and `light` on the screen becomes `off`.

Unplug the board, change `light` to `on`, and plug it in again. When it connects, the light goes on. What you change while it is cut off also arrives, the next time it connects.

## 3. Send a Command

In "Commands", send one named `beep`. It sounds once, and the screen says "Succeeded".

Unplug the board and send it again. This time, after a while, it says "Timed out". Plug it in later, and it stays silent.

## 4. Which one to use

| | Setting | Command |
|---|---|---|
| Meaning | This is how it should be | Do this, once |
| For example | The light is on, the interval is 60 seconds | Make a sound, restart |
| While it was cut off | **The latest state** arrives the next time it connects | It does not arrive after the **timeout** |
| If it arrives twice | The same state again | That could be a problem, so the library makes it once |

![A setting is like a note on the door, which a sleeping device reads when it wakes. A Command is like a doorbell, which does not reach a device that does not wake in time](img/fig-note-bell.svg)

If unsure, ask: "Would I still be glad if it arrived an hour later?" If yes, a setting. If that would be trouble, a Command. Make "unlock the front door" a Command, and it will not unlock in the middle of the night when the signal comes back.

## 5. Rules for the receiving side

Three things cannot be left to the library.

- **Replace everything with the settings that arrived.** Even if you change only `light`, all of them arrive. You never have to think about what is different from before. An item that is not there is "not set", so write the value for that case, like `| 60`.
- **When you change it on the board, say so with `hub.change`.** Otherwise it goes back the next time settings arrive. If both the screen and the button changed it, the one that reached HubShip later counts.
- **Do not stop `loop()` for long.** During a `delay(60000)` nothing can be received. That is why the interval is measured with `millis()`.

## 6. When something is wrong

| What you see | Where to look |
|---|---|
| The setting changed, but nothing happens | The name of the item. `light` and `Light` are different |
| Only the settings right after starting do not arrive | Is `onSettings` written before `begin`? |
| It reacts slowly | Is there a long `delay()` in `loop()`? |
| It keeps connecting and dropping | Do two boards carry the same identifier? |

---

Previous: [Look at what you collected](look.md) / Next: [Let it run by itself](automation.md)
