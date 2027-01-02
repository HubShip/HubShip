# The protocol

For connecting by yourself, from a language or a chip without a library. Anything that can do an HTTP POST and write JSON can connect.

You can add the steps below in this order. **Step 1 alone is already useful.**

| Step | What you can do | What it takes |
|---|---|---|
| 1. Send | Keep values | One POST |
| 2. Connect | Tell devices apart | A place to remember a URL |
| 3. Add the time | Send later what was measured out of range | A clock, and a place to hold values |
| 4. Receive | Move it from the screen | Reading the JSON of the answer |
| 5. Stay connected | It arrives at once | WebSocket |

## 1. Send

```text
POST https://<address>/<shared sending>/<channel>
Content-Type: application/json
User-Agent: my-device

{"temp": 23.5, "humidity": 41}
```

- Everything in the body is a field. No name has a special meaning.
- If `200` comes back, it is saved.
- Put the name of your program in `User-Agent`. Cloudflare may refuse the default names of programming tools.
- With HTTPS, check the certificate of the other side. If you do not, you may hand your URL to an impostor.

## 2. Connect

```text
POST https://<address>/<connection>

{"id": "a4:cf:12:a3:f2:00", "model": "my-board", "version": "1.0.0"}
```

```json
{
  "url": "https://<address>/<this device>",
  "expires": "2027-01-08T09:00:00+09:00",
  "time": "2027-01-01T09:00:00+09:00",
  "settings": {"interval": 60},
  "commands": []
}
```

From then on, send to `url` with the channel after it.

- `id` is the identifier. Use **something that does not change when you start again**.
- Without `id`, it is a device for the moment only. It does not stay in the list.
- Keep `url` where it survives, and use it again and again. It runs out after a week.
- **When 404 or 405 comes back, connect again and send what was refused once more.** If the new URL is refused too, wait 1, 2, 4 minutes between tries. 405 comes back when the beginning of the URL is wrong.

```text
send ──200──▶ done
  └──404, 405──▶ connect ──▶ send again ──404, 405──▶ wait
```

- Each time you connect, the `url` from before stops working. Run two with the same `id`, and they keep cutting each other off.

## 3. Add the time

Usually you do not add a time. It becomes the moment it arrived. Add it in these cases.

- You send later what was held out of range
- It would be a problem if sending again made two of the same

With a time, send a list. Even one record has the same form.

```json
[
  {"time": "2027-01-01T09:00:00.000+09:00", "data": {"temp": 23.5}},
  {"time": "2027-01-01T09:01:00.000+09:00", "data": {"temp": 23.6}}
]
```

- **Add the offset** (`+09:00`, `+0900`, `Z`). If your clock is set to universal time, send with `Z`. Without an offset, it is read as the time zone of HubShip.
- If the same device sends the same time to the same channel again, **it replaces the one before.** So when you do not know whether it arrived, simply send it again.
- If you measure several times a second, write the milliseconds too. With seconds only, they would have the same time and replace each other.
- You can set your clock by the `time` in the answer to connecting.

## 4. Receive

When you send to the device's own URL, the answer contains what is to be handed over.

```json
{
  "settings": {"light": "on", "interval": 60},
  "commands": [{"id": 3, "name": "beep", "args": {}, "expires": "2027-01-01T09:01:00+09:00"}]
}
```

If you have nothing to send, a GET on the device's own URL returns the same.

**Settings** always come as a whole. Throw away the old ones and replace them. For an item that is not there, use the value you chose for that case.

**Commands** come oldest first. When one is done, send the result. If the same `id` comes again, do not carry it out; only send the earlier result. It comes again when the result did not arrive.

```text
POST https://<address>/<this device>

{"done": [{"id": 3, "ok": true}]}
```

What was changed on the device goes here too.

| What to send | Meaning |
|---|---|
| `{"change": {"light": "off"}}` | Changed with a button. **Only the items that changed.** The setting on the screen changes too |
| `{"state": {"light": "on", "interval": 60}}` | This is how it is now. All of it. The setting on the screen does not change |
| `{"controls": {"settings": {…}, "commands": {…}}}` | What can be moved. All of it. The screen shows switches and buttons |

You do not have to send `controls`. Once is enough: when you have connected anew, and when it is different from before.

```json
{"controls": {
  "settings": {
    "light": {"type": "switch"},
    "level": {"type": "number", "min": 0, "max": 100, "step": 5, "unit": "%"},
    "mode": {"type": "choice", "values": ["auto", "cool"]},
    "message": {"type": "text"}
  },
  "commands": {
    "beep": {},
    "turn": {"args": {"to": {"type": "number", "min": 0, "max": 180}}}
  }
}}
```

- A `switch` sends `"on"` and `"off"`. For other values, write them: `"on": 1, "off": 0`.
- `type` can be left out. With `values` it is a choice, with `min` or `max` a number, and with neither a text.
- Each of them can have a name for the screen (`label`) and a mark to ask before it moves (`"confirm": true`).
- What cannot be read is passed over. If a person wrote the same name in the console, theirs is shown.

## 5. Stay connected

Connect to the device's own URL with a WebSocket (`wss://…`). Settings and Commands arrive at once when they change. The form is the same as in chapter 4.

The first thing that arrives after connecting is everything there is for the device, together with the time.

```json
{"time": "2027-01-01T09:00:00.000+09:00", "settings": {"light": "on"}, "commands": []}
```

You can send on this line too. Write the channel next to the records; they have the same form as in chapter 3.

```json
{"n": 1, "channel": "climate", "records": [{"time": "2027-01-01T09:00:00.000+09:00", "data": {"temp": 23.5}}]}
```

What goes out without a channel (`done`, `change`, `state`, `controls`) is written as in chapter 4, with `n` added. `n` is a number of your choice. **When the same `n` comes back with `"status": 200`, it is saved.** Until then, do not throw it away.

```json
{"n": 1, "status": 200}
```

If connecting fails, a WebSocket often does not say why. Ask with a GET on the device's own URL: if it answers 404, connect again as in chapter 2.

A line can be dead without your noticing. If nothing arrived for a while, send the text `ping`. If `pong` does not come back, connect again. When you do, all settings arrive once more, so you miss no change made while it was cut off.

## 6. Put one in between to relay

Small sensors without Wi-Fi (BLE, LoRa, wired) cannot send to HubShip themselves. Place one device where there is power and Wi-Fi, and let it send for them.

- The one in between **connects with the identifier of each child**, and sends to each child's own URL. To HubShip, the children look like ordinary devices.
- Settings and Commands for a child arrive in those answers too. If the child is asleep, the one in between holds them and hands them over when the child comes.
- HubShip cannot see what happens between the child and the one in between. **Checking who it is talking to is the job of the one in between.**

Devices that only speak MQTT can be connected in the same way.

## 7. Checklist

- [ ] It does not throw a value away before the answer came
- [ ] After a 404 or 405 it connects again and sends the same thing again
- [ ] The pause between tries gets longer
- [ ] It does not stop at an item it does not know
- [ ] There is a value for each setting that is not there
- [ ] The same Command arriving twice is carried out once
- [ ] The connection URL and the device's own URL do not appear in logs

How to check these is in [Test a device automatically](test.md).

---

See also: [The library](library.md) / [Test a device automatically](test.md)
