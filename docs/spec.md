# Specification (draft)

The specification of the product itself, brought down from the [concept](concept.md) and [Use cases and range](use-cases.md). **A draft.** What is settled is "one Object for one place" and what the two documents above call settled. The rest was built in the forms recommended in the [Material for the design](design-options.ja.md) (Japanese). It can be replaced.

- **What goes in is not decided yet.** What is here "turned out to be buildable"; it was not "decided to go in". The [body](../core/) is a provisional one for checking whether it can be built. It is neither the implementation of the product nor a prototype.
- What has no mark runs in the provisional body. **(on trial)** marks what turned out to be missing when the uses and the guides were widened, and was built in a small form and run. **(not yet)** marks what has not been built. Chapter 18 lists both.
- When and how something was checked is not written here. It is in the [list of research notes and checks](research/README.ja.md) (Japanese).
- The words are those of chapter 7 of [Ideas for how to make it](vision-options.ja.md) (Japanese). "Where values are stored" is provisionally called **Dataset.**
- What the owner is asked to decide is in chapter 19.

## How it corresponds to the documents above

Which chapter of this document each word of the documents above was brought down to.

| Document above | Word | Chapter here |
|---|---|---|
| Concept, ch. 1 | Collect | 4, 5, 12 (the screen for looking at values) |
| | Tell | 7 (lines, silence), 9 |
| | Move by itself | 7 |
| | Move by hand | 6, 12 |
| | Show | 8, 6.5 (handing out pictures) |
| | Manage | 3, 6.5 (handing out settings and programs), 12 |
| Concept, ch. 4 | Before everything: safe | 3.2, 6.4, 10, 16 |
| | 1. It is yours | 10.1, 14 |
| | 2. You can go on using it | 4.4, 4.6, 13, 15 |
| | 3. You can see inside | 7.4, 9 |
| Use cases and range, ch. 2 | One device, a group and all in the same form | 6.1 |
| | The screen for looking at values is separate from the one for managing | 12 |
| | Runs with the standard alone | 17 (only standard parts were chosen) |
| Use cases and range, ch. 4 | Values belong to where they are stored | 5 |
| | The owner, and invited people with levels | 10.1 |
| What it should be, ch. 2 | One Object for one place | 1, 2, 13 |

**What has no source in the documents above.** These are ideas added here, not brought down from above. To include them, write them into the documents above first.

| What was added | Chapter | The nearest word above |
|---|---|---|
| Keys of apps (reading and moving things from your own programs) | 10.2 | "A program is one of the devices, too" (Use cases and range, 3.2). But here it is a key other than that of a device. It is not in the table "Who uses it" in chapter 3 of What it should be |
| The owner's AI | 10.4 | None |
| The region where a place is kept (nearby, only within the EU) | 2 | None |
| A person writing down, putting right and removing values | 11 | "The data belongs to the people who use it" (Concept, ch. 4) |

## 1. The whole

```text
 screen of the owner and invited people ─▶ /<door of the screen>/…  ─▶ Home ─▶ Place (one for each place)
 device                                 ─▶ /<key of the device>     ─▶ Place
 device that wants to join              ─▶ /<joining key>           ─▶ Place
 outside service, phone                 ─▶ /<key of the Workflow>   ─▶ Place
 your own program                       ─▶ /<key of the app>/…      ─▶ Place
 anything else, HTTP without encryption                             ─▶ always the same "not there" (404)
```

There are two kinds of Object.

| Object | How many | What it holds |
|---|---|---|
| **Place** | One for each place (Namespace) | Devices, values, desired states, Commands, Workflows, Boards, Events, notices, keys of apps, requests from an AI. Also the one clock of that place |
| **Home** | One for everything | Who may come in, the list of places, settings, entrusted Secrets, allowed hosts, where notices go, what happened to the installation itself |

- Devices, values and Workflows keep talking with each other. Inside the same Object, that is just calculation.
- A Place asks Home for only two things: sending notices to phones and the like, and calling another service with a Secret. Only Home can open Secrets.
- There is not one fixed path (`/api`, `/login` and so on). Every path begins with a long random text.

## 2. Places (Namespace)

- A home, a field, a shop and so on. `main` is there from the start. The owner adds others (up to 50).
- **Nothing spans places.** A Workflow can point only at devices in the same place. How far people and keys reach, writing out and removing everything go by place, too.
- Each place has a time zone (such as `Asia/Tokyo`). What runs at a time follows it.
- **One value can be looked at side by side for all places** (on trial. `GET across?name=guests&hours=24`: for each place, the count, sum, mean, lowest and highest. Up to a week). It asks each place you may enter, so each look uses as many requests as there are places. A Workflow does not span places (calling your own address with `call` is refused, too).
- The Object of a place comes into being near where it was called from when it was made, and does not move from there. Because the owner makes it on the screen, it is made near the owner. When making it, the region can be chosen (on trial). It cannot be changed later.

| How to choose | How to write it | Rule |
|---|---|---|
| Near this region | `near` (nine regions) | A request, not a promise. South America, Africa and the Middle East were made on another continent ([check 32](research/check-32-where-a-place-lives.ja.md), Japanese) |
| Only within the EU | `within: "eu"` | The ID of the place begins with `e`. From Japan, one round trip takes 285 ms (38 ms for a place nearby). It does not run on your computer, so there it is refused, with the reason ([check 35](research/check-35-headed-on-account.ja.md), Japanese) |

| In one place | Limit |
|---|---|
| Devices | 500 |
| Datasets | 1,000 |
| Workflows | 200 |
| Boards, keys of apps | 50 each |
| Files | 50, up to 4 MB each |

With several shops, there are two ways to divide them.

| How to divide | When it suits |
|---|---|
| Put them into one place and tell them apart by tags ("shop 2") | Moving all shops together, comparing them side by side |
| A place for each shop | Keeping apart who may see which shop |

## 3. Devices

### 3.1 Adding

| How to add | When it suits | What to do |
|---|---|---|
| **One by one** | A few devices | Name it and add it on the screen. The key is shown once |
| **Joining key** | Many devices. One kind of program is enough | Decide how many, the time limit (up to 30 days) and the tags to give, and make one key. Each device gets a key of its own by itself. It can also be made to wait for a person's approval |
| **Behind a relay** | Devices that cannot connect to the internet directly | When the relay delivers something for a name it does not know, it appears in the list. No values go in until a person approves it |

- A device has a **name, tags** (up to 20), **a Dataset** and how long it may be silent.
- Adding it makes one Dataset by itself. Change where values go only when you want to bring many devices into one. It can also be changed for each value name.

### 3.2 Keys

```text
<place>.<ID>.<random text>.<mark>
```

- A device uses its key as the path of the address. The first letter of the ID is the kind of key (`d` device, `j` joining, `f` Workflow, `a` app).
- The mark is made from a secret only the installer has. A key whose mark does not match is refused **without waking the Object.** If random keys are sent in masses, only requests at the entrance are used up.
- The mark alone does not let anyone in. The place holds the hash of the present key and lets only what matches it pass.

### 3.3 Replacing, removing

- **Replacing a broken device:** make a new key and put it into the new device. The name, tags, records and Workflows go on as they are. The old key stops working at once.
- **Moving it to another place:** nothing changes on the side of the device. The key and the address go on working. Only a sign, "it is over there now", stays in the earlier place, and the entrance passes requests on to where it moved. You need not fetch a device placed on a mountain or in a factory.
  - What moves with it: the name, tags, State, what was said to that device alone, and the marks "only by hand" (of marks on a group, the part for that device moves, too; moving does not make it possible to move it automatically).
  - What stays: the values and Events so far. In the new place they go on in a new Dataset. Values that point to files, and Workflows that name that device, do not move either.
  - Only someone who can "change" both places can move it. A relay, and the devices behind it, cannot be moved.
  - Removing the earlier place removes the sign, too, so the devices that moved then need new keys.
- **Removing:** the device is gone, but the stored values stay, because the records do not belong to the device.

### 3.4 The pace of talking, and silence

- How many seconds apart it talks (`every`, 60 if nothing is set) is **decided by the Worker of HubShip.** It is one of the desired states, so it can be changed for one device, a group or all. The device need not be rewritten.
- How long it may be silent is **5 times its pace, at least 10 minutes,** if nothing is set. It can be changed for each device (30 seconds to 30 days). When it is over, "silent" stays among the Events and can start a Workflow.
- A cut connection alone does not count as silence, because it often comes back at once.

## 4. Messages with devices

