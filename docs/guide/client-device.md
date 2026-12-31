# Writing a client: the device (draft)

This guide is for people who write the device side of the program themselves: to move it to a language or a microcontroller without a library, to change a library, or to build it into a product. It holds **the whole of the agreement,** the order to build it in, what to hold on to, where people go wrong, and how to test it.

- **For people who write a client** (who have written programs that communicate before). If you only use a library, [Libraries](library.md) and [Connecting a real board](board.md) are enough.
- Why it has this form is in [How connections work](connection.md). This page is about how to build it.
- The source for the form of the messages is chapter 4 of the [draft of the specification](../spec.md). The three libraries can serve as models (the shortest is the one file for JavaScript).
- The app side is in [Writing a client: the app](client-app.md).

On this page

- [1. How much there is to build](#1-how-much-there-is-to-build)
- [2. Build it in stages](#2-build-it-in-stages)
- [3. Stage 1: send, and read the answer](#3-stage-1-send-and-read-the-answer)
- [4. Stage 2: lose no value](#4-stage-2-lose-no-value)
- [5. Stage 3: reported state and Events](#5-stage-3-reported-state-and-events)
- [6. Stage 4: receive desired state and Commands](#6-stage-4-receive-desired-state-and-commands)
- [7. Stage 5: the persistent connection](#7-stage-5-the-persistent-connection)
- [8. When refused, when cut off](#8-when-refused-when-cut-off)
- [9. What must last through sleep and restarts](#9-what-must-last-through-sleep-and-restarts)
- [10. Additions: auto-provisioning, files, gateways, screens](#10-additions-auto-provisioning-files-gateways-screens)
- [11. Sizes and memory](#11-sizes-and-memory)
- [12. Writing it so that changes do not break it](#12-writing-it-so-that-changes-do-not-break-it)
- [13. How to test it](#13-how-to-test-it)
- [14. Checklist](#14-checklist)

## 1. How much there is to build

| Stage | What it can do | About |
|---|---|---|
| 1 | Send values (they can be lost) | A few lines. Only a POST over HTTPS |
| 2 | Lose no value | A store, and numbers. About 50 lines |
| 3 | Reported state, Events | About 30 lines |
| 4 | Desired state, Commands | About 40 lines |
| 5 | Persistent connection (WebSocket) | About 50 lines if you have a WebSocket part. Otherwise, that comes on top |
| Additions | Auto-provisioning, files, gateways, screens | 20 to 100 lines each |

The JavaScript library with everything in it is about 200 lines. Python, which also implements WebSocket itself, is about 550.

**What you need:** TLS (HTTPS). Making and reading JSON. A clock that counts seconds (it need not know the time).

## 2. Build it in stages

Build from the first stage on, and test each one (chapter 13). **Do not skip stage 2 to get to stage 5.** When the line breaks, the persistent connection relies on stage 2 to protect the values.

```text
 Stage 1  POST, and read the answer
 Stage 2  + a store, sequence numbers, "acknowledged" and "persisted"   ← a device that only measures is complete
 Stage 3  + reported state (only what changed), Events (with numbers)
 Stage 4  + apply desired, do each Command once                         ← a device that sleeps is complete
 Stage 5  + WebSocket, connecting again, watching for answers           ← a device with mains power is complete
```

## 3. Stage 1: send, and read the answer

```text
POST https://<Worker hostname>/<Device URL path>
Body: {"now": {"temp": 21.5}}

200
{"time": 1798000000, "every": 60, "desired": {…}, "commands": […]}
```

- The path of the URL tells which device it is. No headers are needed (it does not even look at `Content-Type`).
- **Say your name** (`User-Agent: <name of the product>/<version>`). Under the bare name of a network tool, you may be refused at the free URL, before HubShip runs (chapter 8).
- Wait for `every` (the reporting interval, in seconds) from the answer, then send the next. Do not fix the first value in your program.
- Check the certificate. Do not get by with a setting that turns the check off (such as `setInsecure`). The Device URL is a secret.
- The body is up to 16,000 characters.

`now` has neither a number nor a time. If no answer comes, that value is gone. Stage 2 replaces it.

## 4. Stage 2: lose no value

### What to hold

| What | Meaning |
|---|---|
| The store | The measured values in a row. Each has a sequence number and the "seconds inside the device" when it was measured |
| The counter for `n` | The next sequence number. From 1 |
| `boot` | The boot ID. A number that changes with every restart (a random one will do). It says that counting began again |
| `heard` | The largest number the Worker said it has "acknowledged" |

### Sending

```json
{ "msg": 12, "boot": 834112, "n": 41, "have": 38,
  "rows": { "ago": [300, 0], "temp": [21.5, 21.7], "hum": [40, null] } }
```

| Part | How to make it |
|---|---|
| `msg` | The number of the message. It grows by 1. It comes back in the answer |
| `rows` | From the store, **those with a number above `heard`,** the oldest first, column by column. `null` where nothing was measured |
| `rows.ago` | For each: seconds inside the device now − seconds when it was measured |
| `n` | The sequence number of the first row in `rows`. Each following row is one more |
| `have` | The oldest number still in the store. It means: I no longer have anything before this |
| `full` | `true` when the store is about 80% full. The Worker then persists at once and moves `kept` on |

Put as many rows into one message as fit into its size (16,000 characters). The rest goes into the next. Up to 16 fields in one message.

If a value did not go in, the answer has `dropped`. While you develop, always print it.

```json
{"ack": 42, "kept": 40, "dropped": {"Temp": "not a name", "hum": "not a number"}}
```

| Reason | Meaning |
|---|---|
| `not a name` | The name of the field is against the rules (begins with a small letter; small letters, digits and `_`; up to 24 characters) |
| `not a number` | There was something that is not a number (the text `"21.5"` is not a number either). `null` means "not measured" and is not reported |
| `not a list` | Something in `rows` is not a list |
| `more than 16 names` | The 17th field and later in one message |

The other values did go in. What is in `dropped` does not go in however often you send it. Correct the program.

### Reading the answer

```json
{ "msg": 12, "ack": 42, "kept": 40 }
```

| Part | What to do |
|---|---|
| `ack` (acknowledged) | Put it into `heard`. **Even if it got smaller** (see the box below) |
| `kept` (persisted) | Remove everything with a number up to `kept` from the store |

> **`ack` can go back**
> The Worker keeps the values of a device that stays connected in hand and persists them once an hour. Now and then it forgets what it had in hand (when the part of the Worker that runs the Workspace is restarted). Then `ack` comes back smaller than before. **Do not write "take the larger one".** Put the number you got into `heard` as it is, and send again from there. The values are still in the store (because `kept` has not come).

### When the store is full

Throw away the oldest. `have` moves on, so the Worker does not wait for those before it. Before you throw anything away, send `full` to give it a chance to persist them.

### What you must not do

- Remove a value once it is sent (without waiting for the answer).
- Remove it on `ack`. You may remove only up to `kept`.
- Count `n` from 1 again after a restart without changing `boot`. The numbers repeat, and new values are thrown away as "already acknowledged".
- Work out `ago` when measuring instead of just before sending.

## 5. Stage 3: reported state and Events

### Reported state

```json
{ "state": { "window": "open", "fw": "1.2", "old_key": null } }
```

- Send **only what changed.** `null` removes that part.
- Whether it changed is decided against **the value last sent in a message that was answered.** A value that was sent without an answer does not count as told.
- After connecting again, or when no answer came, **report all of it once more** (the Worker may have forgotten).
- Up to 4,000 characters in total. Values are text, numbers, true or false, or something small and nested.

### Events

```json
{ "boot": 834112, "events": [{ "type": "press", "id": 7, "ago": 12, "data": { "long": true } }] }
```

- `id` is a number that grows by 1. Together with `boot`, **the same Event counts once even if it arrives twice.**
- Up to 20 in one message. **Hold on to them until the answer to that message (the same `msg`) comes.** Then remove as many as you sent, from the front.
- `type` is a name that begins with a small letter. One that ends with `-failed` is taken as "it failed" (it stops a staged rollout).

## 6. Stage 4: receive desired state and Commands

### Desired state

`desired` (the desired state) in the answer is **always the whole of it for that device** (what was set for the one, for tags and for all, laid over one another by the Worker). It is not a difference.

```text
 desired arrives
   ├─ look at each item you know
   │     if it differs from how it is now, move it
   │     if that worked, set the same name in the reported state to the same value
   ├─ skip items you do not know
   └─ an item that was there before and is not there now is "not set" again.
      Return to how it behaves at first
```

- **However often you receive the same `desired`, the result must be the same.** Do not switch the relay anew each time.
- The reported state says **how it really is.** Do not just return the value that was set.
- **Send the reported state you corrected without waiting for the reporting interval.** Whoever set it is waiting to see whether it is so ("in sync" in the Console, `progress` with an API key). If you wait, it says "not yet" until your next turn (60 seconds at first) although it has moved.
- But hurry only **when the content of `desired` differs from before.** The answer to every POST has the same `desired`. If you hurried each time, one visit would always be two messages. Remember the last content (or a mark of it) and compare. A device that sleeps remembers it through sleep (chapter 9).
- `every` (the reporting interval) comes as a separate item, outside `desired`.

### Commands

```json
"commands": [{ "id": 3, "name": "open", "args": { "sec": 5 }, "expires": 1798000060 }]
```

| What to do | Reason |
|---|---|
| **Remember each `id` you have done** (the last few dozen to 200) | The same Command keeps coming until your answer arrives |
| If an `id` you remember comes, **do not do it.** Return "done" once more | Your earlier "done" did not arrive |
| If `expires` (the expiry) has passed, do not do it | Done late, it can be a nuisance |
| For a `name` you do not know, return the result "unknown" | If you return nothing, it stays "not yet" until its expiry |
| When done, put it into `done`. Hold on to it until the answer (the same `msg`) comes | — |

```json
{ "done": [{ "id": 3, "result": "opened" }] }
```

- `expires` is by the clock of the Worker. Remember the difference between `time` in the answer and your own clock, and compare with that.
- For a Command that takes long (open the valve for 5 minutes), decide: **return "done (started)" as soon as you start,** or return nothing until the end. In the second case, ask for an expiry longer than that.
- The memory of the `id`s you have done must **last through sleep and restarts** (chapter 9). Otherwise you do the same Command again when you wake.

## 7. Stage 5: the persistent connection

Connect to `wss://<Worker hostname>/<Device URL path>` with a WebSocket. The messages are exactly those of stages 1 to 4 (text messages with JSON).

```text
 connect
   └─ once connected: mark "report everything once more", and send one message at once
 when it is time by the reporting interval: measure, and send one message
 when a message arrives:
   ├─ with msg: it is an answer. Stop the watch. Read it as in stages 2 to 4
   ├─ without msg: news from the other side (desired, commands, show, part). Read it the same way
   └─ if there is something to send now (a Command done, a changed reported state), send without waiting
 20 seconds after sending without an answer: the line is dead. Close it yourself and connect again
 when closed: wait, and connect again (chapter 8)
```

- **Always watch for the answer.** When the Wi-Fi breaks silently, the line looks open. Do not wait for the operating system to notice.
- If you only want to know whether the line is alive, send a message with just the text `ping`. `pong` comes back. It does not wake the part of the Worker that runs the Workspace, so it uses none of the allowance.
- Right after connecting, the Worker sends `time`, `every`, all of `desired`, and the Commands not yet done. The device need not remember what was before.
- When the reporting interval changes (`every` in the answer), count by the new one from then on.
- One line for each Device URL. When a second one connects, the first is closed with 4000.

On a microcontroller without a WebSocket part, write it yourself. You need the first HTTP exchange (`Upgrade`), text messages, closing messages and masking. The Arduino and Python libraries do that.

## 8. When refused, when cut off

### Periodic reporting (HTTP)

| Answer | Meaning | What to do |
|---|---|---|
| 200 | Received | Read the answer |
| 400 | The body is not JSON | Correct the program |
| 404 | The Device URL is wrong, it was removed, or it waits for approval. **The body is too large** (more than 16,000 characters). Not a `POST` | Do not hurry. Slow down to about once an hour. If it has just been auto-provisioned, it waits for approval. After sending something large, split it and send again |
| 429 with `retry` in the body | It sends too much | Wait `retry` seconds |
| 503 with `retry` in the body | Today's free allowance is used up | Wait `retry` seconds. If it is missing, an hour. **Hold on to the values** |
| An answer that is not JSON (1027, 1010 and so on) | Cloudflare refused it earlier | Do not crash when it cannot be read as JSON. Wait longer |
| 　429 without `retry` | The day's free allowance at Cloudflare is used up (1027). It comes back at 00:00 UTC | **Wait an hour.** Trying every minute does not bring it back |
| 　403 | Cloudflare did not let you in (1010: you did not say your name, or so) | **Wait an hour.** Look at the name you say |
| No answer | The line | Wait longer. In the next message, report everything once more |

- The three libraries tell them apart **by the status alone** (429 without `retry`, 403). They do not read the body, so a small device can do the same.
- A real 1010 was a 403 with the one line `error code: 1010` as its body ([check 35](../research/check-35-headed-on-account.ja.md), Japanese). **A real 1027 has not been seen yet.** On the free plan, even twice the day's allowance did not bring one within 30 minutes. The libraries were tested against a stand-in that gives the answer described in Cloudflare's documents.

### Persistent connection (close codes)

| Code | Meaning | What to do |
|---|---|---|
| 4000 | A new connection came with the same Device URL | If you did not connect again yourself, another device has the same Device URL. **Do not connect again at once** (then the other one is cut, and you keep cutting each other off). The three libraries wait a minute (somewhere from 30 to 90 seconds) and double it each time (up to an hour). If a connection that lasted an hour is cut, they begin at a minute again. They print the reason ("another device has the same Device URL"). If it goes on, the Worker also leaves it among the Events (3 times in 30 minutes: "the same Device URL keeps reconnecting") |
| 4001, 4002 | The Device URL was regenerated, the device was removed | Connecting again is refused, too. Slow down to once an hour |
| 4003 | It was moved to another Workspace | Connect again to the same URL |
| 4008 | It sends too much | Wait, then connect again. Look at where you send |
| 1009 | A message is too large | Split it |
| Others | The line, something replaced | Wait, then connect again |

### How to wait

```text
 seconds to wait = base × (a random number from 0.5 to 1.5)
 The base begins at 1 and doubles with each failure, up to 300. Once connected, it is 1 again
```

The random number is there so that after a power cut, not all devices come back in the same second.

## 9. What must last through sleep and restarts

| What | Through deep sleep | Even without power |
|---|---|---|
| The Device URL (received with a Provisioning URL) | **Always** | **Always** (where it does not vanish) |
| The store (values for which `kept` has not come) | Yes | If you can |
| `n`, `boot`, `heard` | Yes (together with the store) | If you keep the store, along with it |
| The `id`s of the Commands done | **Yes** | If you can |
| Events and `done` without an answer | Yes | If you can |
| The reported state that was told | No (report all of it when you wake) | No |
| `desired` | No (it arrives when you come) | Keep it if you need it to behave rightly while cut off |
| The reporting interval (`every`) | Useful, to decide when to wake | No |

- Do not keep the store and the numbers **separately.** If only the store is lost and `n` stays, there is a gap in the numbers; that does no harm. If only `n` is lost and `boot` stays the same, numbers repeat. **If you lose the store, change `boot`, too.**
- The clock of a device that sleeps: keep "the seconds when it was measured" by a clock that goes on counting through sleep. The sleep clock drifts. Send `spoke` (how many seconds since the last answer), and the Worker corrects a drift of up to about 20%.

What the three libraries do now (checked by reading the code, 2026-12-26):

| | Arduino | Python | JavaScript |
|---|---|---|---|
| How to keep things | Put `HubShipKeep` into memory that sleep does not erase (`RTC_DATA_ATTR`). It is lost without power | Take it out with `saved()`, give it back with `restore()`. Your program decides where to write it (in a file, it lasts without power) | **None.** Only while it runs |
| The store, and `n`, `boot`, `heard` | Kept (together) | Kept (together) | Not kept |
| The `id`s of the Commands done | Kept (the newest 8) | Kept (200) | Not kept (while it runs, 200) |
| Events without an answer | Kept (up to 6) | Kept | Not kept |
| `done` without an answer | Not kept. After waking, the same Command arrives again and it only answers "already done" (the text of the result is lost; it is not done twice) | Kept | Not kept |
| The reporting interval (`every`) | Kept | Kept | Not kept |
| The last `desired` (so as not to hurry for the same one) | Kept (not the content, but one mark) | Kept | Not kept |

- With the JavaScript library, you have to keep it yourself if it should last through a restart. Otherwise, when you restart the program within the expiry, it does the same Command again. **For a Command that must not be done twice, use a short expiry (`ttl`),** or make it something the device decides by looking at its reported state (a desired state, `desired`).

## 10. Additions: auto-provisioning, files, gateways, screens

### Auto-provisioning

```text
POST https://<Worker hostname>/<Provisioning URL path>
{"chip": "<something of this board alone that does not change>", "name": "…"}
→ {"key": "<Device URL path>"}            with "wait": 60 if a person has to approve
```

- **Write the Device URL you received to where it does not vanish, at once.** If the power goes before that, the device tries to auto-provision once more and is refused (the same `chip` gets none. The answer is `{"wait": 600}` without a `key`. A person regenerates the Device URL in the Console).
- With `wait`, it waits for a person's approval. Until then, the answer at its own Device URL is 404. Do not give up; keep coming after that many seconds.
- When refused (number of devices, time limit), slow down to once an hour.

### Receiving a file

If a value in `desired` is `x` and 32 hexadecimal digits, it is the name of a file. If it differs from the same item in the reported state, go and fetch it.

| Kind of connection | How to fetch it |
|---|---|
| Periodic reporting | `GET https://<Worker hostname>/<Device URL path>/<name of the file>`. With `Range: bytes=<from here>-`, it goes on from there |
| Persistent connection | Send `{"want": {"file": "x…", "from": 0, "size": 1440, "parts": 8}}`. As many `{"part": {"file", "from", "of", "data": "<base64>"}}` arrive. Up to 8,000 bytes each, up to 16 at a time |

- What follows the `x` in the name is the MD5 of the content. **When you have received all of it, work it out and compare.** If it does not match, do not use it.
- When it is complete and in use, report that name in the reported state.
- If it failed, do not fetch again at once. Wait longer each time (from 60 seconds to an hour).
- If the file is gone, you get `{"file": "x…", "gone": true}`. Give up.

### Gateways

Put the part of each child device into `from` of your message, under its name. The content is a message of the same form (use the `msg` of the outer one). The answer has an answer for each name in `from`.

```json
{ "msg": 5, "from": { "shed": { "boot": 1, "n": 9, "rows": { "ago": [3], "temp": [5.2] } } } }
```

- For each child device, keep what stages 2 to 4 need separately (store, numbers, reported state, Commands done).
- If not everything fits into one message, send what does, and the rest in the next.
- Up to 50 devices.

### What to show on a screen

`show` in the answer holds `{"name": [["label", value], …]}`. `null` ends that name. How to draw it is up to the device.

## 11. Sizes and memory

| What to decide | A guide |
|---|---|
| Room for a received message | Decided by the size of `desired`. On a small microcontroller, from 2 KB. Drop a message that is too large, and do not crash |
| Room for a sent message | The same. Rows that do not fit go into the next |
| The store for values | How long it may be cut off ÷ time between measurements. On a persistent connection, always a little over an hour |
| Memory of the Commands done | A few dozen |

- If it runs for long, **take no more memory once it runs.** Building JSON by joining texts breaks the memory into small pieces within months.
- You need not read all of the JSON into a tree. It is enough to search for the items you need.
- Numbers are kept exactly up to 7 digits. Anything finer is rounded. 【On trial: the present build keeps up to 12 digits. The Arduino library sends 12 digits only if the values are held in `HubShipKeepLong` (twice the memory for each value)】

## 12. Writing it so that changes do not break it

The Worker moves to new versions. The device runs for years as you installed it.

| Rule | Reason |
|---|---|
| **Skip parts you do not know** | A new version may add parts to the answer |
| Do not crash when a part you know is missing | Any part may be left out |
| For a close code or a status you do not know: wait, and try again | — |
| Do not assume the length of texts or the number of items | — |
| Do not crash when a text comes where a number should be | — |

The Worker keeps to the same (it skips parts it does not know). It does no harm if a device adds parts of its own. But that name may be used for something else one day.

## 13. How to test it

### Set up something to connect to on your computer

The repository of HubShip has a stage for testing clients. It runs HubShip on your computer, signs in as an admin, and does what you ask with one line of JSON.

```sh
node test/stage.mjs local     # Only inside this computer
node test/stage.mjs lan       # Also reachable for real devices on the same network (without encryption)
node test/stage.mjs account   # Deploys one to your own Cloudflare account and removes it at the end
```

```text
→ {"ready":true,"http":"http://…","ws":"ws://…"}       The URLs to connect to
← {"path":"devices","body":{"name":"x"}}                Add a device (the same as in the Console)
→ {"status":200,"data":{"id":"d…","key":"…"}}
```

The tests of the Arduino library (pytest) use it. It works with any language.

### What to try

After each stage, get through everything up to there.

| Stage | Try this | Look at |
|---|---|---|
| 1 | Send `now` | The value goes in. It follows `every` in the answer |
| 2 | Send 10 values and throw the answer away on purpose. Send again | They do not go in twice |
| 2 | Cut the line and store up 50 values. Reconnect | All go to the time they were measured |
| 2 | Stop the other side and start it again (so that it forgets what it had in hand) | `ack` goes back. It sends again from there. Nothing is missing |
| 2 | Let the store overflow | It throws away the oldest. `have` moves on. New values go in |
| 2 | Restart the device | `boot` changes. The values are not thrown away |
| 3 | Change the reported state and cut the line before the answer. Reconnect | The changed value gets through |
| 3 | Send an Event, throw the answer away and send it again | It is kept once |
| 4 | Change `desired` 3 times while it is cut off | When it is back, only the last one |
| 4 | Send a Command and throw the answer to "done" away | It is done once |
| 4 | A Command past its expiry | It is not done |
| 5 | Stop the line silently (without a closing message) | It notices after about 20 seconds and connects again |
| 5 | Connect a second one with the same Device URL | The first is cut with 4000 and does not come back for more than 30 seconds. The second is not cut |
| 1 | Send a value whose field name begins with a capital, and a number as text | It prints `dropped` from the answer |
| 8 | Have it answer 429, 503, HTML | It waits for the seconds it is told. It does not crash |
| Additions | Break off a file halfway | It goes on from there. The MD5 matches |

### On the real device

Set it up with `lan`, and a real device can connect to your computer without encryption (a kind of connection for trials only; a deployed HubShip does not accept anything unencrypted). To try it with encryption, use `account`.

## 14. Checklist

- [ ] It says its name (`User-Agent`)
- [ ] It checks the certificate
- [ ] The reporting interval follows `every` in the answer
- [ ] It removes values only up to `kept`, never on `ack`
- [ ] If `ack` goes back, it sends again from there
- [ ] After a restart, `boot` changes
- [ ] `ago` is worked out just before sending
- [ ] Only reported state that was answered counts as told. After connecting again, it reports all of it
- [ ] Events have an `id`
- [ ] However often it receives `desired`, the result is the same
- [ ] When a `desired` that differs from before made it correct its reported state, it sends without waiting for the reporting interval. For the same `desired`, it does not hurry
- [ ] It remembers the `id`s of the Commands done through sleep. It looks at the expiry
- [ ] It waits about 20 seconds for an answer; if none comes, it closes the line
- [ ] It waits longer each time, with a random amount. There is an upper limit
- [ ] It follows `retry` of 429 and 503. It does not crash on an answer that is not JSON
- [ ] After 4000, it does not connect again at once
- [ ] It skips parts it does not know
- [ ] It takes no more memory once it runs (if it runs for long)
- [ ] It got through what is in chapter 13
