# Automation recipes (draft)

Automations for common situations, in a form you can copy and change. Each one says **why it has this form,** what to change, and where people trip up.

- **For people who use it.** The ideas behind Automations come first, in [Building Automations](workflow.md). This page shows forms.
- Paste them into the field for writing the settings, under "Automations" in the Console. Before that, change the names (tags, field names, the ID of a device) to your own.
- Every recipe was read from this page and, against the present provisional build on a computer, **triggered and run to the end** (2027-01-01, all 28 of them: the [test](../../test/recipes.test.mjs). The clock was moved on instead of waiting. Outside services were replaced by something that gives stand-in answers). Running them found one mistake on this page, which was corrected (`back` in 1 and 3). **They were not checked with real devices or real outside services.** Before you save your own settings, use "Backtest" (those started by hand or from outside cannot be backtested).
- Where it says `"<ID of the device>"`, put the ID shown on the page of the device in the Console (it begins with `d`).

On this page

- [Choosing a recipe](#choosing-a-recipe)
- [1. Notify me when it stays hot](#1-notify-me-when-it-stays-hot)
- [2. Notify me when a device goes offline](#2-notify-me-when-a-device-goes-offline)
- [3. Run the fan when it is hot, stop it when it is over](#3-run-the-fan-when-it-is-hot-stop-it-when-it-is-over)
- [4. Notify me when a window stays open](#4-notify-me-when-a-window-stays-open)
- [5. Switch a light with a button](#5-switch-a-light-with-a-button)
- [6. Water in the morning, but not after rain](#6-water-in-the-morning-but-not-after-rain)
- [7. Switch the lights on before sunset](#7-switch-the-lights-on-before-sunset)
- [8. Lock the door, and check that it is locked](#8-lock-the-door-and-check-that-it-is-locked)
- [9. When today's electricity goes beyond an amount](#9-when-todays-electricity-goes-beyond-an-amount)
- [10. When a value stops moving (a stuck sensor)](#10-when-a-value-stops-moving-a-stuck-sensor)
- [11. Close the window in heavy rain](#11-close-the-window-in-heavy-rain)
- [12. Notify me when a door opens, only at night](#12-notify-me-when-a-door-opens-only-at-night)
- [13. Notify me when a battery is low](#13-notify-me-when-a-battery-is-low)
- [14. Start "going out" by hand](#14-start-going-out-by-hand)
- [15. Start with what happens in another service](#15-start-with-what-happens-in-another-service)
- [16. Keep the weather outside as values](#16-keep-the-weather-outside-as-values)
- [17. Leave the judgement to your own program](#17-leave-the-judgement-to-your-own-program)
- [18. Send notifications to Slack](#18-send-notifications-to-slack)
- [19. Send notifications to Discord](#19-send-notifications-to-discord)
- [20. Send notifications to ntfy](#20-send-notifications-to-ntfy)
- [21. Send notifications to LINE](#21-send-notifications-to-line)
- [22. Work out how dry the air is from temperature and humidity](#22-work-out-how-dry-the-air-is-from-temperature-and-humidity)
- [23. Ask before moving something](#23-ask-before-moving-something)
- [24. At night, notify only some people](#24-at-night-notify-only-some-people)
- [25. If nobody answers, notify everyone](#25-if-nobody-answers-notify-everyone)
- [26. Add up a part for each day (accumulated warmth)](#26-add-up-a-part-for-each-day-accumulated-warmth)
- [27. Small notifications, together in the morning](#27-small-notifications-together-in-the-morning)
- [28. Remind me to read the meters at the end of the month](#28-remind-me-to-read-the-meters-at-the-end-of-the-month)
- [What to mind when combining them](#what-to-mind-when-combining-them)

---

## Choosing a recipe

| What you want | Recipe | Does it work with the standard? |
|---|---|---|
| When a value crosses a threshold | 1, 3, 13 | Yes |
| When a device goes offline | 2 | Yes |
| When a reported state lasts | 4, 12 | Yes |
| When a device reports "it happened" | 5 | Yes |
| At a set time | 6, 7, 8 | Yes (for 7, enter where the Workspace lies) |
| The sum of a time span, how much it rose, how far it moved | 9, 10, 11 | Yes |
| A person starts it | 14 | Yes |
| Started from outside | 15 | Yes (the sending side has to be set up) |
| Calling something outside | 16, 17 | An admin allows the host. You need the other service |
| Notifying people other than through the browser | 18, 19, 20, 21 | An admin allows the host. You have to register with the other service (**on trial:** 18 to 20 put a Secret into the URL, and whether that goes in is not decided) |

## 1. Notify me when it stays hot

```json
{ "name": "Greenhouse is hot",
  "when": { "of": ["greenhouse"], "point": "temp", "above": 32, "back": 2, "for": "15m" },
  "steps": [ { "notify": { "text": "{{device}} is at {{value}}°C, for 15 minutes now" } } ],
  "after": [ { "notify": { "text": "The temperature of {{device}} is fine again" } } ] }
```

- With **`for`** (duration), it starts only when it has lasted 15 minutes. The value of the moment you open the door does not ring.
- **`back`** (hysteresis) is **how far it must return from the threshold** to count as over (a distance, not a threshold of its own). It starts at 32 and is still on until it has returned by 2, to 30 or below. If it goes back and forth between 31.9 and 32.1, it rings only once.
- People trip up here: if you write the temperature you want it to return to (30) into `back`, it means "return by 30", and it is not over until it is 2°C or below. It is not refused, so you hardly notice.
- `after` (on clear) runs once when it is over. You need not go and look whether it is still hot.
- Change: the tag, the field name, the threshold, the time.
- People trip up here: if the reporting interval of the device is longer than 15 minutes, it takes two messages until `for` is met. A `for` shorter than the reporting interval has no meaning.

## 2. Notify me when a device goes offline

```json
{ "name": "Silent",
  "when": { "of": "all", "silent": true },
  "steps": [ { "notify": { "text": "{{device}} does not come any more" } } ],
  "after": [ { "notify": { "text": "{{device}} is back" } } ] }
```

- The one to make first. Without it, nobody notices that no values come.
- The offline timeout is set for each device. If you set nothing, it is 5 times its reporting interval (at least 10 minutes). It does not call a device offline after 10 minutes when it reports once an hour.
- When all go offline at once, in a power cut or without a line, it rings once for each device. In a Workspace with many devices, use only the tag of the important ones (`"of": ["important"]`).

## 3. Run the fan when it is hot, stop it when it is over

```json
{ "name": "Air",
  "when": { "of": ["greenhouse", "temperature"], "point": "temp", "above": 30, "back": 3, "for": "5m" },
  "steps": [ { "desired": { "to": ["greenhouse", "fan"], "set": { "fan": "on" } } } ],
  "after": [ { "desired": { "to": ["greenhouse", "fan"], "set": { "fan": "off" } } } ] }
```

- To move it, use a **desired state, not a Command.** Even if the fan is not connected at that moment, it gets it when it next connects.
- Make `back` (the hysteresis) large (it runs at 30 and stops after returning by 3, at 27 or below). If it is small, the fan starts and stops again and again.
- After a person moved the fan in the Console, the Automation leaves that device alone for 15 minutes (manual override). It does not start again right after you stopped it.
- People trip up here: the device that measures and the device that moves are two. `of` is the measuring one; `to` is the moving one.

## 4. Notify me when a window stays open

```json
{ "name": "Window left open",
  "when": { "of": ["window"], "state": "window", "is": "open", "for": "10m" },
  "steps": [ { "notify": { "text": "{{device}} has been open for 10 minutes" } } ] }
```

- It looks not at a value but at the **reported state.** It lasts as long as the device reports `{"window": "open"}`.
- The text in `is` must be the same as what the device reports (`"open"` and `"Open"` differ).

## 5. Switch a light with a button

```json
{ "name": "Button",
  "when": { "of": ["button"], "event": "press" },
  "steps": [
    { "branch": {
        "if":   { "of": "<ID of the device>", "state": "light", "is": "on" },
        "then": [ { "desired": { "to": "<ID of the device>", "set": { "light": "off" } } } ],
        "else": [ { "desired": { "to": "<ID of the device>", "set": { "light": "on" } } } ] } } ] }
```

- You can make the same form in the Console, with "Make one from a common shape": "A button that turns something on and off". There, `when` also has `"person": true` (a person pressed it, so manual override does not apply, even right after someone moved it in the Console. On trial).
- **An Event** starts it once each time. It neither lasts nor ends (so there is no `after`).
- `if` looks at the reported state of the light, as the light reported it last. If the light is offline, an old state decides.
- If the button has a persistent connection, it takes about a second after you press. If it reports periodically, it happens when it next reports.

## 6. Water in the morning, but not after rain

```json
{ "name": "Morning watering",
  "when": { "at": "06:30", "days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] },
  "steps": [
    { "read": { "of": ["rain gauge"], "point": "rain", "over": "1d", "how": "sum", "as": "rain" } },
    { "branch": {
        "if":   { "answer": "rain", "above": 5 },
        "then": [ { "notify": { "text": "{{answer.rain}} mm of rain since yesterday. No watering today" } } ],
        "else": [ { "command": { "to": ["watering"], "name": "water", "args": { "sec": 120 }, "ttl": 600 } } ] } } ] }
```

- The time is **by the clock of the Workspace.** Set its time zone first.
- Watering is **something done once,** so it is a Command. Make `ttl` (the expiry) longer than the reporting interval of the device (if it reports every 10 minutes, a `ttl` of 60 ends before it arrives).
- `read` reads an aggregate of past values (up to 7 days). `how` is `mean`, `sum`, `rise` or `spread`.
- People trip up here: a Command goes only to the devices in the Workspace at that moment. Devices added later do not get it.

## 7. Switch the lights on before sunset

```json
{ "name": "Evening lights",
  "when": { "at": "sunset", "before": "30m" },
  "steps": [ { "desired": { "to": ["outdoor lights"], "set": { "light": "on" } } } ] }
```

- First enter where the Workspace lies (degrees north and east) in its settings. Without that, you cannot save it. The position is kept rounded to about a kilometre.
- Make another Automation to switch them off (`{"at": "23:00"}` with `"light": "off"`). `after` goes only with something that lasts.
- `sunrise` and `after` work, too (`{"at": "sunrise", "after": "1h"}`).

## 8. Lock the door, and check that it is locked

```json
{ "name": "Locking up at night",
  "when": { "at": "23:00" },
  "steps": [
    { "command": { "to": "<ID of the device>", "name": "lock", "ttl": 120 } },
    { "wait": { "limit": "3m", "until": { "of": "<ID of the device>", "state": "lock", "is": "locked" },
                "onEvent": "stop", "onLimit": "continue" } },
    { "notify": { "text": "The front door did not lock" } } ] }
```

- **Do not stop at "sent".** With `wait`, it waits until the device reports that it is locked. If it does, it ends there (`onEvent: stop`). If it has not after 3 minutes, it goes on and notifies you (`onLimit: continue`).
- Things like locks often have the mark "Manual only". With that mark, **an Automation cannot move them.** Then make this Automation only notify you when it is not locked (remove the `command`).
- While it waits, the Worker does not run. It costs nothing.

## 9. When today's electricity goes beyond an amount

```json
{ "name": "Too much electricity",
  "when": { "of": ["electricity meter"], "point": "kwh", "over": "today", "how": "rise", "above": 10 },
  "steps": [ { "notify": { "text": "Electricity today: more than {{value}} kWh" } } ] }
```

- The value of a meter counts up. **`rise`** (last minus first) gives how much it grew in that time.
- `today` is from midnight by the clock of the Workspace. At midnight it returns to 0.
- People trip up here: when the meter goes back to 0 (replaced, restarted), `rise` becomes negative.

## 10. When a value stops moving (a stuck sensor)

```json
{ "name": "The sensor is stuck",
  "when": { "of": ["temperature"], "point": "temp", "over": "6h", "how": "spread", "below": 0.05 },
  "steps": [ { "notify": { "text": "The temperature of {{device}} has not moved for 6 hours" } } ] }
```

- Values come, but **always the same one.** The device is not offline, so recipe 2 does not find it.
- `spread` is the highest minus the lowest value in that time.
- Set the threshold (0.05) a little below the resolution of the sensor. Where the temperature is steady (a cellar, a fridge), it rings by mistake.

## 11. Close the window in heavy rain

```json
{ "name": "Heavy rain",
  "when": { "of": ["rain gauge"], "point": "rain", "over": "1h", "how": "sum", "above": 20 },
  "steps": [
    { "desired": { "to": ["skylight"], "set": { "window": "closed" }, "keep": true } },
    { "notify": { "text": "{{value}} mm in an hour. The skylights were told to close" } } ] }
```

- `sum` adds up the values that arrived in that time. Use it when the device sends "how much fell since the last time". For a number that counts up, use `rise`.
- `keep: true` (keep overrides) leaves **what was set for one device individually.** It does not overrule "keep only this window open".
- It says that they were told to close; it has not checked whether they did. To check, add the `wait` of recipe 8.

## 12. Notify me when a door opens, only at night

```json
{ "name": "Door at night",
  "when": { "of": ["door"], "state": "door", "is": "open" },
  "steps": [
    { "check": { "between": ["22:00", "06:00"] } },
    { "notify": { "text": "{{device}} opened at night" } } ] }
```

- If the check (`check`) is not met, **it ends there.** The actions after it do not run.
- A time across midnight (22 to 6) can be written just like that.
- People trip up here: if it opens at 21:59 and stays open, it does not ring (it looks only once, when it starts). To catch that, too, make another Automation with `for`.

## 13. Notify me when a battery is low

```json
{ "name": "Battery",
  "when": { "of": "all", "state": "battery", "below": 20, "for": "1h" },
  "steps": [ { "notify": { "text": "Battery of {{device}}: {{state.battery}}%" } } ] }
```

- Put what is left in the battery into the **reported state** instead of collecting it as a value (it is how it is now). If you want a graph, send it as a value, too.
- Add `for`. While sending, the reading of the battery drops for a moment.
- `{{state.battery}}` puts the reported state of that device into the text.

## 14. Start "going out" by hand

```json
{ "name": "Going out",
  "when": { "hand": true },
  "steps": [
    { "desired": { "to": ["light"], "set": { "light": "off" } } },
    { "desired": { "to": ["air conditioner"], "set": { "power": "off" } } },
    { "notify": { "text": "Everything is ready for going out" } } ] }
```

- "Start now" on the page of the Automation in the Console runs it. It joins several things into one press.
- Even if a person starts it, it is the Automation that moves things. What has the mark "Manual only" does not move from here.
- To start it when your phone arrives or leaves, see [A phone as the trigger](phone.md).

## 15. Start with what happens in another service

```json
{ "name": "From outside",
  "when": { "hook": true, "take": { "who": "sender.login", "what": "action" },
            "signed": { "secret": "hook_secret", "header": "X-Hub-Signature-256", "prefix": "sha256=", "as": "hex" } },
  "steps": [ { "notify": { "text": "{{data.who}}: {{data.what}}" } } ] }
```

- After saving it, give the Automation a Webhook URL on its page. Enter that URL at the sending side.
- **Add `signed`.** Without it, anyone who knows the URL can start it. Store the shared secret as a Secret under "Settings".
- Only the parts written in `take` are kept (up to 10). The rest of what was sent is not.
- How to write the sending side is in chapter 10 of [Writing a client: the app](client-app.md). Up to 500 a day.

## 16. Keep the weather outside as values

```json
{ "name": "Weather outside",
  "when": { "every": "1h" },
  "steps": [
    { "call": { "url": "https://api.open-meteo.com/v1/forecast?latitude=35.68&longitude=139.77&current=temperature_2m,precipitation",
                "method": "GET", "keep": { "temp": "current.temperature_2m", "rain": "current.precipitation" } } },
    { "keep": { "as": "<ID of the device>", "values": { "out_temp": "answer.temp", "out_rain": "answer.rain" } } } ] }
```

- First allow the host (`api.open-meteo.com`) under "Other services" in "Settings". It does not call hosts that are not allowed. Only an admin can make such an Automation.
- `as` in `keep` is the device that holds the values. Add **a device for the weather whose Device URL you give to nobody,** and you can use it in graphs and in triggers like any other device.
- Once an hour is 24 a day. That is well within the number of outside calls at Cloudflare (free: up to 50 each time it runs).
- Check the rules of the other service yourself (how often, for what use). It is here as an example of the form because it needs no key.

## 17. Leave the judgement to your own program

```json
{ "name": "Judged outside",
  "when": { "of": ["greenhouse"], "point": "temp", "above": 28, "for": "10m" },
  "steps": [
    { "read": { "of": "this", "point": "temp", "over": "1h", "how": "mean", "as": "mean" } },
    { "call": { "url": "https://judge.example/look",
                "headers": { "Authorization": "Bearer {{secret.judge_token}}" },
                "body": { "device": "{{device}}", "now": "{{value}}", "mean": "{{answer.mean}}" },
                "keep": { "ok": "result.ok", "why": "result.reason" } } },
    { "check": { "answer": "ok", "is": false } },
    { "notify": { "text": "{{device}}: {{answer.why}}" } } ] }
```

- When one threshold is not enough for the rule (it changes with the season, it joins several values), move the judgement outside. The Automation holds only when to ask, and what to do after asking.
- `{{secret.…}}` is put in just before sending. It appears neither in the settings nor in the runs.
- If the other side returns something in the 500s or 429, it tries again later. **The same question may arrive twice** (how to write the other side is in chapter 9 of [Writing a client: the app](client-app.md)).
- If the other side has stopped, this Automation ends without doing anything. That it did not answer is in the runs. Do not rely on an outside judgement alone for what matters (keep another Automation with only a threshold, a looser one).

## 18. Send notifications to Slack

```json
{ "name": "To Slack",
  "when": { "of": "all", "silent": true },
  "steps": [ { "call": { "url": "https://hooks.slack.com/services/{{secret.slack_hook}}",
                         "body": { "text": "{{device}} does not come any more" } } } ] }
```

- With an "Incoming Webhook" of Slack, **the URL itself is the secret.** Whoever knows it can write into that channel. So store the secret part of it (`T…/B…/…` after `/services/`) as a Secret, and write only its name into the settings. The Secret does not get out when you show or export the settings.
- To prepare: allow the host `hooks.slack.com` under "Other services" in "Settings". Put what follows `/services/` into the Secret `slack_hook`.
- If it works, 200 and the text `ok` come back. If not, something in the 400s and a reason (such as `no_text`), which stays in the runs. You cannot change the channel or the name from here (they are fixed when the URL is made). [Slack's documents](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/)
- **A Secret can stand only after the host.** The host itself cannot be a Secret. Where something is sent is always visible in the settings, and only what an admin allowed.
- 【On trial: a Secret inside the URL was built in a small form and run. Whether it goes in is not decided. If not, you will have to write the whole URL into the settings (and the secret part can be seen there)】

## 19. Send notifications to Discord

```json
{ "name": "To Discord",
  "when": { "of": ["greenhouse"], "point": "temp", "above": 32, "back": 2, "for": "15m" },
  "steps": [ { "call": { "url": "https://discord.com/api/webhooks/{{secret.discord_hook}}",
                         "body": { "content": "{{device}} is at {{value}}°C",
                                   "allowed_mentions": { "parse": [] } } } } ] }
```

- The form is that of Slack. What differs is the host (`discord.com`) and the name of the content (`content`). Put `<number>/<text>` after `/webhooks/` into the Secret `discord_hook`.
- `allowed_mentions` is one line that keeps `@everyone` and the like in the text from ringing for everybody. Without it, they ring. If you put names of devices or text from outside into it, write this line.
- `content` is up to 2,000 characters. If it works, an empty 204 comes back. [Discord's documents](https://docs.discord.com/developers/resources/webhook)

## 20. Send notifications to ntfy

```json
{ "name": "To ntfy",
  "when": { "of": ["door"], "state": "door", "is": "open", "for": "10m" },
  "steps": [ { "call": { "url": "https://ntfy.sh/{{secret.ntfy_topic}}",
                         "headers": { "Title": "HubShip" },
                         "body": "{{device}} has been open for 10 minutes" } } ] }
```

- ntfy delivers to whoever knows the name of the "topic" at the end of the URL. You need not register. **The name of the topic takes the place of a password,** so make it long and impossible to guess, and put it into a Secret.
- The content is not JSON but plain text. Write a text into `body`, and it is sent as it is. The title goes into the header `Title`, the urgency into `Priority` (1 to 5; 3 if left out). There is also a form with JSON; then the URL is not the topic but the top (`https://ntfy.sh/`), and `topic` is in the content. [ntfy's documents](https://docs.ntfy.sh/publish/)
- If you run a server of ntfy yourself, use its name as the host.

## 21. Send notifications to LINE

```json
{ "name": "To LINE",
  "when": { "of": "all", "silent": true },
  "steps": [ { "call": { "url": "https://api.line.me/v2/bot/message/push",
                         "headers": { "Authorization": "Bearer {{secret.line_token}}" },
                         "body": { "to": "{{secret.line_to}}",
                                   "messages": [ { "type": "text", "text": "{{device}} does not come any more" } ] } } } ] }
```

- LINE checks **a token in the header,** not the URL. There is no Secret inside the URL (it works in the standard form).
- To prepare: make a channel for LINE's "Messaging API", put its access token into the Secret `line_token` and the ID of the recipient into `line_to`. Allow the host `api.line.me`.
- Up to 5 `messages` at a time. [LINE's documents](https://developers.line.biz/en/reference/messaging-api/)
- The number you can send in a month is limited (by the plan at LINE). It suits rare notifications, such as a device that went offline. The earlier "LINE Notify" ended in March 2025.

For 18 to 21:

- **Registering with the other service is effort.** Even if it is free, there is one more account and one more key to look after. If notifications in the browser (`notify`) are enough, do not add it.
- You can write it beside `notify`. If one does not arrive, the other does.
- If the other side returns something in the 500s or 429, it tries again 3 times, after 30, 60 and 90 seconds. If all 4 fail, it gives up and tells you by a notification in the browser that an action failed.
- All four were **run to the end against something that gives stand-in answers. Nothing was sent to the real services** (the form of the content follows the documents of each. If they have changed, the other side returns 400, and it stays in the runs).

---

## 22. Work out how dry the air is from temperature and humidity

【On trial. The action that calculates (`calc`) was only put into the present build and run. Its name is provisional, too】

```json
{ "name": "Dryness of the air",
  "when": { "every": "10m" },
  "steps": [
    { "read": { "of": ["greenhouse"], "point": "temp", "over": "10m", "as": "t" } },
    { "read": { "of": ["greenhouse"], "point": "humid", "over": "10m", "as": "h" } },
    { "calc": { "as": "vpd", "is": "0.6108 * exp(17.27 * answer.t / (answer.t + 237.3)) * (1 - answer.h / 100)" } },
    { "check": { "answer": "vpd", "above": -1 } },
    { "keep": { "as": "<ID of the device>", "values": { "vpd": "answer.vpd" } } } ] }
```

- It works out a number that no device sends (the vapour pressure deficit) from those that do, and **keeps it as a value.** It appears in graphs and can be watched with a threshold like any other value ("start the mist when it is above 1.5" can be written in the form of recipe 3).
- `"<ID of the device>"` is where the result goes. Add a device without hardware (called "air of the greenhouse" or so) and write its ID.
- In the formula you can use plus, minus, times, divided by, brackets, numbers, `answer.name` (what an earlier action read), `data.name` (what the trigger brought with it) and functions (min, max, abs, round, sqrt, exp, ln, pow, or). Mistakes are refused when you save.
- If no temperature or no humidity arrived in those 10 minutes, the result is "nothing". `check` is there to stop in that case ("nothing" cannot be compared with any number).
- It runs every 10 minutes, 144 times a day. Each value it keeps writes a row ([Money and the free allowance](costs.md)). If you do not need it that fine, make the interval longer.

## 23. Ask before moving something

【On trial. The action that asks a person (`ask`) was only put into the present build and run. You answer on the "Overview" page of the Console (the question appears with "Yes" and "No"), or with the buttons in the notification on the phone (some browsers do not show them; then tap the notification, and the Console opens)】

```json
{ "name": "Ask about the heating",
  "when": { "of": ["living room"], "point": "temp", "below": 10, "back": 2 },
  "steps": [
    { "ask": { "text": "{{value}}°C. Switch the heating on?", "limit": "30m", "as": "heat" } },
    { "check": { "answer": "heat", "is": true } },
    { "desired": { "to": ["heating"], "set": { "heat": "on" } } } ] }
```

- It moves what must not move by itself **only when a person says yes.** You get a notification, and the Automation waits for the answer.
- There are three answers: yes (`true`), no (`false`), and nobody answered before the time limit ("nothing"). This recipe goes on only with yes.
- Add `"needs": 2`, and it waits until two people say yes (the same person twice counts as one). A single no decides it.
- Only people can answer. Your own program with its API key, or an AI, cannot (otherwise there would be no point in asking).
- The time limit (`limit`) is always needed. If it gets cold again while it is waiting, it does not start a second time for the same device.

## 24. At night, notify only some people

【On trial. `to`, which narrows down who is notified, was only put into the present build and run】

```json
{ "name": "Water level at night",
  "when": { "of": ["water level"], "point": "level", "above": 80, "for": "5m" },
  "steps": [
    { "branch": { "if": { "between": ["22:00", "06:00"] },
        "then": [ { "notify": { "text": "Water level at {{device}}: {{value}} cm", "to": ["owner"] } } ],
        "else": [ { "notify": { "text": "Water level at {{device}}: {{value}} cm" } } ] } } ] }
```

- By day, everyone who can enter the Workspace. At night, only the phone of the admin.
- In `to` you can write `"owner"` (the admin) and the IDs of invited people (they begin with `p` and are in the admin's list of people). Up to 10. If you write someone who cannot enter the Workspace, they are not notified.
- **It narrows down only the notifications on phones.** In the list of notifications of the Workspace in the Console, everyone who may look sees it. It is not for hiding.
- There is no role "on duty". When the duty changes, you rewrite the IDs.

## 25. If nobody answers, notify everyone

【On trial. It joins the action that asks a person (`ask`) with `to`, which narrows down who is notified】

```json
{ "name": "Water level, one after another",
  "when": { "of": ["water level"], "point": "level", "above": 80, "for": "5m" },
  "steps": [
    { "ask": { "text": "Water level at {{device}}: {{value}} cm. Have you seen it?", "limit": "10m", "as": "seen", "to": ["owner"] } },
    { "check": { "answer": "seen", "not": true } },
    { "notify": { "text": "Water level at {{device}}: {{value}} cm. Nobody has looked yet" } } ] }
```

- First, only the phone of the admin. If they answer yes within 10 minutes, it ends there. Without an answer, or with a no, everyone who can enter the Workspace is notified.
- There is no separate way to say "seen" and no separate mechanism to pass it on. **It uses the action that asks a person for the question "Have you seen it?".**
- To pass it on in two or three stages, repeat the pair of `ask` and `check` with other people.
- **On the "Overview" page of the Console, everyone who may use the Workspace sees the question.** `to` narrows down only the notifications on phones. If someone else says yes first, it stops, too.

## 26. Add up a part for each day (accumulated warmth)

【On trial. The action that calculates (`calc`), and `last`, `min` and `max` for reading, were only put into the present build and run】

```json
{ "name": "Accumulated warmth",
  "when": { "at": "00:05" },
  "steps": [
    { "read": { "of": ["fruit trees"], "point": "temp", "over": "1d", "how": "max", "as": "hi" } },
    { "read": { "of": ["fruit trees"], "point": "temp", "over": "1d", "how": "min", "as": "lo" } },
    { "read": { "of": "<ID of the device>", "point": "warmth", "over": "7d", "how": "last", "as": "was" } },
    { "calc": { "as": "total", "is": "or(answer.was, 0) + max((answer.hi + answer.lo) / 2 - 10, 0)" } },
    { "check": { "answer": "total", "above": -1 } },
    { "keep": { "as": "<ID of the device>", "values": { "warmth": "answer.total" } } } ] }
```

- Every night, it takes the mean of the day's highest and lowest minus 10 (0 if that is below 0), **adds it to the total up to yesterday,** and keeps it as a value. "Notify me when the total goes beyond a threshold" watches this value in the form of recipe 1.
- `"<ID of the device>"` is where the total goes (add a device without hardware). The earlier total is read from there, too (`"how": "last"` is the newest value in that time).
- `or(answer.was, 0)` means "from 0 if there is no earlier total". It is for the first day.
- If no temperature arrived that day, nothing is added (it stops at `check`). The total stays as it is.
- **If nothing can be added for 7 days in a row, the earlier total can no longer be read, and it begins at 0** (it reads up to 7 days back). To begin counting anew, let the total go to a new device.

## 27. Small notifications, together in the morning

【On trial. `later`, which lets a notification wait, was only put into the present build and run】

```json
{ "name": "Battery getting low",
  "when": { "of": "all", "state": "battery", "below": 30 },
  "steps": [
    { "notify": { "text": "Battery of {{device}}: {{state.battery}}%", "later": "07:00" } } ] }
```

- Notifications that need not wake you wait until 7 in the morning. Those waiting for the same time arrive on the phone **together, as one** ("(3) Battery of A … / Battery of B … / Battery of C …").
- In the list of notifications of the Workspace in the Console, they appear at once. Only the notification on the phone waits.
- Keep urgent notifications in a separate Automation without `later`.
- With `to` (24), they are gathered for each person.
- One gathered notification holds up to 300 characters. What goes beyond is cut (all of it is in the list).

## 28. Remind me to read the meters at the end of the month

【On trial. `dates`, a trigger on days of the month, was only put into the present build and run】

```json
{ "name": "Meters",
  "when": { "at": "09:00", "dates": ["last"] },
  "steps": [ { "notify": { "text": "Please read the water and gas meters" } } ] }
```

- In `dates` you write days (1 to 31) and `"last"` (the last day of that month). `[1, 15]` is twice a month.
- **With 31, it runs only in months that have a 31st.** For every month, `"last"`.
- It cannot be used together with days of the week (`days`).
- Enter what you read with "Write a value down" on the "Values" page of the Console 【on trial】. You can choose the time, so also for the day before.

## What to mind when combining them

| What happens | Why | What to do |
|---|---|---|
| Two Automations set opposite things for the same device | What was set last holds. The order is not fixed | Let only one Automation move one part of one device. Join them with `branch` |
| What an Automation moved starts another, and it comes back | They form a circle | The chain depth has a limit (5), and it stops. The run says "caused by a chain of Automations that is too long: stopped". Change it so that there is no circle |
| Too many notifications | The threshold is too close. There is neither `for` nor `back` | Add `for`, `back` and `calm` (cooldown: it counts as over only after it has been over this long) |
| You made it, but it does not start at once | When you made it, the value was already beyond the threshold. **Making it does not start it. It starts when the next value arrives** (checked by running it) | Wait for the next value, as long as the reporting interval of the device |
| Old values arrived together, and it does not start | Values older than 15 minutes do not trigger anything | That is how it works. The values are stored |
| A person moved something, and the Automation does not | Manual override, for 15 minutes | That is how it works. The names of the devices left alone are in the run |
| You worry about the number of actions a day | An Automation runs inside the Worker. Cloudflare Workflows are not used | You need not count them. What it uses is the rows written when it runs |

What to read next: if it did not run, [Reading runs and Events](trace.md). For the ideas, [Building Automations](workflow.md).