### 4.1 Two roads

Both use the same key and the same form. You may change over at any time.

| Road | How to use it | What it suits |
|---|---|---|
| Staying connected | WebSocket to `wss://<address>/<key>` | Devices with power. Commands arrive at once |
| Visiting | POST to `https://<address>/<key>` | Devices that sleep on a battery. The answer holds what was waiting |

### 4.2 What a device sends

Every part may be left out. Unknown parts are skipped. One message holds up to 16,000 characters.

```json
{
  "msg": 12,
  "boot": 834112, "n": 41, "have": 41, "spoke": 600,
  "rows": { "ago": [300, 0], "temp": [21.5, 21.7], "hum": [40, null] },
  "state": { "window": "open" },
  "events": [{ "type": "press", "id": 7, "ago": 12, "data": { "long": true } }],
  "done": [{ "id": 3, "result": "opened" }]
}
```

| Part | Meaning |
|---|---|
| `msg` | The number of the message. It comes back in the answer as it is |
| `rows` | The table of values. `ago` is **how many seconds ago** it was measured. The other columns are values (names of up to 24 characters beginning with a small letter, up to 16 columns in a message). `null` where nothing was measured |
| `n` | The running number of the first row of the table. It goes up by one for each row |
| `have` | The number of the oldest row the device still has |
| `boot` | A number that changes when it begins to count from 1 again |
| `full` | `true` when it can hold no more. The Object writes at once |
| `spoke` | How many seconds since it last got an answer (by the clock of the device). Used to correct a clock that runs slow |
| `now` | `{"temp": 21.5}`. Values measured now, without number or time. The simplest way to send. They may be lost |
| `state` | How the device is now (State). Only what changed is enough. `null` removes. Up to 4,000 characters in total |
| `events` | What happened. Up to 20. The same `boot` and `id` count once, even if they arrive twice |
| `done` | The numbers of finished Commands, and the results |
| `want` | Only when staying connected. "Give me the next part of the file" (4.8). `{"file": "x…", "from": 0, "size": 1440, "parts": 8}` |
| `from` | Relays only. `{"name of the child": {…a message of the same form…}}`. Up to 50 devices |

### 4.3 What a device receives

```json
{
  "msg": 12, "ack": 42, "kept": 40,
  "time": 1798000000, "every": 60,
  "desired": { "fan": "on" },
  "commands": [{ "id": 3, "name": "open", "args": { "sec": 5 }, "expires": 1798000060 }],
  "show": { "guests": [["Shop 2", 40], ["Shop 3", 25]] }
}
```

| Part | Meaning | When it is there |
|---|---|---|
| `ack` | Heard up to here (number of the row) | When sent with `n` |
| `kept` | **Written** up to here. The device may let go up to here | The same |
| `every`, `desired` | The pace, and all desired states. **A device that got a `desired` different from before and corrected its State sends that State without waiting for its pace** (all three libraries. If it only got the same `desired` again, it does not hurry) | When it connects, when it changes, in the answer to a POST |
| `commands` | Things to do once. They always have a time limit | When given, when it connects, in the answer to a POST |
| `show` | What to put on the screen (chapter 8). `null` stops it | When it changes, when it connects, in the answer to a POST |
| `time` | The clock of the Worker (seconds since 1970) | When it connects, in the answer to a POST |
| `from` | The answers for each child behind a relay | When a relay sent something |
| `part` | Part of a file (4.8). It arrives as a message apart from the answer | When `want` was sent |
| `dropped` | The names of values that did not go in, and why (chapter 5) | When there are any |
| `error`, `retry` | Why it was refused, and how many seconds to wait | When refused |

### 4.4 The agreement that no value is lost

**A device does not let go of a value until `kept` comes.** `ack` means "heard", `kept` means "written into rows". There is time in between because the Object writes the values of connected devices together once an hour (chapter 13).

| What happens | What follows |
|---|---|
| The answer does not arrive, and the device sends the same rows again | The numbers show it. They do not go in twice |
| The Object is suddenly started anew and forgets values it only heard | The number of the next message shows a gap. The Object takes nothing in and answers "heard up to here". The device sends again from there |
| It is more than the device can hold | It throws away the oldest and moves `have` on. The Object does not wait for anything before that |
| The device starts anew and loses its numbers | `boot` changes. It counts from 1 again |

### 4.5 Times

- **Because it sends "how many seconds ago", the clock of the device need not be set.** Even something from days ago goes in at the time it was measured.
- After sleeping, the clock of a device runs slow or fast. `spoke` is compared with the real time the Object saw, and an error of up to about 20% is corrected.
- Values older than 15 minutes, and Events, are only stored. They start no Workflow.
- **The time of a value goes down to the second.** Values within the same second are kept in the order they arrived. Values sent again after a line was cut may come after values of the same second that were sent later (found by running it. Each value goes in once). The order within a second cannot be relied on in the present form.
- **That a Workflow did not start because something was too old stays among the Events** (`too old to start`, with how many seconds old the value was). Otherwise, with devices that store and send later, the reason why "it did not run" would appear nowhere. Only when there is a Workflow watching that value. Once an hour for each device.

### 4.6 Cutting off and refusing

| Closing code of the WebSocket | Meaning | What the device does |
|---|---|---|
| 4000 | Another connected with the same key | If it was not itself connecting again, the same key is in two devices |
| 4001, 4002 | The key changed, the device was removed | It is refused even if it connects again |
| 4003 | It was moved to another place | Connect again to the same address. It then connects to where it moved |
| 4008 | More than 100 messages in 10 seconds | Leave some time, connect again |
| 1009 | One message is too large | Divide it |

- Messages that still arrive after cutting off a device that talks too much are thrown away unread. It stays among the Events once an hour for each device, so that a device running wild does not use up the rows of the free allowance.
- Refusing a POST: 429 for talking too much, 503 when the free allowance is used up. Both have the seconds to wait in `retry`. A wrong key gets 404, the same as any unknown path.
- A message that is only the text `ping` gets `pong` without waking the Object.
- **When being cut off because another connected with the same key (4000) goes on, it stays among the Events** (`same key twice`), so that the screen shows that the same key may be in two devices. Three times within 30 minutes make it stay. Once an hour for each device. The count is handed from the connection that was cut to the one that took its place (it survives sleeping and writes no row). A device with a weak signal that connects again before the old connection is seen to be broken adds to the count, too, so the words of the Event ask, "Is the same key in two devices?"
- **A device cut off with 4000 does not connect again at once** (all three libraries). With the same key in two devices, each new connection cuts off the other, and it goes on and on. After 4000 it leaves a minute (somewhere from 30 to 90 seconds) and doubles that each time it goes on (at most an hour). When a connection that lasted an hour is cut, it begins with a minute again. The device says the reason: "another device has the same key, too".
- **If the key is right but the message is too large, answer 413** (not yet; not decided). At present it is 404, as for a wrong key, and the device cannot tell them apart. Checking before refusing adds one request to the place.

Sometimes Cloudflare refuses before the Worker of HubShip runs. A device leaves some time and tries again even when the refusal has another form. It keeps its values.

The libraries tell them apart by the number of the answer alone (they do not read the content, so that small devices can do the same): **a 429 without seconds to wait** means the allowance is used up. **A 403** means it was not let in. In both cases it leaves an hour. The 429 HubShip itself returns has the seconds to wait (`retry`), and it waits as told. The JavaScript library cannot see the number of a refusal on a line that stays connected (a rule of WebSocket). If the line fails to open three times in a row, it sends one ordinary request and looks at the number.

| Refusal | When | What the device does |
|---|---|---|
| Error 1027 (an answer that is not JSON) | The free allowance of the day at the entrance is used up. **The real one has not been seen yet** (it did not appear even on the day twice the allowance was sent, [check 35](research/check-35-headed-on-account.ja.md), Japanese) | Wait for long, until the allowance comes back (00:00 UTC). Do not try more often than once an hour |
| Error 1010 (403; the body is `error code: 1010`. The real one was seen) | The check for looking like a browser that is always on for the free address (workers.dev) | The device gives a name of its own (`User-Agent: HubShip-<kind>/<version>`. Inside a browser it cannot be changed). It does not send the bare name of a tool. If refused, it leaves an hour |

### 4.7 Joining

POST `{"chip": "<something only this device has>", "name": "…"}` to the address of a joining key, and the answer holds the key of that device.

- If a device with the same `chip` already has a key, **no key is given,** because otherwise just claiming to be it would be enough to take its place. "It asks to come back" stays among the Events, and a person makes a new key.
- In the form that waits for approval, a key is given, but it gets 404 until a person approves.

