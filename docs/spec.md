# Specification (draft)

The specification of the product itself, brought down from the [concept](concept.md) and [Use cases and range](use-cases.md). **A draft.** What is settled is "one Object for one workspace" and what the two documents above call settled. The rest was built in the forms recommended in the [Material for the design](design-options.ja.md) (Japanese). It can be replaced.

- **What goes in is not decided yet.** What is here "turned out to be buildable"; it was not "decided to go in". The [body](../core/) is a provisional one for checking whether it can be built. It is neither the implementation of the product nor a prototype.
- What has no mark runs in the provisional body. **(on trial)** marks what turned out to be missing when the uses and the guides were widened, and was built in a small form and run. **(not yet)** marks what has not been built. Chapter 18 lists both.
- When and how something was checked is not written here. It is in the [list of research notes and checks](research/README.ja.md) (Japanese).
- The words are those of the list of [Terms](guide/words.md). Names inside the provisional body (JSON keys, paths, names of events) are still the earlier ones and are shown in code font.
- **What concerns the ways in and registration (the figure of chapter 1, 3.1, 3.2, 4.7, 10.1, part of chapter 16) was rewritten along the line of 2026-12-31** (the material is [The ways in and registration](research/entry-variations.ja.md), Japanese). In the rewritten parts, **what the specification holds** and **the shape in the provisional body** (numbers, the form of the JSON, the layout of a URL; not the specification, and free to change later) are written apart. **The other chapters are not divided.** Which functions go in is not decided yet, so the whole of each of those chapters is the shape in the provisional body.
- What the owner of the project is asked to decide is in chapter 19.

## How it corresponds to the documents above

Which chapter of this document each word of the documents above was brought down to.

| Document above | Word | Chapter here |
|---|---|---|
| Concept, ch. 1 | Collect | 4, 5, 12 (the Dashboard) |
| | Tell | 7 (thresholds, going offline), 9 |
| | Move by itself | 7 |
| | Move by hand | 6, 12 |
| | Show | 8, 6.5 (handing out pictures) |
| | Manage | 3, 6.5 (handing out settings and programs), 12 |
| Concept, ch. 4 | Before everything: safe | 3.2, 6.4, 10, 16 |
| | 1. It is yours | 10.1, 14 |
| | 2. You can go on using it | 4.4, 4.6, 13, 15 |
| | 3. You can see inside | 7.4, 9 |
| Use cases and range, ch. 2 | One device, a tag and all in the same form | 6.1 |
| | The screen for looking at values is separate from the one for managing | 12 |
| | Runs with the standard alone | 17 (only standard parts were chosen) |
| Use cases and range, ch. 4 | Values belong to "where they are stored" (the Dataset) | 5 |
| What it should be, ch. 3 | Who uses it (the owner of the Cloudflare account, people who use the console, devices) | 3, 10.1 |
| What it should be, ch. 2 | One Object for one workspace | 1, 2, 13 |

**What has no source in the documents above.** These are ideas added here, not brought down from above. To include them, write them into the documents above first.

| What was added | Chapter | The nearest word above |
|---|---|---|
| API keys (reading and moving things from your own programs) | 10.2 | "A program is one of the devices, too" (Use cases and range, 3.2). But here it is an API key, separate from a Device URL. It is not in the table "Who uses it" in chapter 3 of What it should be |
| The admin's AI | 10.4 | None |
| The region where a Workspace is kept (nearby, only within the EU) | 2 | None |
| A person writing down, putting right and removing values | 11 | "The data belongs to the people who use it" (Concept, ch. 4) |

## 1. The whole

```text
 people who use the Console      ─▶ /<Console URL>/…      ─▶ Home ─▶ Place (one for each Workspace)
 device                          ─▶ /<Device URL>         ─▶ Place
 auto-provisioned device         ─▶ /<Provisioning URL>   ─▶ Place
 device that only says its name  ─▶ /<shared URL>/<name>  ─▶ Place   (on trial)
 outside service, phone          ─▶ /<Webhook URL>        ─▶ Place
 your own program                ─▶ /<API key>/…          ─▶ Place
 anything else, HTTP without encryption                   ─▶ always the same "not there" (404)
```

There are two kinds of Object.

| Object | How many | What it holds |
|---|---|---|
| **Place** | One for each Workspace | Devices, values, desired states, Commands, Automations, Boards, Events, notifications, API keys, requests from an AI. Also the one clock of that Workspace |
| **Home** | One for everything | Who may come in, the list of Workspaces, settings, entrusted Secrets, allowed hosts, where notifications go, what happened to the installation itself |

- Devices, values and Automations keep interacting with each other. Inside the same Object, that is just calculation.
- A Place asks Home for only two things: sending notifications to phones and the like, and calling another service with a Secret. Only Home can open Secrets.
- There is not one fixed path (`/api`, `/login` and so on). Every path begins with a long random text.

## 2. Workspaces

- A home, a field, a shop and so on (`namespaces` in the API). `main` is there from the start. An admin adds others (up to 50).
- **Nothing spans Workspaces.** An Automation can point only at devices in the same Workspace. How far people, URLs and keys reach, exporting and removing everything go by Workspace, too.
- Each Workspace has a time zone (such as `Asia/Tokyo`). What runs at a time follows it.
- **One value can be looked at side by side for all Workspaces** (on trial. `GET across?name=guests&hours=24`: for each Workspace, the count, sum, mean, lowest and highest. Up to a week). It asks each Workspace you may enter, so each look uses as many requests as there are Workspaces. An Automation does not span Workspaces (calling the URL of your own Worker with `call` is refused, too).
- The Object of a Workspace comes into being near where it was called from when it was made, and does not move from there. Because an admin makes it in the Console, it is made near that admin. When making it, the region can be chosen (on trial). It cannot be changed later.

| How to choose | How to write it | Rule |
|---|---|---|
| Near this region | `near` (nine regions) | A request, not a promise. South America, Africa and the Middle East were made on another continent ([check 32](research/check-32-where-a-place-lives.ja.md), Japanese) |
| Only within the EU | `within: "eu"` | The ID of the Workspace begins with `e`. From Japan, one round trip takes 285 ms (38 ms for a Workspace nearby). It does not run on your computer, so there it is refused, with the reason ([check 35](research/check-35-headed-on-account.ja.md), Japanese) |

| In one Workspace | Limit |
|---|---|
| Devices | 500 |
| Datasets | 1,000 |
| Automations | 200 |
| Boards, API keys | 50 each |
| Files | 50, up to 4 MB each |

With several shops, there are two ways to divide them.

| How to divide | When it suits |
|---|---|
| Put them into one Workspace and tell them apart by tags ("shop 2") | Moving all shops together, comparing them side by side |
| A Workspace for each shop | Keeping apart who may see which shop |

## 3. Devices

### 3.1 How devices come in

There are four ways for a device to get into the list. The people who use it choose which. **Which entrances are open is decided by the URLs that were issued.** An entrance for which nothing was issued is not there. Closing one stops that entrance.

| Way in | When it suits | What to do |
|---|---|---|
| **Registered one by one** (manual provisioning) | A few devices. Each should be stoppable by itself | Name it and add it in the Console. The Device URL of that device is shown once |
| **The device registers itself** (auto-provisioning) | Many devices. One kind of program is enough | Issue one Provisioning URL. A device sends the ID of its chip there and receives a Device URL of its own (4.7) |
| **Only saying a name** (on trial) | No setting for each device is wanted. No registration beforehand is wanted | Issue one shared URL. A device sends to it with its own name after it. A name that is new gets into the list just by sending (4.7) |
| **Behind a gateway** | Devices that cannot connect to the internet directly | When the device that is the gateway delivers something for a child device whose name is not known, it appears in the list. No values go in until a person approves it |

What is decided when a Provisioning URL or a shared URL is issued.

| What is decided | What it is | Value in the provisional body |
|---|---|---|
| Room | How many devices can come in by that URL | 1 to 500 (default 20) |
| Expiry | With a time limit, or with none | In hours (default 24, up to a year). None is (on trial) |
| Tags to give, the offline timeout | Given as they are to the devices that come in | |
| Approval for each | With it, a device that came in waits for approval, and no values go in until a person approves it | Off by default |
| Whether a device that is listed already may come back by itself (Provisioning URLs only) | With it, what comes saying it is the same device is given a new Device URL (4.7) | (on trial) Off by default |