### 4.8 Receiving files

(There is also a way in the other direction, for a device to send a small file (on trial): send the content as it is to `POST /<key of the device>/file?name=visitor`. Up to 300 KB. It stays as a file of the place, and `visitor` in the State points to the newest. An Event `file` stays. Of the same name, the last 10 are kept.)

What a device should have arrives as a value of `desired` (6.5). The `x…` in `{"image": "x…"}` is the name of the file. It is the device that fetches it.

| Road | How to fetch |
|---|---|
| Staying connected | With `want` it says from where, how many bytes at a time, and how many. That many `part` follow: `{"file": "x…", "from": 0, "of": 100000, "data": "<base64>"}`. Up to 8,000 bytes each, 16 at a time. For a file that is gone, `{"file": "x…", "gone": true}` |
| Visiting | GET `https://<address>/<key>/<name of the file>`. With `Range: bytes=<from here>-` it fetches only the rest |

- If the line is cut, it fetches on from where it had got to.
- Once it has the file, it says the same name in its State (`{"image": "x…"}`). That is how "how many of how many are as they should be" on the screen is decided.
- The name is `x` and the MD5 of the content. **If the content is the same, so is the name.** A device can check for itself that what arrived is not broken, and can work out the name of the program it is running.

## 5. Datasets

- Values go into a Dataset by name (`temp`, `hum` and so on). Even if many devices put values into one, it stays known which device each came from.
- One name, one device, one hour is one row. The row holds a summary (count, lowest, highest, sum) and the single values (6 bytes each). **Only a row with a number that does not fit into 7 digits uses 10 bytes each and keeps up to 12 digits** (on trial. One byte is added in front, so the length of the row is odd, and that tells them apart. The table and rows that were there before stay as they are). The Arduino library usually keeps 7 digits. If you choose its store for long numbers (`HubShipKeepLong`), it sends 12 (run on real hardware. It uses twice the memory for a value).
- **Single values are removed after 90 days; the hourly summaries stay for ever.** The number of days can be changed for each Dataset ("for ever" can be chosen, too).
- Reading: up to 3 days, the single values; beyond that, the hourly summaries. Values not written yet are added. They can be taken out as CSV, too.
- Values are only numbers. Send texts and yes/no as State.
- **A value name can be given a name to show and a unit** (on trial). For each Dataset, `shown: {"temp": {"label": "Temperature", "unit": "°C"}}` in `POST datasets/<ID>` (`null` stops it). It comes back in `shown` of `GET datasets`. The name the device says (`temp`) and the stored values do not change. Units are not converted. For now it appears in two spots on the screen (the overview, the list of values), and not in graphs, texts of Workflows or CSV.
- **Values that did not go in, and why, stay in the answer and among the Events.** In the answer, in the form `"dropped": {"Temp": "not a name", "hum": "not a number"}` (only when there are any. Up to 20). There are four reasons: the name does not follow the rules (`not a name`), it is not a number (`not a number`), it is not a column (`not a list`), it is the 17th or later in a message (`more than 16 names`). `null` means "not measured" and does not count. The values that fit go in as usual. Among the Events (`values dropped`) once an hour for each device.

## 6. Moving things

### 6.1 The target

It is written in the same form everywhere.

| How to write it | Whom |
|---|---|
| `"all"` | All |
| `["shop 2", "screen"]` | The devices that have **all** the tags written (up to 5) |
| `"d…"` | One device |
| `"this"` | Inside a Workflow only. The device that started it |

### 6.2 Two ways to move things

| | Desired state (desired) | Command |
|---|---|---|
| For example | The light is on; what is shown is this picture | Sound the buzzer, open the valve for 5 minutes |
| A device it did not reach | It comes to be so when it next comes | Not done once the time limit (60 seconds if nothing is set, up to 7 days) is over |
| A device that gets the tag later | It comes to be so | Not done |
| What you see | How many of how many are as they should be. Which ones are not yet | For each device, whether it is done and with what result |

- A desired state for a group is one row, however many devices there are.
- "As it should be" compares with the same name in the State the device says. If a device does not answer in its State, it cannot be known.

### 6.3 When they disagree

**What was said last wins.** Whether it was said to one device or to a group does not matter. Two rules soften this.

| Rule | What it is |
|---|---|
| Leave the exceptions (`keep`) | You can say, "All screens to the autumn picture, but leave the ones that were set separately" |
| Right after something was moved by hand, automation gives way | For 15 minutes after a person moved something, a Workflow does not change that item of that device. It sends no Command either. That it gave way stays in the run. Only a Workflow whose start has `person: true` (a button) does not give way (on trial). Even that cannot get past the mark "only by hand" (6.4) |

- Those that had been told something different are returned on the spot when you set it. Nothing changes silently.
- What was said can be taken back. Then what had been said before holds again.

### 6.4 Only by hand

The owner puts a mark on **what must not move by itself,** such as the lock of the front door, the heating or a valve. The mark holds the target (written as in 6.1) and the name of the Command or of the item of the State.

| Who | Moving something that has the mark |
|---|---|
| People (the owner, invited people from "use" up) | Can. The screen asks once more before that |
| Workflow | Cannot. "Only a person may do this, so it was not done" stays in the run. It does it to the others |
| Key of an app | Cannot. If the target is only things with the mark, it is refused (403) |

- It is looked at when something is moved. It works for devices that get the same tag later, too.
- A Workflow that moves only things with the mark cannot be saved.
- Putting the mark on or taking it off does not move anything.
- That a device moves by its own doing cannot be stopped.

### 6.5 Handing out files

Small files, such as pictures and sounds for screens or programs of devices, are put into the place and handed out (up to 4 MB each).

- **Handing out, too, is `desired`.** You say `{"image": "x…"}` to one device, a group or all. It also arrives at devices that get the tag later. It can be taken back. You see how many have it. A Workflow can also change it at a time or on an Event.
- You decide the names of the items (`image`, `program` and so on) together with the device.
- Putting and removing files needs the level "change". Handing out needs "use". Put the mark on what should be only by hand, such as replacing programs (6.4).
- What is still being handed out, or is written in a Workflow, cannot be removed.

**Widening little by little** (`gradually`)

So that something that does not work does not reach all at once, it can be widened: **first one device, then a tenth, then all.** On the screen, this is already chosen when you hand out a program.

- It goes on when every device it reached says in its State that it has it, and then keeps running for 10 minutes.
- It **stops** when one of the devices it reached says "it failed" with an Event `…-failed`, goes silent, or is not in time (an hour plus how long it may be silent). The devices it reached are told again what they had been told before, and people are told.
- If something else is said about the same thing on the way, what was said last wins, and the widening ends. It can also be stopped by hand.
- After it has reached all, it has the same form as if it had been said to all from the start.
- It need not be a file (it can be an interval, a setting and so on). One item at a time. Only people can do it.

**Replacing the program of a device** (ESP32. [HubShipUpdate.h](https://github.com/hubship/hubship-arduino/blob/main/src/HubShipUpdate.h) of the library)

1. The device says the name of the program it is running in its State `program`.
2. When a different one is handed out, it receives it while running, checks that it is not broken, sends what it still has to say, and starts anew with the new one.
3. **The new program is taken for good only once it could talk with the Worker of HubShip.** If it stops before that, or cannot talk for a set time (5 minutes if nothing is set), the device goes back to the earlier program by itself and leaves an Event `program-failed`. It does not try the same one again. Say it once more, and it tries once more.

- Do not hand out under the same item name to devices of different kinds. A device refuses the program of another microcontroller, but it cannot tell the program of another machine with the same microcontroller. Use a different item name for each kind (`pump-program` and so on).

## 7. Workflows

Not a program but **settings:** what starts it (`when`), one; a row of Steps (`steps`); and a row for when it is over (`after`). They can be written out and given to others, and an AI can be asked to write them.

```json
{
  "name": "Greenhouse is hot",
  "when": { "of": ["greenhouse 1"], "point": "temp", "above": 32, "back": 1, "for": "15m", "calm": "5m" },
  "steps": [
    { "desired": { "to": ["greenhouse 1", "fan"], "set": { "fan": "on" } } },
    { "notify": { "text": "{{dataset}}: {{value}}°C" } }
  ],
  "after": [
    { "desired": { "to": ["greenhouse 1", "fan"], "set": { "fan": "off" } } },
    { "notify": { "text": "{{dataset}} is fine again" } }
  ]
}
```

### 7.1 What starts it

| Things that last (begin once, end once) | How to write it |
|---|---|
| A value is beyond a line | `{of or in, point, above or below, back}` |
| The State is like this | `{of, state, is / not / above / below}` |
| A device is silent | `{of, silent: true}` |
| The values of a time span are beyond a line (on trial) | `{of or in, point, over: "1h", how: "sum", above or below}`. `how` is the mean (`mean`, also if left out), the sum (`sum`), how much it rose (`rise`: last minus first) or how far it moved (`spread`: highest minus lowest). `over` is from 1 minute to 1 day, or `"today"` (from midnight by the clock of the place) |

| Things that happen | How to write it |
|---|---|
| An Event of a device | `{of, event}`. With `person: true` it means "a person pressed it", and it does not give way even right after something was moved by hand (on trial. 6.3) |
| A time | `{every: "1h"}`, `{at: "07:30", days: ["mon", …]}` |
| A day of the month (on trial) | `{at: "09:00", dates: [1, 15, "last"]}`. `"last"` is the last day of that month. With 31, only months that have a 31st. It cannot be written together with `days` |
| Sunrise, sunset (on trial) | `{at: "sunset", before: "30m"}`. `sunrise`, too. `before` or `after` moves it by up to 6 hours. The place needs degrees north and east (`where: [35.68, 139.77]` in `POST settings`. Two decimals are kept) |
| By hand (on trial) | `{hand: true}`. A button on the screen, or `POST flows/<ID>/start`, starts it. From the level "use". `data` can be handed over |
| From outside | `{hook: true}`. POST to an address of this Workflow alone (up to 64,000 characters). With an `id`, the same thing counts once. `take` chooses what to keep. `signed` checks who sent it (below) |
| A phone arrived or left | `{hook: "automation" or "owntracks", place, event}`. The position itself is not kept |

**Things that last are decided by how long they last.**

- `for`: it begins when it has lasted this long. Being beyond the line for a moment does not ring.
- `calm`: it ends when it has been calm this long.
- `back`: how far it must return from the line to count as over.
- When many devices put values into the same Dataset, the highest (lowest) value counts. Different Datasets are looked at separately.
- When it ends, runs that were waiting stop, and `after` runs.
- "The values of a time span" are looked at when a value arrives. `rise` and `spread` are looked at for each device, and only those count that have values from before the middle of that time (so that a device just connected does not ring).

**What comes from outside is kept in part. If it is signed, the signature is checked.**

```json
"when": {
  "hook": true,
  "take": { "who": "sender.login", "file": "commits.0.files.1" },
  "signed": { "secret": "github", "header": "X-Hub-Signature-256", "prefix": "sha256=", "as": "hex" }
}
```

- `take`: takes up to 10 things out of nested content. Only these are kept. If it is not written, everything is kept as it is (beyond 1,000 characters, only the short items).
- `signed`: compares the HMAC-SHA256 of the body, made with an entrusted Secret, with the value of the header. If they do not match, it does not start. The outside is told "it arrived", and it stays among the Events once a day.
- If something is signed and has no `id`, the same signature counts once. Even if someone who listened in sends the same again, it does not start. If you build the sending side yourself, put something that changes each time (a time, a number) into the body.

| Sending side | `header` | `prefix` | `as` |
|---|---|---|---|
| GitHub | `X-Hub-Signature-256` | `sha256=` | `hex` |
| LINE | `X-Line-Signature` | none | `base64` |
| Shopify | `X-Shopify-Hmac-Sha256` | none | `base64` |

Services that sign the time as well each write it in their own way. Instead of listing headers, choose them by name: `"signed": { "secret": "shop", "by": "stripe" }`.

| `by` | Whose | The number that tells the same thing |
|---|---|---|
| `stripe` | Stripe | `id` in the body |
| `slack` | Slack. It also answers the check of the address that comes once at the beginning (`url_verification`) | `event_id` in the body |
| `standard` | Whoever sends in the form of [Standard Webhooks](https://www.standardwebhooks.com/) | `webhook-id` in the header |

If the time is off by more than 5 minutes either way, it is refused. It does not start even if someone who listened in sends it later. When the sending side tries again, the time and the signature change, but the number is the same, so it starts once.

### 7.2 Steps

| Step | What it does |
|---|---|
| `notify` | Tells people (chapter 9). With `later`, delivery to phones waits until a time, and those waiting for the same time are put into one (on trial. `"later": "07:00"`). With `to`, it narrows down whose phones it reaches (on trial. `["owner", "<ID of a person>"]`. In the list on the screen of the place, everyone who may look sees it) |
| `desired`, `command` | Moves things (chapter 6) |
| `wait` | Waits. **A time limit (`limit`, up to 7 days) is always needed.** It can also wait until something happens (`until`). You write whether to go on or stop when it happens and when the limit comes |
| `check` | Goes on if the condition is met, stops if not. State, whether something is running, the present value, the time of day (`between`), the answer of a `call` (`answer`), what the start brought with it (`data`. On trial. `{"data": "long", "is": true}`) |
| `branch` | With the same conditions, to one of two rows of Steps |
| `keep` | Puts what came from outside (what the start brought with it, the answer of a `call`) in **as if a device had said it.** `{"as": ID of a device or {"name": "data.dev"}, "values": {"level": "data.level"}, "state": {…}}`. The way to bring values held by a network service or another cloud into a Dataset (on trial) |
| `read` | Reads the mean, the sum, how much it rose or how far it moved in a time span, and adds it to the answers (on trial). `{"of": …, "point": "rain", "over": "1d", "how": "sum", "as": "rain"}`. In later texts and in the body of a `call`, `{{answer.rain}}`; in `check`, `{"answer": "rain", "above": 10}`. Up to 7 days. Three more ways to read were added on trial: `last` (the newest value), `min`, `max` |
| `calc` | Works out one number from several and adds it to the answers (on trial). `{"as": "left", "is": "200 - answer.made"}`. Plus, minus, times, divided by, brackets, numbers, `data.name`, `answer.name`, functions (min, max, abs, round, sqrt, exp, ln, pow, or. `or(answer.was, 0)` means "0 if there is none"). What is written is only read character by character; it is not run as a program. If a part is missing or something is divided by 0, the result is "nothing". Mistakes in the formula are refused when saving |
| `ask` | Asks a person and waits for the answer (on trial). `{"text": "Switch the heating on?", "limit": "30m", "as": "heat", "needs": 1}`. It tells people and waits for `{"run": …, "yes": true}` at `POST flows/<ID>/answer`. The answer becomes `true` (`needs` people said yes), `false` (one said no) or "nothing" (the limit came), and a later `check` or `branch` looks at it. Only people can answer (from the level "use". Keys of programs and AIs are refused). What is being asked is in `GET flows/asked`. It appears on the overview page, too, and can be answered there. Notices on phones also get "Yes" and "No", and can be answered without opening the screen (as the person signed in in that browser. If that fails, the screen opens. In browsers that show no buttons, it is an ordinary notice) |
| `call` | Calls another service. Only hosts the owner allowed, only https. `{{secret.name}}` is put in just before sending (headers and body. On trial also in the address, after the host: `https://hooks.slack.com/services/{{secret.slack_hook}}`. It cannot stand in the host itself. If the host has changed after putting it in, it is not sent). `keep` keeps up to 10 things out of the answer (written like `take`) |

- Up to 30 Steps. `branch` can be nested 3 deep.
- **Parts with an unknown name are refused when saving** (a Workflow can have `name`, `when`, `steps` and `after`. The same goes for the inside of the start, of Steps and of conditions). Otherwise a mistyped part (another word meant as `after`) would stay silently and do nothing (found by running it).
- **The judgement can be left to others.** Call your own program or an AI with `call` and look at the answer with `check` or `branch`. Moving what has the mark (6.4) is still not possible.

```json
{ "call": { "url": "https://judge.example/look", "body": { "temp": "{{value}}" }, "keep": { "ok": "result.ok", "why": "result.reason" } } },
{ "check": { "answer": "ok", "is": false } },
{ "notify": { "text": "{{answer.why}}" } }
```

- Texts can hold `{{value}}`, `{{device}}`, `{{dataset}}`, `{{state.…}}`, `{{data.…}}`, `{{answer.…}}`, `{{name}}` and `{{time}}`. What is not there becomes `?`.

### 7.3 Rules that keep it from breaking

| What happens | Rule |
|---|---|
| The same Event arrives twice | It starts once |
| What it waits for does not come | It ends at the limit. A `wait` without a limit cannot be saved |
| It is too early | What happened before the wait is not kept. But if the State it waits for is so already, it does not wait |
| An old Event (more than 15 minutes ago) | Only stored. It does not start |
| Workflows form a circle | What a Workflow caused has a depth. At 5 it stops |
| Another service does not answer | It tries 3 more times with time in between; if that fails, it stops and tells people. It adds a mark that shows a repeat (`Idempotency-Key`) |
| Masses are sent to an entrance from outside | Up to 500 a day. Whatever arrives, it only answers "it arrived" |
| A device puts `{{secret.…}}` into a text | It is treated as plain text |
| The settings were changed | Runs that were going on stop |

### 7.4 What can be seen

- A run has one line for each Step. **When it did not move, the reason stays, too** ("window is closed: stopped"). For the last 50 runs.
- **Trying it on the past:** before saving, you can see when and how often it would have started in the last week. Nothing is sent. Only the start is looked at. Starts from outside cannot be tried.

## 8. Showing (Boards. Provisional)

Puts several values in order and hands them to the screens of devices.

```json
{ "name": "guests", "of": ["entrance"], "point": "guests", "how": "last", "order": "high", "top": 10, "to": ["screen"] }
```

- A device gets rows of a name and a value (`show` in 4.3). How to draw them is for the device to decide.
- The order: largest first, smallest first, by name. It can also give only one total.
- When a value changes, it is handed out again. At most once every 5 seconds (can be changed).
- **Making a browser the screen as it is** (on trial). `GET /<key of the device>/screen` returns a page that becomes that device. It shows the `show` that arrives in large letters. No signing in is needed (the key is in the address). When returning the page, only the mark of the key is looked at, and the Object is not woken. Each opening uses the entrance 4 times (page, program, style, line). After that it is like any connected device.

## 9. Notices and Events

- **A notice** first stays in the place, then arrives at open screens and registered browsers: those of the owner and of the people invited to that place.
- That a notice failed to arrive stays beside the notice.
- **Invited people can also send a test notice to their own browser.** A test notice arrives only at the browser of whoever pressed: neither at the owner's nor at other invited people's.
- **What concerns the Worker of HubShip itself** is told only to the owner. It looks for itself once a day. Each thing is said once.
  - There is a new version, waiting for approval.
  - The version went back to the earlier one (looked at right after the version changed).
  - The estimate for the free allowance went beyond 80% (it is not said again until it falls below 70%).
  - One place alone has already used 80% of today's free allowance (once a day. How it is counted is in chapter 13).
- **Events** stay for 90 days. What devices said, what the place noticed and what people did are kept apart. **Who moved something** (the owner, an invited person, an app, a Workflow) stays, too.
- Notices: the last 200. Commands: 30 days after their time limit.

## 10. People and keys

### 10.1 People

| Who | How they get in | What they can do |
|---|---|---|
| **Owner** | Passkey. The first one is made with a link that works once, given when installing | Everything |
| **Invited person** | Makes a passkey of their own with an invitation link (once, a week) | Only the places they were invited to. For each place, one of the three levels below |

| Level | What they can do |
|---|---|
| **Look** (see) | Look. Receive notices |
| **Use** (use) | Also desired states and Commands |
| **Change** (edit) | Also add, change and remove devices, Datasets, Workflows and Boards |

- **The way in is being redone** (2026-12-31: one address, no signing in at first, the roles manager and viewer. Chapter 5 of [check 38](research/check-38-fork.ja.md), Japanese). This section still describes the form before that.
- Only the owner can invite. It goes on in this form (settled 2026-12-25). If something does not fit or it has to be widened, it will be looked at again.
- Places a person was not invited to give the same answer as "not there".
- Only for the owner: Workflows that call other services, Workflows that use Secrets, the mark "only by hand", keys of apps, the name, export and removal of a place, settings, Secrets, people.
- After signing in, that browser stays signed in for 30 days. When a passkey is removed, other browsers are signed out at once.
- There are neither passwords nor e-mails. If all passkeys are lost, a new link is made with the Cloudflare account. There is no other way back.
- The screen urges people with only one passkey to make another (it appears under the list of passkeys as long as there is only one, for the owner and for invited people).

### 10.2 Keys of apps

Keys for your own programs. **They are assumed to be taken out,** so what they can do is kept narrow.

- One place only. Only looking (see) or using (use). A limit on how often a day (1,000 if nothing is set).
- Workflows, Events and who did what cannot be seen. Nor can it start a Workflow, answer what people are asked, or stop something being widened.
- For a target with even one device that has the mark "only by hand" (6.4), it cannot take back what was said either (taking back moves the device, too).
- It can be called from a browser on another site, too.
- How it refuses: 400 if the form is wrong, 403 if the level is not enough, 429 beyond the number a day (`retry` has the seconds until it comes back). If the key is right but there is no such path, a 404 in JSON. With a wrong key, a method other than `GET` and `POST`, or a body beyond 8,000 characters, the entrance answers the same 404 as for any unknown path (not JSON).
- The forms of the answers are in chapters 3 and 4 of [Writing a client: the app](guide/client-app.md).
- After something was moved with the key of an app, too, a Workflow leaves that device alone for 15 minutes (everything but a Workflow counts as "by hand". Not decided).
- **The path that reads the place answers even without the `/` after the key.** `/<key>` and `/<key>/` give the same answer.
- **It does not write a row for counting with every call** (on trial). While awake it counts in memory and writes for each 50th of the daily number, after a minute, and when the limit is reached. What could not be written before sleeping is not counted (at most one 50th for each sleep). It does not help with programs that read with time in between (it sleeps after about 10 seconds and writes each time it wakes). Keys with up to 50 a day are written each time.
- **Changes can be listened to while staying connected** (on trial): `wss://…/<key>/live`. When a value, a State or the connection of a device changes, one message arrives for each. Notices and requests do not. When the key is replaced, it is cut off with 4001. Up to 20 lines for a place. Messages leaving the Object are not charged, so it is lighter than reading again and again. What happened while it was cut off does not arrive, so read once first after connecting. The JavaScript and Python libraries have the listening part (it keeps reading and changes in order, notices a dead line, and ends when the key was replaced).
- **Times that look like milliseconds are refused.** When `from` or `to` is too large for seconds (beyond 100 billion), it returns 400 and the reason, "write it in seconds". Otherwise an empty answer would come back and the mistake would go unnoticed.

### 10.3 Entrusted Secrets

- They are kept encrypted, and the key to decrypt them is somewhere else (in the settings of the Worker). Reading one of the two does not give the content.
- Once put in, they are never shown again. They are not in exports either.

### 10.4 The owner's AI

**Everything works without it.** An AI is only one more entrance.

- Make a key of an app as "for an AI" and give the address you get (`/<key>/mcp`) to an AI that talks MCP. One place only. There is a limit for a day, too.
- It sees almost what people see on the screen (Workflows, Events and notices, too). It does not see keys, invited people and Secrets.
- **What it cannot do becomes a request.** They are listed first on the screen, with the reason and the content. When a person says yes, it is done as something that person did.

| What the AI wants to do | With a key for "look" | With a key for "look and move" |
|---|---|---|
| Desired states, Commands | A request | Done at once |
| Moving what has the mark "only by hand" | A request | A request |
| Workflows (add, change, switch on and off), names and tags of devices, Boards, names and days of Datasets | A request | A request |
| Adding, removing, keys, taking marks off, people, Secrets | Not possible. Not even a request | Not possible. Not even a request |

- Content that makes no sense is returned to the AI before people see it.
- People who can "change" can say yes. For Workflows that call other services, only the owner.
- Up to 20 requests can wait for an answer. They run out after 7 days.
- Names and States of devices are also text that came from outside. The AI is told not to read them as instructions. **But that is no promise.** What protects is giving a key only for "look", and the mark "only by hand".

## 11. API

The paths the screen uses are under `/<door of the screen>/api/`. What is inside a place is under `namespaces/<place>/`. With the key of an app they are under `/<key of the app>/` in the same form (only those with ○).

| Path inside a place | What it does | Level | App |
|---|---|---|---|
| `GET` (the place itself) | Time zone, number of devices, tags, amounts | Look | ○ |
| `GET devices`, `devices/<ID>` | Devices. State, Commands, Events, whose word holds | Look | ○ |
| `POST devices`, `devices/<ID>`, `…/key`, `…/approve`, `…/try`, `…/move`, `…/remove` | Add (the key is returned once), change, replace the key, approve, send in place of the device, move to another place (`to`), remove | Change | |
| `GET joining`, `POST joining`, `joining/<ID>/remove` | Joining keys | Look, change | |
| `GET desired`, `POST desired`, `desired/unsay` | Desired states (`to`, `set`, `keep`, `gradually`), taking back | Look, use | ○ (except `gradually`) |
| `GET rollouts`, `rollouts/<ID>/stop` | What is being widened little by little, stopping it | Look, use | |
| `GET commands`, `commands/<number>`, `POST commands` | Commands (`to`, `name`, `args`, `ttl`) | Look, use | ○ |
| `GET guards`, `POST guards`, `guards/remove` | The marks "only by hand" (`to`, `name`) | Look, owner | |
| `GET files`, `files/<name>`, `POST files?name=`, `files/<name>/remove` | Files: list, content, put (send the content as it is), remove | Look, change | |
| `GET progress?to=` | How many of how many are as they should be | Look | ○ |
| `GET datasets`, `datasets/<ID>/points?name=&from=&to=` | Datasets and values. `by=hour` gives summaries by the hour, `by=day&east=<seconds>` by the day (`east` says where a day begins: how many seconds east of UTC) | Look | ○ |
| `GET datasets/<ID>/csv?name=` | CSV | Look | |
| `POST datasets`, `datasets/<ID>`, `…/remove` | Add, name and days to keep (on trial, names and units to show, `shown`), remove (not possible while a device still puts values in) | Change | |
| `POST datasets/<ID>/forget` | Removes the values of one name in a time span (`name`, `from`, `to`. On trial) | Change | |
| `POST datasets/<ID>/adjust` | Multiplies all values of one name in a time span by `times` and adds `add` (on trial. Puts a sensor right that was off. The original values are not kept) | Change | |
| `POST datasets/<ID>/write` | A person writes one value down (`name`, `value`, and if wanted `time`, `note`. On trial). It is a line apart from the values of devices. With `device`, it goes in as a value of that device. No Workflow starts | Change | |
| `GET flows`, `flows/<ID>` | Workflows and runs | Look | |
| `POST flows`, `flows/<ID>`, `…/enable`, `…/cancel`, `…/key`, `…/remove`, `flows/try` | Add, change, switch on and off, stop a run, an address of its own, remove, try on the past | Change | |
| `POST flows/<ID>/start` | Starts a Workflow that is started by hand (on trial) | Use | |
| `GET flows/asked`, `POST flows/<ID>/answer` | What people are asked, answering (`run`, `yes`. On trial. People only) | Look, use | |
| `GET across?name=&hours=` | The summary of one value for this place (on trial) | Look | |
| `POST flows/<ID>/back` | Returns a Workflow to the settings before (on trial). With each change, one earlier version is kept (`before` in `GET flows/<ID>`). When you return, the present settings become "before" (once more, and you are back). The earlier settings are checked like new ones (refused if a device they name is not there) | Change | |
| `GET boards`, `POST boards`, `boards/<ID>`, `…/remove` | Boards | Look, change | ○ looking only |
| `GET events?before=`, `GET notices` | Events, notices | Look | |
| `POST settings` | Time zone (`zone`), degrees north and east (`where`. On trial) | Change | |
| `GET asks`, `asks/<number>/yes`, `…/no` | Requests from an AI, answering | Look, change | |
| `GET apps`, `POST apps`, `apps/<ID>/key`, `…/remove` | Keys of apps (with `ai`, a key for an AI) | Owner | |
| `GET export` | Writes out this place only | Owner | |
| `GET moment`, `GET moments`, `POST moments`, `POST back` | Get the name of the present moment, the list of noted moments, note one (`why`), go back (`moment` or `ago`) (chapter 14. On trial) | Owner | |
| `live` (WebSocket) | Changes arrive at the open screen at once. Over this line the screen can ask only for the list of Datasets and for values (`{"id":1,"sets":true,"read":[{"set":…,"name":…,"from":…,"to":…}]}`). It can ask for nothing else and change nothing | Look | |

For everything (invited people can use only signing in, notices to themselves, the list of places they were invited to, and looking at them side by side):

| Path | What it does |
|---|---|
| `GET state`, `POST signin/…`, `passkey/…`, `signout` | Signing in, signing out, passkeys |
| `GET namespaces`, `POST namespaces`, `namespaces/<place>`, `…/remove` | The list of places, adding (`name`, `zone`. On trial `near`, `within`), the name, removing with everything in it |
| `GET across?name=&hours=` | One value side by side for each place you may enter (on trial. Invited people, too) |
| `GET people`, `POST people`, `people/<ID>`, `…/invite`, `…/remove` | Invite, change how far they reach and the level, make a new invitation, take someone out. On trial, a time limit (`until`: seconds since 1970; `null` removes it): when it is over, the person can enter no place and gets no notices. How far they reach stays, and extending it brings it back. In the list it appears as `ended` |
| `POST settings`, `GET updates` | The version that may be installed, whether security corrections go in by themselves, new versions |
| `GET secrets`, `POST secrets`, `secrets/remove`, `hosts`, `hosts/remove` | Secrets (only the names are returned), allowed hosts |
| `GET push`, `POST push/subscribe`, `push/unsubscribe`, `push/test` | Notices to this browser |
| `GET budget` | An estimate of how much of the free allowance is used a day, and the numbers used today and yesterday. The devices that use most |
| `GET export`, `POST import` | Write out everything, put it back |

## 12. The screen

- Nine tabs for each place: Overview, Devices, Values, Act, Workflows, Show, What happened, This place, Everything ("Everything" is the owner's).
- **One device, a group and all are chosen in the same field.**
- **Graphs are looked at on the screen for looking at values** (below; settled in chapter 2 of [Use cases and range](use-cases.md)). The provisional body still has graphs under "Values" and "Devices" of the screen for managing. That does not agree with the document above. To make it agree, they would be taken out of the screen for managing.
- A graph of values can lay several Datasets over each other. When you look at only one, the time span before it or a year ago can be laid under it faintly on the same time axis.
- What has the mark "only by hand" (6.4) shows the sign of a key, and a window asks before it moves.
- Files are put in under "Act" and handed out by choosing the target in the same field. As a value they appear with their original file name.
- A Workflow can be made from common shapes by filling in fields (the shape that switches with each press was added on trial. Its target is one device). What comes out is exactly the settings of chapter 7. What does not fit a shape is written as JSON.
- Even without a device, you can send in its place from the screen.
- **The screen for looking at values is a separate screen** (`view/` after the address). You sign in with the same passkey, and you can only look. What to show and the time span are chosen there and stay in the address (the document above says that "the screen for deciding what to show comes from the same Worker, too"; a form that decides and keeps it is not there yet). Besides values it can draw the total of a time span, and how much a number that counts up has grown (worked out from the hourly summaries that are kept). After it is opened it asks over the open line, so requests at the entrance do not grow ([the screen for looking at values](research/view-page.ja.md), Japanese. How to open it and how to decide are provisional).
- While it is open, changes appear at once. Japanese and English. It can be used on a phone, too.
- It loads not one file from outside.
- **Handing out the files of the screen in a form that is not counted** (not yet; the form is not decided). Cloudflare does not count files that do not change and were installed with the Worker (static assets), however often they are handed out. At present the Worker returns them as text, and each opening uses the entrance 3–4 times. There are three forms. With the second and the third, "whoever has no key gets no answer but 'not there'" in chapter 6 of [What it should be](vision.md) no longer holds for the files of the screen. To choose one of them, begin by looking again at how the document above says it.

| Form | How often at the entrance | In exchange |
|---|---|---|
| Behind the random path of the door (as now) | 3–4 times each time it is opened | The files of the screen, too, can be had only by someone who knows the door |
| As static assets, at fixed paths | 0 | Anyone who knows the address can get the files of the screen (they hold no secrets). "Every unknown path is the same 'not there'" no longer holds for the files of the screen |
| As static assets, and in addition all paths get a common beginning, with the setting "only paths that begin like this go to the Worker" (on trial. Only when that setting is there) | 0. **Even requests to paths that begin differently do not run the Worker** | As above. In addition, the form of every path changes, and installing needs a step that makes the settings. On the paid plan, masses of requests to random paths do not end up on the bill ([check 31](research/check-31-assets-in-front.ja.md) and [35](research/check-35-headed-on-account.ja.md), Japanese) |

## 13. Sleeping, and the clock

While nothing happens, the Object sleeps, and what is in its memory is gone. Now and then it is suddenly started anew, and its connections are gone, too. So what it remembers is divided into three.

| Where | What | When it is lost |
|---|---|---|
| Memory | Only what can be made again from the two below | With each sleep |
| The attachment of a connection | When that device last talked, values not written yet | With the connection |
| Rows | What changed | Not lost |

- The values of a connected device collect in the attachment of its connection and are written when the hour changes, when there are 240, or when the connection is cut. With one a minute, that is 24 writes a day (as the allowance counts, 96 rows for one value and about 144 for two).
- There is one clock (alarm) for a place. **What to do next is not remembered but worked out each time.**
- **A failure inside the clock does not stop the clock.** Cloudflare tries a failed alarm up to 6 times and, when they are used up, rings no more. Failures inside are caught and stay among the Events (`clock failed`: where, and what. For each place and part once an hour), and the next time is set by itself. The failure of one Workflow does not stop other Workflows or the watch for silence. After a failure, it leaves at least a minute before the next ring (so that something that fails is not tried again and again).
- Once a day it removes what is old.

How the free allowance (100,000 a day) is used is in chapter 2 of the [Material for the design](design-options.ja.md) (Japanese). "Everything" on the screen shows an estimate for the present settings and the numbers used today and yesterday.

**When it is used up, it cannot be used until the allowance comes back (00:00 UTC).** How it behaves in between is not promised. When it is used up, Cloudflare sends an e-mail to the owner of the account.

- The Worker of HubShip counts for itself what was used. No key of Cloudflare is needed. SQLite returns the number of rows written with each write.
- **To rewrite a row that is there already, write it not as a replacement (`INSERT OR REPLACE`) but as an update (`UPDATE`, `ON CONFLICT DO UPDATE`).** In a table whose primary key is not an integer, a replacement counts as 2 rows and an update as 1 ([check 30](research/check-30-rows-and-restore.ja.md), Japanese). The four spots that are written often (the hourly table of values, the notes of the place, what Workflows make of things, what was said) do it that way.
- **No rows are added for counting.** What belongs to a device goes together with rows written anyway (visits) and with the attachment of the connection (messages while connected). Only what belongs to no device (what people do, the clock, Workflows) is collected for a while and written as one row. How often the key of an app was used is added from the row of the key (when it was collected, the part of a program that reads only once a minute was lost each time the place slept).
- So the numbers for each device are known, too. You can find the device that talks too much.
- It does not match Cloudflare's numbers exactly. Requests with a wrong key, files of the screen, looking at the settings for everything, and other things in the same account are not included. How far it is off has not been compared yet.

What is counted, and what is not:

| What | Free allowance | What is done |
|---|---|---|
| Rows written | 100,000 a day | Counted. Also estimated |
| Rows read | 5 million a day | Counted and shown on the screen (on trial). Read each time a graph is opened |
| Size of the storage | 1 GB for a place, 5 GB in total | For each place, tells at 80% of 1 GB (on trial) |
| Time awake | 13,000 GB-seconds a day | Not estimated. An Object that can sleep [is not charged for the wait before it sleeps either](https://developers.cloudflare.com/durable-objects/platform/pricing/). If something that stays connected to the outside, waits with `setTimeout` or uses the ordinary form of WebSocket is added, it will have to be counted |

- The estimate for devices is close to the rows really counted (for a device that comes every 10 minutes, 461 estimated and 480 real; for a connected device, 144 both. With two values. [Check 35](research/check-35-headed-on-account.ja.md), Japanese).
- On a day when nothing happens, 2 rows are written. A Workflow that runs every hour writes about 190 rows a day even if it does nothing. Every minute, it is expected to go beyond 10,000 rows a day.

## 14. Writing out, and putting back

- One JSON for each line. Something cut off halfway or in a wrong order is refused, and nothing of it stays.
- **Everything** can be put back only into an installation with nothing in it yet, so that two histories do not mix. **One place** can be put back at any time, as a new place.
- Files are included.
- Not included: passkeys, all keys, Secrets, where notices go. All of these are tied to the original address.
- After putting back, devices need new keys. Devices that joined with a joining key go back to their earlier entry by themselves with a new joining key.
- What a new version wrote is not put back into an old version.

### Going back to an earlier moment (on trial)

When something was removed or broken by mistake, one place can be taken back to any moment of the last 30 days. Cloudflare keeps this for the storage of each Object, so no export is needed. The owner only. It does not run on your computer, so there it is refused, with the reason.

| What to do | Path |
|---|---|
| Get the name of the present moment, note it | `GET namespaces/<place>/moment`, `POST …/moments` |
| Go back | `{"moment": "<name>"}` or `{"ago": <seconds>}` to `POST namespaces/<place>/back` |

- **To a moment noted by name it goes back as intended. Asked for by time, it points 1–2 minutes before the time asked for.** So note the name of the moment before large operations (putting everything back, removing).
- The answer has the name of the moment just before going back (`undo`). Going back can be undone, too.
- Values that came in and devices that were added after that moment are gone.
- Devices that had moved elsewhere, and those that had come from elsewhere, are compared with the list from before and set to where they are now (their names are in `moved`).
- It takes a little under 6 seconds for a place of about 950 MB, and about 2 seconds for a place with 20,000 small rows ([check 33](research/check-33-core-back-on-account.ja.md) and [35](research/check-35-headed-on-account.ja.md), Japanese).

## 15. Updating

Settled on 2026-12-31 in this form (chapter 6 of [check 38](research/check-38-fork.ja.md), Japanese).

- **The main branch of the repository is the stable version.** Only what is fit to hand out goes into main. People are advised to stay at the newest main.
- **It is deployed straight from the repository.** Fork it and connect the fork to Cloudflare (Workers Builds), or clone it and run `npx wrangler deploy`. What gets deployed is the same either way.
- **Updating is the same operation as installing.** With a fork: "Sync fork" on GitHub, and Cloudflare deploys again. With a clone: `git pull`, then `npx wrangler deploy`.
- The version number is a file in the repository ([version.json](../version.json)). The change that goes into main raises it.
- **The body cannot rewrite itself.** All it can do is read the number on the main branch of the original repository and say "there is a new version".
- There are no packaged releases and no signatures on them. Going back to the version before is done on Cloudflare's screen (the history of deployments), or by deploying an earlier commit with Git.
- The form of the data is only added to. What the version before reads is neither removed nor renamed. Going back works.
- An update does not cut off connected devices.

## 16. How it can be attacked, and how it is protected

| What the attacker has | What they could do | Protection |
|---|---|---|
| Nothing | Send masses to guessed names and use up the requests at the entrance | Names are random. Every unknown path is the same "not there". The Object is not woken. **If the URL is known, sending masses itself cannot be stopped** |
| The door of the screen (URL) | See the screen for signing in. Have questions for signing in made again and again | A passkey is needed to get in. Only the 15 newest questions are remembered |
| The key of one device | Pretend to be that device and send false values. Read what that device is told and the files handed to it | Other devices can be neither seen nor changed. Only files whose name is known can be had. The screen for that device (chapter 8) can be opened. Sending too much is cut off. Replacing the key ends it at once |
| A joining key | Add false devices, up to the number | A number and a time limit. It can be made to wait for approval. It cannot take the place of a device that is there already |
| The key of a relay | Pretend to be the children behind it | Only children behind that relay. Unknown children wait for approval |
| The key of a Workflow | Start that Workflow falsely | That is all it can do. Up to 500 a day. With `signed`, the key alone cannot start it. Make what matters "only by hand" |
| The key of an app | Look at that place, move things | It can be made a key for looking only. A number a day. It cannot add, remove, or do anything with Workflows (look, start). Nor can it move what is "only by hand", or take that back |
| Text the AI is given to read (States of devices, Events) | Trick the AI into moving things | With a key for "look", everything becomes a request. What is "only by hand", and changes of the mechanism, always wait for a person's yes. With a key for "look and move", moving what has no mark **cannot be prevented** |
| An invitation link | Use it first and become that person | Once, a week. If it was used, the real person cannot get in and notices |
| The passkey of an invited person | What that person can do. With "use", hand out files that are there. With "change", replace programs of devices, too | Only the places they were invited to, at the level chosen. Taking them out ends open screens at once, too |
| A page on another site | Make the owner's browser do things for it | Operations from another site are refused. The cookie is not sent from other sites |
| Text a device sends | Run it as a program on the screen. Turn a CSV into formulas of a spreadsheet. Draw out a Secret | The screen shows it as text. The only program that can be loaded is its own. In a CSV it is put into a form that does not become a formula. The way of writing a Secret is broken up |
| Someone who can put files in | Put in a page with a program inside and have the owner open it | Every file is returned in the form that is saved, not opened. It does not run as a page of this address |
| Someone who can change Workflows | Send a Secret elsewhere | Only hosts the owner allowed can be called. Only the owner can make such Workflows |
| Reading what is stored | Secrets, keys | Secrets are encrypted. Of keys there are only hashes |
| Whoever hands it out (whoever can write to the repository) | Hand a bad version to everyone | It is installed only when the owner brings it in (Sync fork, `git pull`). No signature is checked. **If the repository is broken into, it cannot be prevented** |
| The Cloudflare account | Everything | The product cannot protect against it. When installing, people are asked to check that two-step sign-in is on |

- **Install it with the setting that keeps no logs at Cloudflare (Workers Logs)** (not yet; not decided). The key is in the path of the address. If logs are kept, the address stays at Cloudflare for 7 days. Only people who can get into the account see it, but there should not be more things to be treated like a key. What to look at in trouble should be covered by the Events and runs inside the place. If a form that keeps logs is chosen, a way to keep the path out of them is needed.

## 17. Functions that were chosen, and ones that were not

| Function of Cloudflare | What was done | Why |
|---|---|---|
| Workers | Chosen. The entrance | |
| Durable Objects (SQLite) | Chosen. Home and Place | Connections, the clock and the data are in one spot. While it sleeps, no time is charged even if things stay connected |
| D1 | Not chosen | It would be somewhere other than the processing. For now, the inside of the Object of a place is enough |
| Workflows | Not chosen | It took 2–3 seconds to start ([check 03](research/check-03-flow-as-settings.ja.md), Japanese). Inside an Object, you write one row and wait |
| Analytics Engine | Not chosen | Gone after 3 months. It samples when written fast |
| R2 | Not chosen | It has a free allowance but needs signing up. Small files fit into rows of the Object of a place. It will be considered again for large things |
| Access | Not chosen | A way to pay has to be registered before using it. People get into the screen with passkeys |
| Email | Not chosen | It needs a domain of your own. For telling people, notices in the browser are enough |

Parts not in the table above, listed as material for adding them (2026-12-25. None is decided. What each part is, the money, and when to use which is in [Adding parts of Cloudflare](guide/cloudflare-parts.md)).

| Function of Cloudflare | Kind of effort | What it makes possible | How it is done now |
|---|---|---|---|
| Static assets | Standard | Opening the screen does not use the allowance at the entrance | The Worker returns them as text (chapter 12 has three forms). They can also be used to refuse unknown paths without running the Worker |
| Cron Triggers | Standard (5 for an account) | Looking at every place at set times even if none is awake | Not used. The only clock is the one of each place. Nothing sets a stopped clock going again |
| Service bindings | Standard | Putting functions only some people add into a separate Worker | Everything is in one |
| KV | Added inside Cloudflare | The entrance reads without waking the Object (public pages, the list of versions) | Not used |
| Queues | Added inside Cloudflare | Gathering work to send outside. A program outside comes to fetch it | Not used. Retries use the rows and the clock of the place |
| The Rate Limiting binding | Added inside Cloudflare | Thinning out masses before they wake the Object | Not used. Keys whose mark does not match are refused at the entrance. For keys that match, the place counts who talks too much |
| Workers AI | Added inside Cloudflare | Telling what is on a picture that was sent. Leaving a judgement to it without registering with an outside AI | Not used. Judgements are asked for outside with `call` |
| Browser Run | Added inside Cloudflare | Sending a graph as a picture or PDF | Not used |
| Client certificates | Registration or money (a domain of your own) | The key is not in the path of the address | The key is in the path |
| Tunnel | Registration or money | Reaching equipment at home from here | Not used. A relay device is placed inside |
| Containers | Registration or money (paid plan only) | Work that does not fit into a Worker, such as staying connected to an outside MQTT | Not used |

## 18. What does not run yet, and what is on trial

### Not yet (not built. All of them after the form is decided)

| What | Chapter |
|---|---|
| Answering 413 for a message that is too large though the key is right | 4.6 |
| Deciding and keeping what to show on the screen for looking at values | 12 |
| Taking graphs out of the screen for managing (they are still there) | 12 |
| Handing out the files of the screen in a form that is not counted (only the third form runs, on trial) | 12 |
| Installing with the setting that keeps no logs at Cloudflare | 16 |

### On trial (built in a small form and run. Not decided to go in)

| Chapter | What |
|---|---|
| 2 | Looking at places side by side. Choosing the region (nearby, only within the EU) |
| 4.8 | A device sends a small file |
| 5 | Numbers of up to 12 digits. Names and units to show for values |
| 6.3, 7.1 | Events a person caused, such as a button, do not give way (`person`) |
| 7.1 | Starts: values of a time span, days of the month, sunrise and sunset, by hand |
| 7.2 | Steps: `keep`, `read`, `calc`, `ask`. `later` and `to` of `notify`. `data` of `check`. Secrets inside an address |
| 8 | The page that makes a browser the screen of a device |
| 10.2 | Writing the number of uses together. Listening to changes while staying connected |
| 11 | Removing, putting right and writing down values. Returning a Workflow to the settings before. A time limit for invited people |
| 13 | Counting rows read and the size of the storage |
| 14 | Going back to an earlier moment |

What else is missing, seen from the uses, is in chapters 5 and 6 of [Widening the use cases](research/use-case-catalog.ja.md) (Japanese). Everything that is missing is in the [list of gaps](research/gaps.ja.md) (Japanese). Material for adding parts of Cloudflare that are not used is in the second table of chapter 17.

## 19. What the owner is asked to decide

There is no hurry. All of it runs in "the present form" for now.

| What to decide | The present form | Other choices |
|---|---|---|
| What to call "where values are stored" | Dataset | Record, Log, Series, Store |
| How many days single values are kept if nothing is set | 90 days. Summaries for ever | 1 year (comparing finely across seasons). 30 days (saving space) |
| How long automation gives way after something was moved by hand | 15 minutes. One for everything | Choosing it for each place or each Workflow |
| How far "Show" goes | Only putting values in order and handing them out. The device draws | The screen's side also makes the page that is shown |

## 20. The five typical uses, written in these words

The condition for the end of stage 0 (chapter 11 of [Ideas for how to make it](vision-options.ja.md), Japanese). All of them are run by a [test](../test/place.test.mjs).

### Home

- The device with the button says the Event `press`. The Workflow "Lights" starts with `{of: button, event: "press"}`; its Step is `desired`, its target `["light"]`. A light added later goes on, too, if it has the tag.
- At 7 on weekdays, a Command `ir` goes to the device with the remote control. It starts with `{at: "07:00", days: […]}`. Not one value is collected.
- When the State `window` of the device at the window stays `open` for 10 minutes, `notify`. When it closes, once more in `after`.
- The phone arrived at home. It starts with `{hook: "owntracks", place: "home", event: "arrived"}`. With `check`, only from 17:00 to 06:00.

### Farm

- Two thermometers in greenhouse 1 put values into the same Dataset, "Greenhouse 1". When the hotter value has been above 32°C for 15 minutes, a desired state goes to the group of fans. 5 minutes after it fell below 31°C, they stop.
- When a thermometer breaks, a new key replaces it. The Dataset goes on as it is.
- `{of: "all", silent: true}` tells the name of a device that went silent.

### Mountain

- A relay sends what the children behind it have, together, some times a day. Each child is a device with a name and a Dataset of its own.
- Sending the same 6 hours twice does not double them. Values from 20 days ago go in at the time they were measured, and no notice rings.
- The pace of the children is changed from the Worker of HubShip with `every`. It arrives in the answer to the relay.

### Shops

- Devices have the tags "screen" and "shop 2". The screens of all shops are `["screen"]`; those of shop 2 are `["shop 2", "screen"]`.
- Pictures are put into the place as files, and changing them is a desired state. Shops that are not as they should be are known by name. An exception for shop 2 alone can stay with `keep`.
- The number of visitors of each shop is put in order by a Board, largest first, and shown on the screens of all shops.
- The manager of a shop is invited, with "use" for that place only.

### Factory

- Twelve devices join by themselves with one joining key. They get the tag "machine".
- The total of the counts goes to the displays at work with a Board.
- When the State `run` of a machine becomes `false`, the factory's system is called with `call`. If it does not answer, it is tried again. If that fails, people are told.