- A device has a **name, tags** (up to 20), **a Dataset** and an offline timeout.
- Adding it makes one Dataset by itself. Change where values go only when you want to bring many devices into one. It can also be changed for each field.
- **How strict the defaults are, and the upper limits, are not decided.** They are adjusted later. The right column holds provisional values.
- Ways in that were not built: pairing (the device shows a code and a person types it into the Console). A device that does not say who it is (it only sends values) comes to the same, by POST, as several devices using one Device URL.
- What is not held (the reasons are in chapter 3 of [The ways in and registration](research/entry-variations.ja.md), Japanese): taking in devices of an unspecified many. Signing in for the people on the far side of a device. Client certificates (they need a domain of one's own). Taking MQTT, CoAP, TCP or UDP as they are.

### 3.2 URLs

What the specification holds.

- **Every entrance is a URL that was issued.** The Device URL, the Provisioning URL, the shared URL, the Webhook URL, the API key (used in the form of a URL). The secret part is in the path of the URL. It is random text too long to guess (chapter 5 of What it should be).
- **A URL that is not known always gets the same "not there".** If made-up URLs are sent in masses, no Object is woken. Only requests at the entrance are used up.
- **URLs can be stopped one by one.** The others go on working.
- How far one leaked URL reaches is decided by the kind of URL (chapter 16). A Device URL: one device. A shared URL: every device that came in by it.

What is not decided.

- Whether a URL that was issued can be shown again.
- Which is the main form: a URL for each device, or a shared URL and a name. That both can be held was checked (the trials of 3.1).
- How the random part of a URL is written. Cloudflare's logs mask the parts of a URL that look like IDs. A single run of 32 or more hex digits was masked (the wording of the rule, and the live log of a real account). A random run of mixed letters and digits is not masked, depending on what is in it (about 14% at 22 characters; counted). It is hard to change after URLs have been given to devices, so it is looked at when the shape is decided (4.2 of [Methods for each function](research/methods-by-function.ja.md), Japanese).

The shape in the provisional body (not the specification).

```text
https://<Worker hostname>/<workspace>.<ID>.<random text>.<mark>
```

- The first letter of the ID is the kind (`d` for a device, `j` for provisioning and shared, `f` Webhook of an Automation, `a` API key). A device that only says its name puts `/<name>` after it (up to 60 characters).
- The mark is made from a secret only that Worker has. A URL whose mark does not match is refused at the entrance. The mark alone does not let anyone in. The Object of the Workspace holds the hash of the present URL and lets only what matches it pass. The URL itself is not stored; it is shown once, when it is issued.

### 3.3 Replacing, removing

- **Replacing a broken device:** regenerate its Device URL and put the new one into the new device. The name, tags, records and Automations go on as they are. The old URL stops working at once.
- **Moving it to another Workspace:** nothing changes on the side of the device. Its Device URL goes on working. Only a sign, "it is over there now", stays in the earlier Workspace, and the entrance passes requests on to where it moved. You need not fetch a device placed on a mountain or in a factory.
  - What moves with it: the name, tags, reported state, what was set for that device alone, and the marks "manual only" (of marks on a tag, the part for that device moves, too; moving does not make it possible to move it automatically).
  - What stays: the values and Events so far. In the new Workspace they go on in a new Dataset. Values that point to files, and Automations that name that device, do not move either.
  - Only someone with "control and change" in both Workspaces can move it. A gateway, and its child devices, cannot be moved.
  - Removing the earlier Workspace removes the sign, too, so the devices that moved then need new Device URLs.
- **Removing:** the device is gone, but the stored values stay, because the records do not belong to the device.

### 3.4 The reporting interval, and going offline

- The reporting interval (how many seconds apart it reports; `every`, 60 if nothing is set) is **decided by the HubShip Worker.** It is one of the desired states, so it can be changed for one device, a tag or all. The device need not be rewritten.
- The offline timeout is **5 times the reporting interval, at least 10 minutes,** if nothing is set. It can be changed for each device (30 seconds to 30 days). When it is over, "went offline" (`silent`) stays among the Events and can trigger an Automation.
- A cut connection alone does not count as offline, because it often comes back at once.

## 4. Messages with devices

### 4.1 Two kinds of connection

Both use the same Device URL path and the same form. You may change over at any time.

| Kind of connection | How to use it | What it suits |
|---|---|---|
| Persistent connection | WebSocket to `wss://<Worker hostname>/<Device URL path>` | Devices with power. Commands arrive at once |
| Periodic reporting | POST to `https://<Worker hostname>/<Device URL path>` | Devices that sleep on a battery. The answer holds what was waiting |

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
| `rows` | The table of values. `ago` is **how many seconds ago** it was measured. The other columns are values (field names of up to 24 characters beginning with a small letter, up to 16 columns in a message). `null` where nothing was measured |
| `n` | The sequence number of the first row of the table. It goes up by one for each row |
| `have` | The number of the oldest row the device still has |
| `boot` | The boot ID. A number that changes when it begins to count from 1 again |
| `full` | `true` when it can hold no more. The Object persists at once |
| `spoke` | How many seconds since it last got an answer (by the clock of the device). Used to correct a clock that runs slow |
| `now` | `{"temp": 21.5}`. Values measured now, without number or time. The simplest way to send. They may be lost |
| `state` | The reported state of the device. Only what changed is enough. `null` removes. Up to 4,000 characters in total |
| `events` | Events (what happened). Up to 20. The same `boot` and `id` count once, even if they arrive twice |
| `done` | The numbers of finished Commands, and the results |
| `want` | Only on a persistent connection. "Give me the next part of the file" (4.8). `{"file": "x…", "from": 0, "size": 1440, "parts": 8}` |
| `from` | Gateways only. `{"name of the child device": {…a message of the same form…}}`. Up to 50 devices |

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
| `ack` | Acknowledged up to here (number of the row) | When sent with `n` |
| `kept` | **Persisted** up to here. The device may let go up to here | The same |
| `every`, `desired` | The reporting interval, and all desired states. **A device that got a `desired` different from before and corrected its reported state reports that state without waiting for its reporting interval** (all three libraries. If it only got the same `desired` again, it does not hurry) | When it connects, when it changes, in the answer to a POST |
| `commands` | Commands. They always have an expiry | When given, when it connects, in the answer to a POST |
| `show` | What to put on the screen (chapter 8). `null` stops it | When it changes, when it connects, in the answer to a POST |
| `time` | The clock of the Worker (seconds since 1970) | When it connects, in the answer to a POST |
| `from` | The answers for each child device behind a gateway | When a gateway sent something |
| `part` | Part of a file (4.8). It arrives as a message apart from the answer | When `want` was sent |
| `dropped` | The fields of values that did not go in, and why (chapter 5) | When there are any |
| `error`, `retry` | Why it was refused, and how many seconds to wait | When refused |

### 4.4 The agreement that no value is lost

**A device does not let go of a value until `kept` comes.** `ack` means "acknowledged", `kept` means "persisted" (stored in rows). There is time in between because the Object persists the values of devices on a persistent connection together once an hour (chapter 13).

| What happens | What follows |
|---|---|
| The answer does not arrive, and the device sends the same rows again | The numbers show it. They do not go in twice |
| The Object is suddenly started anew and forgets values it had acknowledged but not persisted | The number of the next message shows a gap. The Object takes nothing in and answers "acknowledged up to here". The device sends again from there |
| It is more than the device can hold | It throws away the oldest and moves `have` on. The Object does not wait for anything before that |
| The device starts anew and loses its numbers | The boot ID (`boot`) changes. It counts from 1 again |

### 4.5 Times

- **Because it sends "how many seconds ago", the clock of the device need not be set.** Even something from days ago goes in at the time it was measured.
- After sleeping, the clock of a device runs slow or fast. `spoke` is compared with the real time the Object saw, and an error of up to about 20% is corrected.
- Values older than 15 minutes, and Events, are only stored. They start no Automation.
- **The time of a value goes down to the second.** Values within the same second are kept in the order they arrived. Values sent again after a line was cut may come after values of the same second that were sent later (found by running it. Each value goes in once). The order within a second cannot be relied on in the present form.
- **That an Automation did not start because something was too old stays among the Events** (`too old to start`, with how many seconds old the value was). Otherwise, with devices that store and send later, the reason why "it did not run" would appear nowhere. Only when there is an Automation watching that value. Once an hour for each device.

### 4.6 Cutting off and refusing

| Closing code of the WebSocket | Meaning | What the device does |
|---|---|---|
| 4000 | Another connected with the same Device URL | If it was not itself connecting again, the same Device URL is in two devices |
| 4001, 4002 | The Device URL was regenerated, the device was removed | It is refused even if it connects again |
| 4003 | It was moved to another Workspace | Connect again to the same URL. It then connects to where it moved |
| 4008 | More than 100 messages in 10 seconds | Leave some time, connect again |
| 1009 | One message is too large | Divide it |

- Messages that still arrive after cutting off a device that sends too much are thrown away unread. It stays among the Events once an hour for each device, so that a device running wild does not use up the rows of the free allowance.
- Refusing a POST: 429 for sending too much, 503 when the free allowance is used up. Both have the seconds to wait in `retry`. A wrong Device URL gets 404, the same as any unknown path.
- A message that is only the text `ping` gets `pong` without waking the Object.
- **When being cut off because another connected with the same Device URL (4000) goes on, it stays among the Events** (`same key twice`), so that the Console shows that the same Device URL may be in two devices. Three times within 30 minutes make it stay. Once an hour for each device. The count is handed from the connection that was cut to the one that took its place (it survives sleeping and writes no row). A device with a weak signal that connects again before the old connection is seen to be broken adds to the count, too, so the words of the Event ask, "Is the same URL in two devices?"
- **A device cut off with 4000 does not connect again at once** (all three libraries). With the same Device URL in two devices, each new connection cuts off the other, and it goes on and on. After 4000 it leaves a minute (somewhere from 30 to 90 seconds) and doubles that each time it goes on (at most an hour). When a connection that lasted an hour is cut, it begins with a minute again. The device says the reason: "another device has the same Device URL, too".
- **If the Device URL is right but the message is too large, answer 413** (not yet; not decided). At present it is 404, as for a wrong Device URL, and the device cannot tell them apart. Checking before refusing adds one request to the Workspace.

Sometimes Cloudflare refuses before the HubShip Worker runs. A device leaves some time and tries again even when the refusal has another form. It keeps its values.

The libraries tell them apart by the number of the answer alone (they do not read the content, so that small devices can do the same): **a 429 without seconds to wait** means the allowance is used up. **A 403** means it was not let in. In both cases it leaves an hour. The 429 HubShip itself returns has the seconds to wait (`retry`), and it waits as told. The JavaScript library cannot see the number of a refusal on a persistent connection (a rule of WebSocket). If the line fails to open three times in a row, it sends one ordinary request and looks at the number.

| Refusal | When | What the device does |
|---|---|---|
| Error 1027 (an answer that is not JSON) | The free allowance of the day at the entrance is used up. **The real one has not been seen yet** (it did not appear even on the day twice the allowance was sent, [check 35](research/check-35-headed-on-account.ja.md), Japanese) | Wait for long, until the allowance comes back (00:00 UTC). Do not try more often than once an hour |
| Error 1010 (403; the body is `error code: 1010`. The real one was seen) | The check for looking like a browser that is always on for the free URL (workers.dev) | The device gives a name of its own (`User-Agent: HubShip-<kind>/<version>`. Inside a browser it cannot be changed). It does not send the bare name of a tool. If refused, it leaves an hour |

### 4.7 Auto-provisioning, only saying a name

The form of the JSON and the numbers below are those of the provisional body. What the specification holds is the behaviour in bold.

**Auto-provisioning.** A device sends **something only that device has** (the ID of its chip, for example) to the Provisioning URL, and **receives a Device URL of its own and stores it.** In the provisional body, POST `{"chip": "…", "name": "…"}` and it comes in `key` of the answer.

- If a device with the same `chip` is listed already and has a Device URL, by default **none is given,** because otherwise just claiming to be it would be enough to take its place. "It asks to come back" stays among the Events, and a person regenerates its Device URL.
- A Provisioning URL with "may come back by itself" gives one (on trial). A device that was flashed anew comes back without a person. Its earlier URL stops at once. It stays the same row in the list and takes no room. "Came back by itself" stays among the Events, once a day. It also means that whoever knows the Provisioning URL and the ID of a chip can replace the Device URL of that device.
- In the form that waits for approval, a Device URL is given, but it gets 404 until a person approves.

**Only saying a name** (on trial). The shared URL with a name after it is used like a Device URL, by periodic reporting (POST) or on a persistent connection. What is sent and what is received (4.2, 4.3) is the same.

```text
https://<Worker hostname>/<shared URL>/<name>
wss://<Worker hostname>/<shared URL>/<name>
```

- A name that is new gets into the list as a device of that name. When there is no room left, a new name gets 404. The names that are in go on.
- In the form that waits for approval, a new name gets into the list waiting for approval, and the answer is `{"wait": 60}`. No values go in until it is approved.
- Whoever has the shared URL can send as any name. What a leak reaches is every device that came in by that shared URL.
- A device in the list can be given a Device URL of its own. Then it is the same as a device registered one by one.
- Closing the shared URL means nobody can send by it any more. The values collected and the rows in the list stay.
- Receiving files (4.8) and sending a small file do not work. A device removed from the list gets in again the next time it sends.

### 4.8 Receiving files

(There is also a way in the other direction, for a device to send a small file (on trial): send the content as it is to `POST /<Device URL path>/file?name=visitor`. Up to 300 KB. It stays as a file of the Workspace, and `visitor` in the reported state points to the newest. An Event `file` stays. Of the same name, the last 10 are kept.)

What a device should have arrives as a value of `desired` (6.5). The `x…` in `{"image": "x…"}` is the name of the file. It is the device that fetches it.

| Kind of connection | How to fetch |
|---|---|
| Persistent connection | With `want` it says from where, how many bytes at a time, and how many. That many `part` follow: `{"file": "x…", "from": 0, "of": 100000, "data": "<base64>"}`. Up to 8,000 bytes each, 16 at a time. For a file that is gone, `{"file": "x…", "gone": true}` |
| Periodic reporting | GET `https://<Worker hostname>/<Device URL path>/<name of the file>`. With `Range: bytes=<from here>-` it fetches only the rest |

- If the line is cut, it fetches on from where it had got to.
- Once it has the file, it reports the same name in its reported state (`{"image": "x…"}`). That is how "how many of how many are in sync" in the Console is decided.
- The name is `x` and the MD5 of the content. **If the content is the same, so is the name.** A device can check for itself that what arrived is not broken, and can work out the name of the program it is running.

## 5. Datasets

- Values go into a Dataset by field (`temp`, `hum` and so on). Even if many devices put values into one, it stays known which device each came from.
- One field, one device, one hour is one row. The row holds the hourly aggregate (count, lowest, highest, sum) and the raw data (6 bytes each). **Only a row with a number that does not fit into 7 digits uses 10 bytes each and keeps up to 12 digits** (on trial. One byte is added in front, so the length of the row is odd, and that tells them apart. The table and rows that were there before stay as they are). The Arduino library usually keeps 7 digits. If you choose its store for long numbers (`HubShipKeepLong`), it sends 12 (run on real hardware. It uses twice the memory for a value).
- **Raw data is removed after 90 days; the hourly aggregates stay for ever.** The retention can be changed for each Dataset ("for ever" can be chosen, too).
- Reading: up to 3 days, the raw data; beyond that, the hourly aggregates. Values not persisted yet are added. They can be taken out as CSV, too.
- Values are only numbers. Send texts and yes/no as reported state.
- **A field can be given a name to show and a unit** (on trial). For each Dataset, `shown: {"temp": {"label": "Temperature", "unit": "°C"}}` in `POST datasets/<ID>` (`null` stops it). It comes back in `shown` of `GET datasets`. The name the device sends (`temp`) and the stored values do not change. Units are not converted. For now it appears in two spots in the Console (the overview, the list of values), and not in graphs, texts of Automations or CSV.
- **Values that did not go in, and why, stay in the answer and among the Events.** In the answer, in the form `"dropped": {"Temp": "not a name", "hum": "not a number"}` (only when there are any. Up to 20). There are four reasons: the field name does not follow the rules (`not a name`), it is not a number (`not a number`), it is not a column (`not a list`), it is the 17th or later in a message (`more than 16 names`). `null` means "not measured" and does not count. The values that fit go in as usual. Among the Events (`values dropped`) once an hour for each device.

## 6. Moving things

### 6.1 The target

It is written in the same form everywhere.

| How to write it | Target |
|---|---|
| `"all"` | All |
| `["shop 2", "screen"]` | The devices that have **all** the tags written (up to 5) |
| `"d…"` | One device |
| `"this"` | Inside an Automation only. The device that triggered it |

### 6.2 Two ways to move things

| | Desired state (`desired`) | Command |
|---|---|---|
| For example | The light is on; what is shown is this picture | Sound the buzzer, open the valve for 5 minutes |
| A device it did not reach | It gets in sync when it next comes | Not executed once the expiry (60 seconds if nothing is set, up to 7 days) is over |
| A device that gets the tag later | It gets in sync | Not executed |
| What you see | How many of how many are in sync. Which ones are not yet | For each device, whether it is done and with what result |

- A desired state for a tag is one row, however many devices there are.
- "In sync" compares with the same name in the reported state of the device. If a device does not report its state, it cannot be known.

### 6.3 When they disagree

**What was set last wins.** Whether it was set for one device or for a tag does not matter. Two rules soften this.

| Rule | What it is |
|---|---|
| Keep overrides (`keep`) | You can set, "All screens to the autumn picture, but leave the ones that were set separately" |
| Manual override | For 15 minutes after a person moved something, an Automation does not change that item of that device. It sends no Command either. That it did not stays in the run. Only an Automation whose trigger has `person: true` (a button) is not held back by the manual override (on trial). Even that cannot get past the mark "manual only" (6.4) |

- Targets that had been set to something different are returned on the spot when you set it. Nothing is changed without telling you.
- What was set can be cleared. Then what had been set before applies again.

### 6.4 Manual only

An admin puts a mark on **what must not move by itself,** such as the lock of the front door, the heating or a valve. The mark holds the target (written as in 6.1) and the name of the Command or of the item of the desired state.

| Who | Moving something that has the mark |
|---|---|
| People (an admin, invited people from "control" up) | Can. The Console asks once more before that |
| Automation | Cannot. "Only a person may do this, so it was not done" stays in the run. It does it to the other targets |
| API key | Cannot. If the target is only things with the mark, it is refused (403) |

- It is looked at when something is moved. It works for devices that get the same tag later, too.
- An Automation that moves only things with the mark cannot be saved.
- Putting the mark on or taking it off does not move anything.
- That a device moves by its own doing cannot be stopped.

### 6.5 Handing out files

Small files, such as pictures and sounds for screens or programs of devices, are put into the Workspace and handed out (up to 4 MB each).

- **Handing out, too, is `desired`.** You set `{"image": "x…"}` for one device, a tag or all. It also arrives at devices that get the tag later. It can be cleared. You see how many have it. An Automation can also change it, triggered by a time or an Event.
- You decide the names of the items (`image`, `program` and so on) together with the device.
- Putting and removing files takes "control and change". Handing out takes "control" or more. Put the mark on what should be manual only, such as replacing programs (6.4).
- What is still being handed out, or is written in an Automation, cannot be removed.

**Staged rollout** (`gradually`)

So that something that does not work does not reach all at once, it can be widened: **first one device, then a tenth, then all.** In the Console, this is already chosen when you hand out a program.

- It goes on when every device it reached reports in its reported state that it has it, and then keeps running for 10 minutes.
- It **stops** when one of the devices it reached reports "it failed" with an Event `…-failed`, goes offline, or is not in time (an hour plus the offline timeout). The devices it reached are set again to what had been set before (rolled back), and people are notified.
- If something else is set for the same thing on the way, what was set last wins, and the staged rollout ends. It can also be stopped by hand.
- After it has reached all, it has the same form as if it had been set for all from the start.
- It need not be a file (it can be an interval, a setting and so on). One item at a time. Only people can do it.

**Replacing the program of a device** (ESP32. [HubShipUpdate.h](https://github.com/HubShip/hubship-arduino/blob/main/src/HubShipUpdate.h) of the library)

1. The device reports the name of the program it is running in `program` of its reported state.
2. When a different one is handed out, it receives it while running, checks that it is not broken, sends what it has not sent yet, and starts anew with the new one.
3. **The new program is taken for good only once it could connect to the HubShip Worker.** If it stops before that, or cannot connect for a set time (5 minutes if nothing is set), the device goes back to the earlier program by itself and leaves an Event `program-failed`. It does not try the same one again. Set it once more, and it tries once more.

- Do not hand out under the same item name to devices of different kinds. A device refuses the program of another microcontroller, but it cannot tell the program of another machine with the same microcontroller. Use a different item name for each kind (`pump-program` and so on).

## 7. Automations

Not a program but **settings:** one trigger (`when`); a row of actions (`steps`); and a row of actions on clear (`after`). They can be taken out and given to others, and an AI can be asked to write them.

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

### 7.1 Triggers

| Things that last (begin once, end once) | How to write it |
|---|---|
| A value is beyond a threshold | `{of or in, point, above or below, back}` |
| The reported state is like this | `{of, state, is / not / above / below}` |
| A device is offline | `{of, silent: true}` |
| The values of a time span are beyond a threshold (on trial) | `{of or in, point, over: "1h", how: "sum", above or below}`. `how` is the mean (`mean`, also if left out), the sum (`sum`), how much it rose (`rise`: last minus first) or how far it moved (`spread`: highest minus lowest). `over` is from 1 minute to 1 day, or `"today"` (from midnight in the time zone of the Workspace) |

| Things that happen | How to write it |
|---|---|
| An Event of a device | `{of, event}`. With `person: true` it means "a person pressed it", and it is not held back by the manual override even right after something was moved by hand (on trial. 6.3) |
| A time | `{every: "1h"}`, `{at: "07:30", days: ["mon", …]}` |
| A day of the month (on trial) | `{at: "09:00", dates: [1, 15, "last"]}`. `"last"` is the last day of that month. With 31, only months that have a 31st. It cannot be written together with `days` |
| Sunrise, sunset (on trial) | `{at: "sunset", before: "30m"}`. `sunrise`, too. `before` or `after` moves it by up to 6 hours. The Workspace needs degrees north and east (`where: [35.68, 139.77]` in `POST settings`. Two decimals are kept) |
| By hand (on trial) | `{hand: true}`. A button in the Console, or `POST flows/<ID>/start`, starts it. From "control" up. `data` can be handed over |
| From outside (Webhook) | `{hook: true}`. POST to the Webhook URL of this Automation alone (up to 64,000 characters). With an `id`, the same thing counts once. `take` chooses what to keep. `signed` checks who sent it (below) |
| A phone arrived or left | `{hook: "automation" or "owntracks", place, event}`. The position itself is not kept |

**Things that last are decided by how long they last.**

- `for` (duration): it begins when it has lasted this long. Being beyond the threshold for a moment does not ring.
- `calm` (cooldown): it ends when it has been over this long.
- `back` (hysteresis): how far it must return from the threshold to count as over.
- When many devices put values into the same Dataset, the highest (lowest) value counts. Different Datasets are looked at separately.
- When it ends, runs that were waiting stop, and the actions on clear (`after`) run.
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
| `slack` | Slack. It also answers the check of the URL that comes once at the beginning (`url_verification`) | `event_id` in the body |
| `standard` | Whoever sends in the form of [Standard Webhooks](https://www.standardwebhooks.com/) | `webhook-id` in the header |

If the time is off by more than 5 minutes either way, it is refused. It does not start even if someone who listened in sends it later. When the sending side tries again, the time and the signature change, but the number is the same, so it starts once.

### 7.2 Actions

| Action | What it does |
|---|---|
| `notify` | Notifies people (chapter 9). With `later`, delivery to phones waits until a time, and those waiting for the same time are put into one (on trial. `"later": "07:00"`). With `to`, it narrows down whose phones it reaches (on trial. `["owner", "<ID of a person>"]`. In the list of that Workspace in the Console, everyone who may look sees it) |
| `desired`, `command` | Moves things (chapter 6) |
| `wait` | Waits. **A time limit (`limit`, up to 7 days) is always needed.** It can also wait until something happens (`until`). You write whether to go on or stop when it happens and when the limit comes |
| `check` | Goes on if the condition is met, stops if not. The reported state, whether a device is online, the present value, the time of day (`between`), the answer of a `call` (`answer`), what the trigger brought with it (`data`. On trial. `{"data": "long", "is": true}`) |
| `branch` | With the same conditions, to one of two rows of actions |
| `keep` | Puts what came from outside (what the trigger brought with it, the answer of a `call`) in **as if a device had reported it.** `{"as": ID of a device or {"name": "data.dev"}, "values": {"level": "data.level"}, "state": {…}}`. The way to bring values held by a network service or another cloud into a Dataset (on trial) |
| `read` | Reads the mean, the sum, how much it rose or how far it moved in a time span, and adds it to the answers (on trial). `{"of": …, "point": "rain", "over": "1d", "how": "sum", "as": "rain"}`. In later texts and in the body of a `call`, `{{answer.rain}}`; in `check`, `{"answer": "rain", "above": 10}`. Up to 7 days. Three more ways to read were added on trial: `last` (the newest value), `min`, `max` |
| `calc` | Works out one number from several and adds it to the answers (on trial). `{"as": "left", "is": "200 - answer.made"}`. Plus, minus, times, divided by, brackets, numbers, `data.name`, `answer.name`, functions (min, max, abs, round, sqrt, exp, ln, pow, or. `or(answer.was, 0)` means "0 if there is none"). What is written is only read character by character; it is not run as a program. If a part is missing or something is divided by 0, the result is "nothing". Mistakes in the formula are refused when saving |
| `ask` | Asks a person and waits for the answer (on trial). `{"text": "Switch the heating on?", "limit": "30m", "as": "heat", "needs": 1}`. It notifies people and waits for `{"run": …, "yes": true}` at `POST flows/<ID>/answer`. The answer becomes `true` (`needs` people said yes), `false` (one said no) or "nothing" (the limit came), and a later `check` or `branch` looks at it. Only people can answer (from "control" up. API keys of programs and AIs are refused). What is being asked is in `GET flows/asked`. It appears under "Overview" in the Console, too, and can be answered there. Notifications on phones also get "Yes" and "No", and can be answered without opening the Console (as the person signed in in that browser. If that fails, the Console opens. In browsers that show no buttons, it is an ordinary notification) |
| `call` | Calls another service. Only hosts an admin allowed, only https. A Secret (`{{secret.name}}`) is put in just before sending (headers and body. On trial also in the URL, after the host: `https://hooks.slack.com/services/{{secret.slack_hook}}`. It cannot stand in the host itself. If the host has changed after putting it in, it is not sent). `keep` keeps up to 10 things out of the answer (written like `take`) |

- Up to 30 actions. `branch` can be nested 3 deep.
- **Parts with an unknown name are refused when saving** (an Automation can have `name`, `when`, `steps` and `after`. The same goes for the inside of the trigger, of actions and of conditions). Otherwise a mistyped part (another word meant as `after`) would stay without a word and do nothing (found by running it).
- **The judgement can be left to others.** Call your own program or an AI with `call` and look at the answer with `check` or `branch`. Moving what has the mark "manual only" (6.4) is still not possible.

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
| It is too early | What happened before the wait is not kept. But if the reported state it waits for is so already, it does not wait |
| An old Event (more than 15 minutes ago) | Only stored. It does not start |
| Automations form a circle | What an Automation caused has a depth (the chain depth). At 5 it stops |
| Another service does not answer | It tries 3 more times with time in between; if that fails, it stops and notifies people. It adds a mark that shows a repeat (`Idempotency-Key`) |
| Masses are sent to a Webhook URL | Up to 500 a day. Whatever arrives, it only answers "it arrived" |
| A device puts `{{secret.…}}` into a text | It is treated as plain text |
| The settings were changed | Runs that were going on stop |

### 7.4 What can be seen

- A run has one line for each action. **When it did not move, the reason stays, too** ("window is closed: stopped"). For the last 50 runs.
- **Backtest:** before saving, you can see when and how often it would have triggered in the last week. Nothing is sent. Only the trigger is looked at. Triggers from outside cannot be backtested.

## 8. Showing (Boards. Provisional)

Puts several values in order and hands them to the screens of devices.

```json
{ "name": "guests", "of": ["entrance"], "point": "guests", "how": "last", "order": "high", "top": 10, "to": ["screen"] }
```

- A device gets rows of a name and a value (`show` in 4.3). How to draw them is for the device to decide.
- The order: largest first, smallest first, by name. It can also give only one total.
- When a value changes, it is handed out again. At most once every 5 seconds (can be changed).
- **Making a browser the screen as it is** (on trial). `GET /<Device URL path>/screen` returns a page that becomes that device. It shows the `show` that arrives in large letters. No signing in is needed (the secret is in the URL). When returning the page, only the mark of the URL is looked at, and the Object is not woken. Each opening uses the entrance 4 times (page, program, style, line). After that it is like any device on a persistent connection.

## 9. Notifications and Events

- **A notification** first stays in the Workspace, then arrives at open Consoles and registered browsers: those of admins and of the people invited to that Workspace.
- That a notification failed to arrive stays beside the notification.
- **Invited people can also send a test notification to their own browser.** A test notification arrives only at the browser of whoever pressed: neither at an admin's nor at other invited people's.
- **Of what concerns the HubShip Worker itself,** only admins are notified. It looks for itself once a day. Each thing is said once.
  - A new version is out (chapter 15: the body only says that there is one).
  - The version went back to the earlier one (looked at right after the version changed).
  - The estimate for the free allowance went beyond 80% (it is not said again until it falls below 70%).
  - One Workspace alone has already used 80% of today's free allowance (once a day. How it is counted is in chapter 13).
- **Events** stay for 90 days. What devices reported, what HubShip detected and what people did are kept apart. **Who moved something** (an admin, an invited person, a program, an Automation) stays, too.
- Notifications: the last 200. Commands: 30 days after their expiry.

## 10. People, URLs and keys

### 10.1 People

The form settled on 2026-12-31 (chapter 5 of [check 38](research/check-38-fork.ja.md), Japanese). The scene in mind: the Cloudflare account owner and the people who look after it daily are different people; a few people manage, and a dozen or more only look, at a shop or a small factory.

| Who | How they get in | What they can do |
|---|---|---|
| **Cloudflare account owner** | Signing in at Cloudflare | Deploy, update, return to the first state. Not a role inside the Console |
| **People who use the Console** (no authentication) | The Console URL | Everything. All the same |
| **Admin** (with authentication) | The Console URL and a passkey | Everything. Add and remove people |
| **Viewer** (with authentication) | The same | Not decided (on trial: only the Dashboard) |

- **There is one Console URL.** It holds long random text. Everyone uses the same one. There are no URLs for each person. It can be regenerated from the Console (the earlier URL stops).
- **Opening it for the first time:** opening `/` of the Worker's URL sends you to the Console URL. Once the Console has been opened, `/` is 404.
- **At first there is no authentication.** Whoever knows the Console URL can do everything. People cannot be added.
- **Turning authentication on:** the first admin registers a passkey. From then on, everyone authenticates. With and without authentication are not mixed.
- **Adding a person:** choose a role, and an invite link that works once is shown. The person opens it and registers a passkey of their own.
- The list of people shows name, role and when they last signed in. The last admin cannot be removed.
- **Back to no authentication:** an admin does it, in the Console. All passkeys and the list of people are removed.
- **Nobody can get in, the URL was lost, the URL of the Worker changed:** the Cloudflare account owner adds a Secret named `RESET` to the Worker and opens `/` once. A new Console URL is shown, and all passkeys and the list of people are removed. Devices, values, settings and Device URLs stay. The same value of the Secret never does it a second time.
- A passkey is bound to the URL of the Worker. If the Worker is renamed, the earlier passkeys do not work. Nothing special is built for that; the way back above is what the guide tells.
- For a team, it is covered by practice: the Cloudflare account owner is registered as an admin, too.
- Authentication is passkeys only for now. Passwords are not decided. There are no e-mails.
- After signing in, that browser stays signed in for 30 days.

Not decided.

- **Which roles.** There may be more than two. Which ones is not decided. What a viewer is shown is not decided either.
- **What a person may do in each Workspace** (view, control, control and change). In the earlier form it was given to invited people Workspace by Workspace. It is still in the provisional body, and API keys (10.2) and the AI (10.4) use it now. How it goes together with roles is not decided.
- What the earlier form kept "only for the owner" (Automations that call other services, Secrets, the mark "manual only", API keys, the name, export and removal of a Workspace, settings, people) is the admin's now. It will be divided again when roles are added.

### 10.2 API keys

Keys for your own programs. **They are assumed to be taken out,** so what they can do is kept narrow.

- One Workspace only. Only "view" (`see`) or "control" (`use`). A limit on how often a day (1,000 if nothing is set).
- Automations, Events and who did what cannot be seen. Nor can it start an Automation, answer what people are asked, or stop a staged rollout.
- For a target with even one device that has the mark "manual only" (6.4), it cannot clear what was set either (clearing moves the device, too).
- It can be called from a browser on another site, too.
- How it refuses: 400 if the form is wrong, 403 if what the API key may do is not enough, 429 beyond the number a day (`retry` has the seconds until it comes back). If the API key is right but there is no such path, a 404 in JSON. With a wrong API key, a method other than `GET` and `POST`, or a body beyond 8,000 characters, the entrance answers the same 404 as for any unknown path (not JSON).
- The forms of the answers are in chapters 3 and 4 of [Writing a client: the app](guide/client-app.md).
- After something was moved with an API key, too, the manual override holds: an Automation leaves that device alone for 15 minutes (everything but an Automation counts as done by a person. Not decided).
- **The path that reads the Workspace answers even without the `/` after the API key.** `/<API key>` and `/<API key>/` give the same answer.
- **It does not write a row for counting with every call** (on trial). While awake it counts in memory and writes for each 50th of the daily number, after a minute, and when the limit is reached. What could not be written before sleeping is not counted (at most one 50th for each sleep). It does not help with programs that read with time in between (it sleeps after about 10 seconds and writes each time it wakes). API keys with up to 50 a day are written each time.
- **Changes can be listened to while staying connected** (on trial): `wss://…/<API key>/live`. When a value, a reported state, or whether a device is online changes, one message arrives for each. Notifications and requests do not. When the API key is regenerated, it is cut off with 4001. Up to 20 lines for a Workspace. Messages leaving the Object are not charged, so it is lighter than reading again and again. What happened while it was cut off does not arrive, so read once first after connecting. The JavaScript and Python libraries have the listening part (it keeps reading and changes in order, notices a dead line, and ends when the API key was regenerated).
- **Times that look like milliseconds are refused.** When `from` or `to` is too large for seconds (beyond 100 billion), it returns 400 and the reason, "write it in seconds". Otherwise an empty answer would come back and the mistake would go unnoticed.

### 10.3 Entrusted Secrets

- They are kept encrypted, and the key to decrypt them is somewhere else (in the settings of the Worker). Reading one of the two does not give the content.
- Once put in, they are never shown again. They are not in exports either.

### 10.4 The admin's AI

**Everything works without it.** An AI is only one more entrance.

- Make an API key as "for an AI" and give the URL you get (`/<API key>/mcp`) to an AI that speaks MCP. One Workspace only. There is a limit for a day, too.
- It sees almost what people see in the Console (Automations, Events and notifications, too). It does not see URLs and keys, invited people and Secrets.
- **What it cannot do becomes a request.** They are listed first in the Console, with the reason and the content. When a person says yes, it is done as something that person did.

| What the AI wants to do | With an API key for "view" | With an API key for "control" |
|---|---|---|
| Desired states, Commands | A request | Done at once |
| Moving what has the mark "manual only" | A request | A request |
| Automations (add, change, switch on and off), names and tags of devices, Boards, names and retention of Datasets | A request | A request |
| Adding, removing, URLs and keys, taking marks off, people, Secrets | Not possible. Not even a request | Not possible. Not even a request |

- Content that makes no sense is returned to the AI before people see it.
- People with "control and change" can say yes. For Automations that call other services, only an admin.
- Up to 20 requests can wait for an answer. They run out after 7 days.
- Names and reported states of devices are also text that came from outside. The AI is told not to read them as instructions. **But that is no promise.** What protects is giving an API key only for "view", and the mark "manual only".

## 11. API

The paths the Console uses are under `/<Console URL path>/api/`. What is inside a Workspace is under `namespaces/<workspace>/`. With an API key they are under `/<API key>/` in the same form (only those with ○).

| Path inside a Workspace | What it does | Needs | API key |
|---|---|---|---|
| `GET` (the Workspace itself) | Time zone, number of devices, tags, amounts | View | ○ |
| `GET devices`, `devices/<ID>` | Devices. Reported state, Commands, Events, whose setting applies | View | ○ |
| `POST devices`, `devices/<ID>`, `…/key`, `…/approve`, `…/try`, `…/move`, `…/remove` | Add (the Device URL is returned once), change, regenerate the Device URL, approve, simulate the device, move to another Workspace (`to`), remove | Control and change | |
| `GET joining`, `POST joining`, `joining/<ID>/remove` | Provisioning URLs | View; control and change | |
| `GET desired`, `POST desired`, `desired/unsay` | Desired states (`to`, `set`, `keep`, `gradually`), clearing | View; control | ○ (except `gradually`) |
| `GET rollouts`, `rollouts/<ID>/stop` | Staged rollouts, stopping one | View; control | |
| `GET commands`, `commands/<number>`, `POST commands` | Commands (`to`, `name`, `args`, `ttl`) | View; control | ○ |
| `GET guards`, `POST guards`, `guards/remove` | The marks "manual only" (`to`, `name`) | View; admin | |
| `GET files`, `files/<name>`, `POST files?name=`, `files/<name>/remove` | Files: list, content, put (send the content as it is), remove | View; control and change | |
| `GET progress?to=` | How many of how many are in sync | View | ○ |
| `GET datasets`, `datasets/<ID>/points?name=&from=&to=` | Datasets and values. `by=hour` gives aggregates by the hour, `by=day&east=<seconds>` by the day (`east` says where a day begins: how many seconds east of UTC) | View | ○ |
| `GET datasets/<ID>/csv?name=` | CSV | View | |
| `POST datasets`, `datasets/<ID>`, `…/remove` | Add, name and retention (on trial, names and units to show for fields, `shown`), remove (not possible while a device still puts values in) | Control and change | |
| `POST datasets/<ID>/forget` | Removes the values of one field in a time span (`name`, `from`, `to`. On trial) | Control and change | |
| `POST datasets/<ID>/adjust` | Multiplies all values of one field in a time span by `times` and adds `add` (on trial. Puts a sensor right that was off. The original values are not kept) | Control and change | |
| `POST datasets/<ID>/write` | A person writes one value down (`name`, `value`, and if wanted `time`, `note`. On trial). It is a line apart from the values of devices. With `device`, it goes in as a value of that device. No Automation starts | Control and change | |
| `GET flows`, `flows/<ID>` | Automations and runs | View | |
| `POST flows`, `flows/<ID>`, `…/enable`, `…/cancel`, `…/key`, `…/remove`, `flows/try` | Add, change, switch on and off, stop a run, the Webhook URL, remove, backtest | Control and change | |
| `POST flows/<ID>/start` | Starts an Automation that is started by hand (on trial) | Control | |
| `GET flows/asked`, `POST flows/<ID>/answer` | What people are asked, answering (`run`, `yes`. On trial. People only) | View; control | |
| `GET across?name=&hours=` | The aggregate of one value for this Workspace (on trial) | View | |
| `POST flows/<ID>/back` | Returns an Automation to the settings before (on trial). With each change, the settings before are kept, one set only (`before` in `GET flows/<ID>`). When you return, the present settings become "before" (once more, and you are back). The earlier settings are checked like new ones (refused if a device they name is not there) | Control and change | |
| `GET boards`, `POST boards`, `boards/<ID>`, `…/remove` | Boards | View; control and change | ○ viewing only |
| `GET events?before=`, `GET notices` | Events, notifications | View | |
| `POST settings` | Time zone (`zone`), degrees north and east (`where`. On trial) | Control and change | |
| `GET asks`, `asks/<number>/yes`, `…/no` | Requests from an AI, answering | View; control and change | |
| `GET apps`, `POST apps`, `apps/<ID>/key`, `…/remove` | API keys (with `ai`, an API key for an AI) | Admin | |
| `GET export` | Exports this Workspace only | Admin | |
| `GET moment`, `GET moments`, `POST moments`, `POST back` | Get the name of the present moment, the list of noted moments, note one (`why`), go back (`moment` or `ago`) (chapter 14. On trial) | Admin | |
| `live` (WebSocket) | Changes arrive at open pages (the Console, the Dashboard) at once. Over this line a page can ask only for the list of Datasets and for values (`{"id":1,"sets":true,"read":[{"set":…,"name":…,"from":…,"to":…}]}`). It can ask for nothing else and change nothing | View | |

For everything (invited people can use only signing in, notifications to themselves, the list of Workspaces they were invited to, and looking at them side by side):

| Path | What it does |
|---|---|
| `GET state`, `POST signin/…`, `passkey/…`, `signout` | Signing in, signing out, passkeys |
| `GET namespaces`, `POST namespaces`, `namespaces/<workspace>`, `…/remove` | The list of Workspaces, adding (`name`, `zone`. On trial `near`, `within`), the name, removing with everything in it |
| `GET across?name=&hours=` | One value side by side for each Workspace you may enter (on trial. Invited people, too) |
| `GET people`, `POST people`, `people/<ID>`, `…/invite`, `…/remove` | Invite, change how far they reach and what they may do, make a new invite link, take someone out. On trial, a time limit (`until`: seconds since 1970; `null` removes it): when it is over, the person can enter no Workspace and gets no notifications. How far they reach stays, and extending it brings it back. In the list it appears as `ended` |
| `GET updates` | Whether the main branch of the original repository has a newer version (chapter 15) |
| `GET secrets`, `POST secrets`, `secrets/remove`, `hosts`, `hosts/remove` | Secrets (only the names are returned), allowed hosts |
| `GET push`, `POST push/subscribe`, `push/unsubscribe`, `push/test` | Notifications to this browser |
| `GET budget` | An estimate of how much of the free allowance is used a day, and the numbers used today and yesterday. The devices that use most |
| `GET export`, `POST import` | Export everything, restore it |

## 12. The Console and the Dashboard

- The Console has nine tabs for each Workspace: Overview, Devices, Values, Act, Automations, Show, Events, This Workspace, Settings ("Settings" is the admin's).
- **One device, a tag and all are chosen in the same field.**
- **Graphs are looked at on the Dashboard** (below; settled in chapter 2 of [Use cases and range](use-cases.md)). The provisional body still has graphs under "Values" and "Devices" of the Console. That does not agree with the document above. To make it agree, they would be taken out of the Console.
- A graph of values can lay several Datasets over each other. When you look at only one, the time span before it or a year ago can be laid under it faintly on the same time axis.
- What has the mark "manual only" (6.4) brings up a window that asks before it moves.
- Files are put in under "Act" and handed out by choosing the target in the same field. As a value they appear with their original file name.
- An Automation can be made from common shapes by filling in fields (the shape that switches with each press was added on trial. Its target is one device). What comes out is exactly the settings of chapter 7. What does not fit a shape is written as JSON.
- Even without a device, you can send from the Console what it would send ("Simulate the device").
- **The Dashboard is a separate page** (`view/` after the Console URL). You sign in with the same passkey, and you can only look. What to show and the time span are chosen there and stay in the URL (the document above says that "the screen for deciding what to show comes from the same Worker, too"; a form that decides and keeps it is not there yet). Besides values it can draw the total of a time span, and how much a number that counts up has grown (worked out from the hourly aggregates that are kept). After it is opened it asks over the open line, so requests at the entrance do not grow ([the screen for looking at values](research/view-page.ja.md), Japanese. How to open it and how to decide are provisional).
- While it is open, changes appear at once. Japanese and English. It can be used on a phone, too.
- It loads not one file from outside.
- **Handing out the files of the Console in a form that is not counted** (not yet; the form is not decided). Cloudflare does not count files that do not change and were deployed with the Worker (static assets), however often they are handed out. At present the Worker returns them as text, and each opening uses the entrance 3–4 times. There are three forms. With the second and the third, "whoever does not have a right URL gets no answer but 'not there'" in chapter 6 of [What it should be](vision.md) no longer holds for the files of the Console. To choose one of them, begin by looking again at how the document above says it.

| Form | How often at the entrance | In exchange |
|---|---|---|
| Behind the random path of the Console URL (as now) | 3–4 times each time it is opened | The files of the Console, too, can be had only by someone who knows the Console URL |
| As static assets, at fixed paths | 0 | Anyone who knows the URL can get the files of the Console (they hold no secrets). "Every unknown path is the same 'not there'" no longer holds for the files of the Console |
| As static assets, and in addition all paths get a common beginning, with the setting "only paths that begin like this go to the Worker" (on trial. Only when that setting is there) | 0. **Even requests to paths that begin differently do not run the Worker** | As above. In addition, the form of every path changes, and deploying needs a step that makes the settings. On the paid plan, masses of requests to random paths do not end up on the bill ([check 31](research/check-31-assets-in-front.ja.md) and [35](research/check-35-headed-on-account.ja.md), Japanese) |

## 13. Sleeping, and the clock

While nothing happens, the Object sleeps, and what is in its memory is gone. Now and then it is suddenly started anew, and its connections are gone, too. So what it remembers is divided into three.

| Where | What | When it is lost |
|---|---|---|
| Memory | Only what can be made again from the two below | With each sleep |
| The attachment of a connection | When that device was last seen, values not persisted yet | With the connection |
| Rows | What changed | Not lost |

- The values of a device on a persistent connection collect in the attachment of its connection and are persisted when the hour changes, when there are 240, or when the connection is cut. With one a minute, that is 24 writes a day (as the allowance counts, 96 rows for one value and about 144 for two).
- There is one clock (alarm) for a Workspace. **What to do next is not remembered but worked out each time.**
- **A failure inside the clock does not stop the clock.** Cloudflare tries a failed alarm up to 6 times and, when they are used up, rings no more. Failures inside are caught and stay among the Events (`clock failed`: where, and what. For each Workspace and part once an hour), and the next time is set by itself. The failure of one Automation does not stop other Automations or the watch for devices going offline. After a failure, it leaves at least a minute before the next ring (so that something that fails is not tried again and again).
- Once a day it removes what is old.

How the free allowance (100,000 a day) is used is in chapter 2 of the [Material for the design](design-options.ja.md) (Japanese). "Settings" in the Console shows an estimate for the present settings and the numbers used today and yesterday.

**When it is used up, it cannot be used until the allowance comes back (00:00 UTC).** How it behaves in between is not promised. When it is used up, Cloudflare sends an e-mail to the Cloudflare account owner.

- The HubShip Worker counts for itself what was used. No Cloudflare API token is needed. SQLite returns the number of rows written with each write.
- **To rewrite a row that is there already, write it not as a replacement (`INSERT OR REPLACE`) but as an update (`UPDATE`, `ON CONFLICT DO UPDATE`).** In a table whose primary key is not an integer, a replacement counts as 2 rows and an update as 1 ([check 30](research/check-30-rows-and-restore.ja.md), Japanese). The four spots that are written often (the hourly table of values, the notes of the Workspace, what Automations make of things, what was set) do it that way.
- **No rows are added for counting.** What belongs to a device goes together with rows written anyway (visits) and with the attachment of the connection (messages on a persistent connection). Only what belongs to no device (what people do, the clock, Automations) is collected for a while and written as one row. How often an API key was used is added from the row of the API key (when it was collected, the part of a program that reads only once a minute was lost each time the Object of the Workspace slept).
- So the numbers for each device are known, too. You can find the device that sends too much.
- It does not match Cloudflare's numbers exactly. Requests with a URL or key that does not match, files of the Console, looking at "Settings", and other things in the same account are not included. How far it is off has not been compared yet.

What is counted, and what is not:

| What | Free allowance | What is done |
|---|---|---|
| Rows written | 100,000 a day | Counted. Also estimated |
| Rows read | 5 million a day | Counted and shown in the Console (on trial). Read each time a graph is opened |
| Size of the storage | 1 GB for a Workspace, 5 GB in total | For each Workspace, notifies at 80% of 1 GB (on trial) |
| Time awake | 13,000 GB-seconds a day | Not estimated. An Object that can sleep [is not charged for the wait before it sleeps either](https://developers.cloudflare.com/durable-objects/platform/pricing/). If something that stays connected to the outside, waits with `setTimeout` or uses the ordinary form of WebSocket is added, it will have to be counted |

- The estimate for devices is close to the rows really counted (for a device that comes every 10 minutes, 461 estimated and 480 real; for a device on a persistent connection, 144 both. With two values. [Check 35](research/check-35-headed-on-account.ja.md), Japanese).
- On a day when nothing happens, 2 rows are written. An Automation that runs every hour writes about 190 rows a day even if it does nothing. Every minute, it is expected to go beyond 10,000 rows a day.

## 14. Export and restore

- One JSON for each line. Something cut off halfway or in a wrong order is refused, and nothing of it stays.
- **Everything** can be restored only into an installation with nothing in it yet, so that two histories do not mix. **One Workspace** can be restored at any time, as a new Workspace.
- Files are included.
- Not included: passkeys, all URLs and keys, Secrets, where notifications go. All of these are tied to the original URL of the Worker.
- After restoring, devices need new Device URLs. Devices that were auto-provisioned go back to their earlier entry by themselves with a new Provisioning URL.
- What a new version wrote is not restored into an old version.

### Going back to an earlier moment (on trial)

When something was removed or broken by mistake, one Workspace can be taken back to any moment of the last 30 days. Cloudflare keeps this for the storage of each Object, so no export is needed. Admins only. It does not run on your computer, so there it is refused, with the reason.

| What to do | Path |
|---|---|
| Get the name of the present moment, note it | `GET namespaces/<workspace>/moment`, `POST …/moments` |
| Go back | `{"moment": "<name>"}` or `{"ago": <seconds>}` to `POST namespaces/<workspace>/back` |

- **To a moment noted by name it goes back as intended. Asked for by time, it points 1–2 minutes before the time asked for.** So note the name of the moment before large operations (restoring everything, removing).
- The answer has the name of the moment just before going back (`undo`). Going back can be undone, too.
- Values that came in and devices that were added after that moment are gone.
- Devices that had moved elsewhere, and those that had come from elsewhere, are compared with the list from before and set to where they are now (their names are in `moved`).
- It takes a little under 6 seconds for a Workspace of about 950 MB, and about 2 seconds for a Workspace with 20,000 small rows ([check 33](research/check-33-core-back-on-account.ja.md) and [35](research/check-35-headed-on-account.ja.md), Japanese).

## 15. Updating

Settled on 2026-12-31 in this form (chapter 6 of [check 38](research/check-38-fork.ja.md), Japanese).

- **The main branch of the repository is the stable version.** Only what is fit to hand out goes into main. People are advised to stay at the newest main.
- **It is deployed straight from the repository.** Fork it and connect the fork to Cloudflare (Workers Builds), or clone it and run `npx wrangler deploy`. What gets deployed is the same either way.
- **Updating is the same operation as deploying.** With a fork: "Sync fork" on GitHub, and Cloudflare deploys again. With a clone: `git pull`, then `npx wrangler deploy`.
- The version number is a file in the repository ([version.json](../version.json)). The change that goes into main raises it.
- **The body cannot rewrite itself.** All it can do is read the number on the main branch of the original repository and say "there is a new version".
- There are no packaged releases and no signatures on them. Rolling back to the version before is done in Cloudflare's dashboard (the history of deployments), or by deploying an earlier commit with Git.
- The form of the data is only added to. What the version before reads is neither removed nor renamed. Rolling back works.
- An update does not cut off connected devices.

## 16. How it is made safe, and how far each kind of URL reaches

Safety comes from how it is built.

- **What it runs on belongs to Cloudflare.** Cloudflare repairs the runtime, the encryption of the connection and the storage. HubShip is responsible only for the program inside the Worker. No outside libraries are taken in.
- **The only way in is a URL with a random part.** There is no fixed path. Every unknown path is the same "not there".
- **For each kind of URL and key, how far it reaches is set** (the second table below). When it is regenerated, the old one stops at once.
- **The Console and the page for looking at values are under the same URL, and authentication with passkeys can be added.** The screen of a device (chapter 8) and a page opened with an API key (a trial) open with the URL alone.
- **The body does not rewrite itself.** The version that was deployed keeps running as it is (chapter 15).

**"Refused" and "does not reach" are different things.** A request ends at one of three stages.

| Stage | What is refused | How far it has come | What is counted |
|---|---|---|---|
| 1. Before Cloudflare lets it in | After the free allowance is used up. What the protection of Cloudflare stopped | The Worker does not run | — |
| 2. The entrance (the Worker) | Not HTTPS. The form of the URL is wrong. The mark in the URL is wrong. The Console URL is wrong | As far as the Worker. The body is not read. **It does not reach the Object of a Workspace** (not woken, nothing read, nothing written, nothing among the Events) | One request to the Worker |
| 3. The Object of the Workspace | The mark is right but it is not the URL of this moment (regenerated, removed). Too many requests, the number for a day, the number of devices, not enough of "what it may do" | As far as the Object of the Workspace | One request to the Worker, one request to the Object, the rows read |

- Stages 2 and 3 were counted on a local machine ([test/flood.test.mjs](../test/flood.test.mjs)). A made-up URL 200 times: 0 requests to the Object, 0 rows written. A Provisioning URL whose number of devices is full, 200 times: one request to the Object each, 0 rows written. A Device URL past its number for a day: 0 rows written, too.
- **What is refused at the entrance is still counted as a request to the Worker.** How it is built protects what is inside and the allowance of the Workspaces. It does not protect the allowance at the entrance (the first row of the table below).
- When it is deployed straight from the repository (chapter 15), one Object for the whole installation holds the secret that the URLs are made from. This Object is woken once each time the Worker starts, and at most once in ten seconds for a wrong Console URL of the right form. Until the Console has been opened for the first time, `/` wakes it, too. The Object of a Workspace is woken in none of these cases.

How far each kind of URL reaches:

| What someone has | What they can do | The range, and how to stop it |
|---|---|---|
| Nothing | Send masses to guessed names and use up the requests at the entrance | Names are random. Every unknown path is the same "not there". The Object is not woken. **If the URL is known, sending masses itself cannot be stopped** |
| The Console URL (while there is no authentication) | Everything | The URL is long random text. If it leaks, regenerate it from the Console. With authentication on, the URL alone does not let anyone in. **Going without authentication is the choice of the people who use it** |
| The Console URL (with authentication) | See the page for signing in. Have questions for signing in made again and again | A passkey is needed to get in. Only the 15 newest questions are remembered |
| One Device URL | Pretend to be that device and send false values. Read the desired state and the Commands for that device and the files handed to it | Other devices can be neither seen nor changed. Only files whose name is known can be had. The screen for that device (chapter 8) can be opened. Sending too much is cut off. Regenerating the Device URL ends it at once |
| A Provisioning URL | Add false devices, as far as there is room. With "may come back by itself", replace the URL of a device whose chip ID is known | Room and expiry. Approval for each can be asked. By default it cannot take the place of a device that is there already. No expiry and "may come back by itself" are the choice of the people who use it |
| A shared URL (only saying a name; on trial) | Pretend to be any device that came in by that URL. Add new names, as far as there is room | Only the devices that came in by that shared URL. Room. Approval for each can be asked. Closing it ends it at once. **It is not "one leak does not spread". The choice is with the people who use it** |
| The Device URL of a gateway | Pretend to be the child devices behind it | Only child devices behind that gateway. Unknown child devices wait for approval |
| A Webhook URL | Trigger that Automation falsely | That is all it can do. Up to 500 a day. With `signed`, the URL alone cannot trigger it. Make what matters "manual only" |
| An API key | View that Workspace, move things | It can be made an API key for "view" only. A number a day. It cannot add, remove, or do anything with Automations (view, start). Nor can it move what is "manual only", or clear that |
| Text the AI is given to read (reported states of devices, Events) | Trick the AI into moving things | With an API key for "view", everything becomes a request. What is "manual only", and changes of the mechanism, always wait for a person's yes. With an API key for "control", moving what has no mark **cannot be prevented** |
| The invite link for adding a person | Use it first and become that person | Once, a week. If it was used, the real person cannot get in and notices |
| The passkey of an admin or a viewer | What that role can do. An admin: everything | Only what the role covers. When the person is removed, Consoles that are open end at once, too |
| A page on another site | Make an admin's browser do things for it | Operations from another site are refused. The cookie is not sent from other sites |
| Text a device sends | Run it as a program in the Console. Turn a CSV into formulas of a spreadsheet. Draw out a Secret | The Console shows it as text. The only program that can be loaded is its own. In a CSV it is put into a form that does not become a formula. The way of writing a Secret is broken up |
| Someone who can put files in | Put in a page with a program inside and have an admin open it | Every file is returned in the form that is saved, not opened. It does not run as a page of the Worker's URL |
| Someone who can change Automations | Send a Secret elsewhere | Only hosts an admin allowed can be called. Only an admin can make such Automations |
| Reading what is stored | Secrets, URLs and keys | Secrets are encrypted. Of URLs and keys there are only hashes |
| Whoever hands it out (whoever can write to the repository) | Hand a bad version to everyone | It is deployed only when the Cloudflare account owner brings it in (Sync fork, `git pull`). No signature is checked. **If the repository is broken into, it cannot be prevented** |
| The Cloudflare account | Everything | The product cannot protect against it. When deploying, people are asked to check that two-step sign-in is on |

- **Deploy it with the setting that keeps no logs at Cloudflare (Workers Logs)** (on trial: in the trial repository, switching them off in the settings was seen to work, [check 39](research/check-39-base-path-at-deploy.ja.md), Japanese; it is not yet in the settings of the body). The secret is in the path of the URL. If logs are kept, the URL stays at Cloudflare for 7 days. Only people who can get into the account see it, but there should not be more things to be treated like a secret URL. What to look at in trouble should be covered by the Events and runs inside the Workspace. If a form that keeps logs is chosen, a way to keep the path out of them is needed. In the live log of a real account, the random part of the Console URL and the last part of a Device URL were masked, and the first parts and the value of a query came out as they were. Run once more, a Device URL came out whole, as it was (2026-12-31).

## 17. Functions that were chosen, and ones that were not

| Function of Cloudflare | What was done | Why |
|---|---|---|
| Workers | Chosen. The entrance | |
| Durable Objects (SQLite) | Chosen. Home and Place | Connections, the clock and the data are in one spot. While it sleeps, no time is charged even if things stay connected |
| D1 | Not chosen | It would be somewhere other than the processing. For now, the inside of the Object of a Workspace is enough |
| Workflows | Not chosen | It took 2–3 seconds to start ([check 03](research/check-03-flow-as-settings.ja.md), Japanese). Inside an Object, you write one row and wait |
| Analytics Engine | Not chosen | Gone after 3 months. It samples when written fast |
| R2 | Not chosen | It has a free allowance but needs signing up. Small files fit into rows of the Object of a Workspace. It will be considered again for large things |
| Access | Not chosen | A way to pay has to be registered before using it. People get into the Console with passkeys |
| Email | Not chosen | It needs a domain of your own. For notifying people, notifications in the browser are enough |

Parts not in the table above, listed as material for adding them (2026-12-25. None is decided. What each part is, the money, and when to use which is in [Adding parts of Cloudflare](guide/cloudflare-parts.md)).

| Function of Cloudflare | Kind of effort | What it makes possible | How it is done now |
|---|---|---|---|
| Static assets | Standard | Opening the Console does not use the allowance at the entrance | The Worker returns them as text (chapter 12 has three forms). They can also be used to refuse unknown paths without running the Worker |
| Cron Triggers | Standard (5 for an account) | Looking at every Workspace at set times even if none is awake | Not used. The only clock is the one of each Workspace. Nothing sets a stopped clock going again |
| Service bindings | Standard | Putting functions only some people add into a separate Worker | Everything is in one |
| KV | Added inside Cloudflare | The entrance reads without waking the Object (public pages, the list of versions) | Not used |
| Queues | Added inside Cloudflare | Gathering work to send outside. A program outside comes to fetch it | Not used. Retries use the rows and the clock of the Object of the Workspace |
| The Rate Limiting binding | Added inside Cloudflare | Thinning out masses before they wake the Object | Not used. URLs whose mark does not match are refused at the entrance. For URLs that match, the Object of the Workspace counts who sends too much |
| Workers AI | Added inside Cloudflare | Telling what is on a picture that was sent. Leaving a judgement to it without registering with an outside AI | Not used. Judgements are asked for outside with `call` |
| Browser Run | Added inside Cloudflare | Sending a graph as a picture or PDF | Not used |
| Client certificates | Registration or money (a domain of your own) | The secret is not in the path of the URL | The secret is in the path |
| Tunnel | Registration or money | Reaching equipment at home from here | Not used. A gateway device is placed inside |
| Containers | Registration or money (paid plan only) | Work that does not fit into a Worker, such as staying connected to an outside MQTT | Not used |

## 18. What does not run yet, and what is on trial

### Not yet (not built. All of them after the form is decided)

| What | Chapter |
|---|---|
| Answering 413 for a message that is too large though the Device URL is right | 4.6 |
| Deciding and keeping what to show on the Dashboard | 12 |
| Taking graphs out of the Console (they are still there) | 12 |
| Handing out the files of the Console in a form that is not counted (only the third form runs, on trial) | 12 |
| Deploying with the setting that keeps no logs at Cloudflare | 16 |

### On trial (built in a small form and run. Not decided to go in)

| Chapter | What |
|---|---|
| 2 | Looking at Workspaces side by side. Choosing the region (nearby, only within the EU) |
| 3.1, 4.7 | Devices that only say a name (shared URL). A Provisioning URL with no expiry. A device that is listed already comes back by itself |
| 6, 12 | Definitions of what can be operated (written by people at the Worker, or reported by the device itself) and the operating screen drawn from them. The material is chapter 18 of [Methods for each function](research/methods-by-function.ja.md) (Japanese) |
| 4.8 | A device sends a small file |
| 5 | Numbers of up to 12 digits. Names and units to show for values |
| 6.3, 7.1 | Events a person caused, such as a button, are not held back by the manual override (`person`) |
| 7.1 | Triggers: values of a time span, days of the month, sunrise and sunset, by hand |
| 7.2 | Actions: `keep`, `read`, `calc`, `ask`. `later` and `to` of `notify`. `data` of `check`. Secrets inside a URL |
| 8 | The page that makes a browser the screen of a device |
| 10.2 | Writing the number of uses together. Listening to changes while staying connected. A page of one's own, shown under an API key and kept apart |
| 10.1 | Authentication (one Console URL, no authentication at first, admin and viewer, back with `RESET`). A third role (operator: can operate, cannot change settings) was added at the API only |
| 11 | Removing, putting right and writing down values. Returning an Automation to the settings before. A time limit for invited people |
| 13 | Counting rows read and the size of the storage |
| 16 | A daily cap for each device (what is over it is refused without a row being written). What one request uses up when many are sent was counted. The material is chapter 18 of [Methods for each function](research/methods-by-function.ja.md) (Japanese) |
| 14 | Going back to an earlier moment |

What else is missing, seen from the uses, is in chapters 5 and 6 of [Widening the use cases](research/use-case-catalog.ja.md) (Japanese). Everything that is missing is in the [list of gaps](research/gaps.ja.md) (Japanese). Material for adding parts of Cloudflare that are not used is in the second table of chapter 17.

## 19. What the owner of the project is asked to decide

There is no hurry. All of it runs in "the present form" for now.

| What to decide | The present form | Other choices |
|---|---|---|
| How long raw data is kept if nothing is set | 90 days. Hourly aggregates for ever | 1 year (comparing finely across seasons). 30 days (saving space) |
| How long the manual override lasts after a person moved something | 15 minutes. One for everything | Choosing it for each Workspace or each Automation |
| How far "Show" goes | Only putting values in order and handing them out. The device draws | The Console's side also makes the page that is shown |
| Which roles, and what a viewer is shown | Admin and viewer. A viewer: only the Dashboard | More roles (one that may only operate, for example). Dividing by Workspace |
| How strict the entrances are by default | A Provisioning URL: 24 hours, 20 devices, no approval. The Console: no authentication | Approval by default. No expiry by default, and so on |
| Whether an issued URL can be shown again | It cannot (shown once; only the hash is stored) | Store it encrypted and show it to admins |
| Whether to hold pairing and devices that do not say who they are | Not held | 3.1 |

## 20. The five typical uses, written in these words

The condition for the end of stage 0 (chapter 11 of [Ideas for how to make it](vision-options.ja.md), Japanese). All of them are run by a [test](../test/place.test.mjs).

### Home

- The device with the button reports the Event `press`. The trigger of the Automation "Lights" is `{of: button, event: "press"}`; its action is a desired state (`desired`), its target `["light"]`. A light added later goes on, too, if it has the tag.
- At 7 on weekdays, a Command `ir` goes to the device with the remote control. The trigger is `{at: "07:00", days: […]}`. Not one value is collected.
- When `window` in the reported state of the device at the window stays `open` for 10 minutes, it notifies (`notify`). When it closes, once more on clear (`after`).
- The phone arrived at home. The trigger is `{hook: "owntracks", place: "home", event: "arrived"}`. With a check (`check`), only from 17:00 to 06:00.

### Farm

- Two thermometers in greenhouse 1 put values into the same Dataset, "Greenhouse 1". When the hotter value has been above the threshold of 32°C for 15 minutes (the duration), a desired state is set for the tag of the fans. When it has returned by the hysteresis, to below 31°C, and stayed there for 5 minutes (the cooldown), the actions on clear stop them.
- When a thermometer breaks, its Device URL is regenerated for the replacement. The Dataset goes on as it is.
- `{of: "all", silent: true}` notifies people, by name, of a device that went offline.

### Mountain

- A gateway device sends what the child devices behind it have, together, some times a day. Each child device is a device with a name and a Dataset of its own.
- Sending the same 6 hours twice does not double them. Values from 20 days ago go in at the time they were measured, and no notification rings.
- The reporting interval of the child devices is changed from the HubShip Worker with `every`. It arrives in the answer to the gateway.

### Shops

- Devices have the tags "screen" and "shop 2". The screens of all shops are `["screen"]`; those of shop 2 are `["shop 2", "screen"]`.
- Pictures are put into the Workspace as files, and changing them is a desired state (`desired`). Shops that are not in sync are known by name. An exception for shop 2 alone can stay with "Keep overrides" (`keep`).
- The number of visitors of each shop is put in order by a Board, largest first, and shown on the screens of all shops.
- The manager of a shop is invited, with "control" for that Workspace only.

### Factory

- Twelve devices are auto-provisioned with one Provisioning URL. They get the tag "machine".
- The total of the counts goes to the displays at work with a Board.
- When `run` in the reported state of a machine becomes `false`, the factory's system is called with `call`. If it does not answer, it is tried again. If that fails, people are notified.
