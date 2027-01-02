# Specification (draft)

The specification of the product itself, brought down from the [concept](concept.md) and [Use cases and range](use-cases.md). **A draft.** What is settled is "one HubShip has one store", "HubShip sets no limits of its own" and what the two documents above call settled. The rest was built in the forms recommended in the [Material for the design](design-options.ja.md) (Japanese). It can be replaced.

- **What goes in is not decided yet.** What is here "turned out to be buildable"; it was not "decided to go in". The [body](../core/) is a provisional one for checking whether it can be built. It is neither the implementation of the product nor a prototype.
- **Chapters 1 to 6 were rewritten with what was decided on 2027-01-01** ([list of what was decided](research/data-policy.ja.md), Japanese). The provisional body was built again in this form ([what ran](research/check-41-new-body.ja.md), Japanese). The names in the JSON and the layout of the URLs are provisional.
- **The chapters from 7 on are based on the earlier form.** Only the words and what did not fit the new decisions were put right. What has no mark ran in the body of the earlier form; some of it was left out of the present one ([list](research/check-41-new-body.ja.md), Japanese). **(on trial)** marks what was built in a small form and run. **(not yet)** marks what has not been built. Chapter 18 lists them.
- When and how something was checked is not written here. It is in the [list of research notes and checks](research/README.ja.md) (Japanese).
- The words are those of the list of [Terms](guide/words.md). Names in code font (JSON keys, paths, names of events) are, from chapter 7 on, those of the earlier form and differ from the present provisional body.
- What the owner of the project is asked to decide is in chapter 19.

## How it corresponds to the documents above

Which chapter of this document each word of the documents above was brought down to.

| Document above | Word | Chapter here |
|---|---|---|
| Concept, ch. 1 | Collect | 4, 5, 12 (the Dashboard) |
| | Tell | 7 (thresholds, going offline), 9 |
| | Move by itself | 7 |
| | Move by hand | 6, 12 |
| | Show | 8, 6.5 (handing out files) |
| | Manage | 3, 6.4, 6.5 (handing out programs and files), 12 |
| Concept, ch. 4 | Before everything: safe | 3.2, 6.3, 10, 16 |
| | 1. It is yours | 10.1, 14 |
| | 2. You can go on using it | 4.5, 4.6, 13, 15 |
| | 3. You can see inside | 7.4, 9 |
| Use cases and range, ch. 2 | One device, a tag and all in the same form | 6.1 |
| | The screen for looking at values is separate from the one for managing | 12 |
| | Runs with the standard alone | 17 (only standard parts were chosen) |
| Use cases and range, ch. 4 | Values are stored in channels, one for each kind | 5 |
| What it should be, ch. 3 | Who uses it (the owner of the Cloudflare account, people who use the console, devices) | 3, 10.1 |
| What it should be, ch. 2 | Two ways to connect. Two kinds of operation. One form for what runs by itself | 3, 4, 6, 7 |
| | One HubShip has one store. HubShip sets no limits of its own | 1, 2, 13 |

**What has no source in the documents above.** These are ideas added here, not brought down from above. To include them, write them into the documents above first.

| What was added | Chapter | The nearest word above |
|---|---|---|
| API keys (reading and moving things from your own programs) | 10.2 | "A program is one of the devices, too" (Use cases and range, 3.2). But here it is an API key, separate from a Device URL. It is not in the table "Who uses it" in chapter 3 of What it should be |
| The admin's AI | 10.4 | None |
| The region where the data is kept (nearby, only within the EU) | 2 | None |
| A person writing down, putting right and removing values | 11 | "The data belongs to the people who use it" (Concept, ch. 4) |

## 1. The whole

```text
 people who use the Console ─▶ /<Console path>/<random>/…                  ─▶ Worker ─▶ Object
 device (only sends)        ─▶ /<device path>/<shared sending>/<channel>   ─▶ same
 device (connects)          ─▶ /<device path>/<connection>                 ─▶ same   receives a Device URL
 device (after connecting)  ─▶ /<device path>/<device>/…                   ─▶ same
 outside service, phone     ─▶ /<Webhook path>/<random>                    ─▶ same
 your own program           ─▶ /<API path>/<API key>/…                     ─▶ same
 anything else                                                             ─▶ answered by files that do not change. The Worker does not run
```

The four "paths" are random and differ for each HubShip that is deployed (3.2).

There are two kinds of Object (whether Home and Place become one, to match "one store" of What it should be, is not decided. The provisional body has one. The table below is from when there were two).

| Object | How many | What it holds |
|---|---|---|
| **Place** | One | Devices, channels and records, sessions (settings), Commands, files, Automations, Boards, Events, notifications, API keys, requests from an AI. Also the one clock |
| **Home** | One for everything | Who may come in, settings, entrusted Secrets, allowed hosts, where notifications go, what happened to the installation itself |

- Devices, values and Automations keep interacting with each other. Inside the same Object, that is just calculation.
- A Place asks Home for only two things: sending notifications to phones and the like, and calling another service with a Secret. Only Home can open Secrets.
- There is not one fixed path (`/api`, `/login` and so on). Every path begins with a long random text. Only `/` shows a fixed page that says where to go (10.1). The Worker does not run for it.

## 2. One HubShip

- One deployed HubShip holds all the devices, values, files, Automations and records. There is no unit that divides its inside further (the earlier form had "Workspaces").
- **Differences of place or role are told apart with tags.** For a wholly separate environment, put one more HubShip in place (deploy under another name).
- **Nothing spans HubShips.** An Automation can point only at devices in the same HubShip. How far people, URLs and keys reach, exporting and removing everything go by HubShip, too.
- It has one time zone (such as `Asia/Tokyo`). What runs at a time follows it.
- The Object comes into being near where it was first called from, and does not move from there. Because an admin makes it in the Console, it is made near that admin. When making it, the region can be chosen (on trial). It cannot be changed afterwards.

| How to choose | How to write it | Rule |
|---|---|---|
| Near this region | `near` (nine regions) | A request, not a promise. South America, Africa and the Middle East were made on another continent ([check 32](research/check-32-where-a-place-lives.ja.md), Japanese) |
| Only within the EU | `within: "eu"` | The ID begins with `e`. From Japan, one round trip takes 285 ms (38 ms when kept nearby). It does not run on your computer, so there it is refused, with the reason ([check 35](research/check-35-headed-on-account.ja.md), Japanese) |

**HubShip sets no limits of its own.** The only limits are those of Cloudflare (the store of one Object holds 10 GB; about 1,000 requests a second is the guide; for the free plan, the documents of Cloudflare give two sizes: 5 GB for the whole account, and 1 GB for one Object).

- Whoever wants to cap a count or a rate sets a limit of their own (the number of devices, channels, Automations, files; there is no value at first).
- The numbers that stop a runaway (how fast a device may send, how deep Automations trigger each other, how often a day a Webhook or an API key is used, the size of one message) have a value at first, and an admin can change them.
- Where other chapters of this document say "up to", the number is that of the body of the earlier form. Which of them stay as limits, and with what value at first, is not decided.
- The present provisional body limits no numbers of things.

## 3. Devices

### 3.1 How devices connect

| How | When it suits | What to do |
|---|---|---|
| **Only send** | Sending values is all there is. Devices need not be told apart | Send once by HTTP to the shared sending URL |
| **Connect first** | You want to tell devices apart, or to operate them | Call a connection URL and receive a **Device URL** of its own. Everything sent and received after that uses this URL |

Whether an **identifier** is sent when connecting decides how a device is treated.

| | Registered device | Unregistered device |
|---|---|---|
| Identifier | Sent | Not sent (a device that only sends to the shared URL is one of these) |
| Device ID | Always the same for the same identifier | None |
| How long the Device URL lasts | 1 week from when it was received (can be changed) | While connected, and some time after that (how long is not decided) |
| The last state and Commands | Stay. They can be set while the device is away | Go when the time is over |
| Name, tags, a page for the device | Yes | No |

- **An identifier is only a string.** A MAC address, the ID of a disk, a random string and so on. It can be rewritten on the screen. Two devices cannot have the same one.
- **An unknown identifier gets a new device ID.** This can be switched off; then only identifiers that were registered beforehand are accepted.
- Registering beforehand means registering the identifier beforehand. It is not another mechanism.
- Whether to support proving it with a certificate or the signature of a key is not decided.

### 3.2 URLs

- **Every way in is a URL with a secret part,** a random string too long to guess (chapter 5 of What it should be). Any wrong URL gets the same answer, "not there".
- **There can be several connection URLs.** They are added and removed on the screen. To change one, add a new one, move the devices over, then remove the old one.
- **A Device URL is made anew each time the device connects, and the one before stops working.** Using it does not make it last longer. An open WebSocket is not cut when the time is over.
- **When refused, a device connects again and sends once more what was refused.** If it is refused even then, it waits. The library takes care of this.
- How far one leaked URL reaches is set by its kind (chapter 16). With the settings at first, whoever knows both a connection URL and an identifier can pose as that device. To prevent this, use a random string for each device as its identifier.

Examples of URLs (names and order are provisional).

```text
https://<host name of the Worker>/<device path>/<shared sending>/<channel>
https://<host name of the Worker>/<device path>/<connection>
https://<host name of the Worker>/<device path>/<device>
```

**The "path" at the beginning of a URL** (decided, 2027-01-02)

- **A path is 20 random characters that differ for each HubShip.** It is made by itself when deploying. Nobody types anything in.
- **Its purpose is that requests from people who do not know a URL cost nothing.** Cloudflare is told "hand only what begins with these paths to the Worker". Every other request is answered by files that do not change and were deployed with the Worker. The Worker does not run, and it is not counted as a request ([check 39](research/check-39-base-path-at-deploy.ja.md) and [46](research/check-46-paths-and-one-row-for-all.ja.md), Japanese).
- **There are four, one for each use.** If one leaks, the paths of the other uses stay unknown. Each is a variable of the Worker.

| Variable | URLs that begin with it |
|---|---|
| `CONSOLE_PATH` | The Console |
| `DEVICE_PATH` | Shared sending, connection, Device URLs, files |
| `API_PATH` | API keys |
| `WEBHOOK_PATH` | Webhooks |

- **A path does not stand in for a secret.** What decides whether someone gets in is the random text after the path. The path only decides whether the Worker can be made to run.
- **Each can be changed by itself** (chapter 15). Every URL that begins with it changes.

### 3.3 Replacing, starting over, removing

- **Replacing a broken device:** to go on as one device, rewrite the identifier of the old entry to that of the new device. The ID, name, tags, records and settings go on. If that is not needed, give the new device the same tag and narrow down by the tag.
- **Resetting the ID:** gives the same identifier a new device ID. Use it to keep apart from the past, for example when moving a device to another place. The records of the earlier device stay.
- **Removing:** the device goes, the records stay.

### 3.4 What is known about a device

| Kind | Examples | How it is held |
|---|---|---|
| Known by itself | When something last arrived, whether it is connected | HubShip shows it. The device does nothing |
| Hardly changes | Model, version of the program | Sent when connecting. Held in the row of the device, written only when it changed |
| Metrics | Battery, signal strength, free memory | Sent to a channel with a reserved name (`_device` for now). It is treated like any other channel. Opening the page of the device shows graphs of it |

The time after which a device counts as silent can be changed for each device. A cut connection alone does not make it silent, since it often comes back at once.

## 4. Talking with devices

The names in the JSON of this chapter are all provisional.

### 4.1 Connecting

```text
POST /<connection>
{"id": "a4:cf:12:a3:f2:00", "model": "esp32-s3", "version": "1.2.0"}
```

```json
{
  "url": "https://<host name of the Worker>/<device>",
  "expires": "2027-01-08T09:00:00+09:00",
  "time": "2027-01-01T09:00:00+09:00",
  "settings": {"interval": 60},
  "commands": []
}
```

`id` is the identifier. Without it, the device is an unregistered one. `time` can be used to set the clock.

### 4.2 Sending data

```text
POST /<device>/<channel>        (the same form for the shared sending URL)
{"temp": 23.5, "humidity": 41}
```

- **The body is all fields.** No name is treated specially.
- **The time is when it arrived.** If two fall on the same millisecond, HubShip shifts one by 1 millisecond and keeps both.
- **Only when a time is attached, an array is sent.** One or many, the form is the same.

```json
[
  {"time": "2027-01-01T09:00:00+09:00", "data": {"temp": 23.5}},
  {"time": "2027-01-01T09:05:00+09:00", "data": {"temp": 23.7}}
]
```

- A time is attached for past data, and when sending again must not double a record.
- The time carries its offset (`+09:00`, `+0900`, `Z`). A device whose clock was set in UTC sends it as UTC. Without an offset it is read in the time zone of the HubShip, and the answer says so. Epoch seconds are accepted, too.

### 4.3 Receiving operations

| How it is connected | How it receives | Suits |
|---|---|---|
| WebSocket | At once when something changes. Data can be sent over this line, too | Devices with power |
| HTTP | **In the answer to data sent to the Device URL.** With nothing to send, a GET of the Device URL | Devices that send and sleep |

```json
{
  "settings": {"light": "on", "interval": 60},
  "program": {"version": "1.2.0", "url": "https://…"},
  "commands": [{"id": 3, "name": "open", "args": {"sec": 5}, "expires": "2027-01-01T09:01:00+09:00"}]
}
```

- `settings` is always the whole. The device replaces all it has with it. An item that is not in it is "not set".
- A device that does not need the answer need not read it. Commands it did not read time out.
- The answer of the shared sending URL holds no operations.

### 4.4 What a device gives back

Sent to the Device URL without a channel. Only devices that use these send them.

| What | Example | Meaning |
|---|---|---|
| The result of a Command | `{"done": [{"id": 3, "ok": true}]}` | It is finished, and whether it succeeded |
| A change of the settings | `{"change": {"light": "off"}}` | Changed with a button on the device or the like. **Only the items that changed.** Treated like a change on the screen |
| The present state | `{"state": {"light": "on", "interval": 300}}` | What it is like now. The settings do not change. Sent as a whole |

### 4.5 Not losing values, not doubling them

- **A device does not let go of a value until the answer comes.** If no answer comes, it sends again.
- Sent again with its time, it is not doubled, because there is **one record for the same channel, device and time**. The later one replaces the whole record before it.
- Sent again without a time, it may be doubled. Where that does no harm, no time is needed.
- When sending more than once a second with a time, give the time down to milliseconds. With seconds only, the later one replaces the earlier.
- If unregistered devices attach times, records of theirs with the same time may replace each other.

### 4.6 When refused

- A wrong URL, and a URL whose time is over: always the same "not there" (404).
- A URL with a wrong path (3.2): 404 for a request that reads, 405 for one that sends (`POST` and so on). It does not come as far as the Worker; Cloudflare answers. A device treats 405 like 404 (it connects again).
- Cloudflare may refuse, too (when the free allowance of the day is used up, for example). A device keeps its values even for a refusal in another form, waits, and tries again.
- If two devices have the same identifier, each makes the URL of the other invalid whenever it connects. When they change places many times in a short while, the screen says so.

### 4.7 Relaying

For devices that do not reach the internet, a relaying device **connects with the identifier of each child and sends with the Device URL of each child**. Operations for a child arrive in the answer to it. There is no separate mechanism for relaying.

## 5. Data

### 5.1 Units

| Name | What it is |
|---|---|
| **Channel** | A kind (temperature, presence, logs and so on). Where you start looking at data |
| **Record** | One sending. When kept, several share one row (chapter 13) |
| **Field** | An item in a record. A number, text, or yes and no |

- **Everything that comes from devices is a record,** events and logs, too. What HubShip itself writes down (who changed a setting, which automation ran) is held apart.
- **A channel is made by itself when something arrives.** It can also be made beforehand. Making them by themselves can be switched off; then sending to a channel that is not there is refused.
- **Each channel has a list of its fields.** A new name is added when it first arrives. A name to show and a unit can be given later.

### 5.2 Narrowing down

- Choose a channel, then narrow down by **period** (always there), device, tag, and the value of a field. Any field can be used.
- That a search is heavy is no reason to stop it. What is looked at again and again stays in the browser (chapter 13).
- **Tags are on devices.** They may be left out. Changing one changes how the past is seen, too.

### 5.3 Working on data as it arrives

For each channel, work to be done before storing can be set: adding a field (a fixed value, a calculation, the tags of that moment), changing, removing or renaming one, dropping the record, putting it into another channel. **What to do is for the people who use it to decide.** With nothing set, it stays as it arrived. A value that was overwritten does not come back.

### 5.4 Time

- Stored in UTC. The screens, reports, CSV, where a day begins, and automations at a set time all follow the one time zone of the HubShip. CSV carries the offset, too.
- They do not follow the clock of the browser of whoever looks. There is no time zone for each device.
- Changing the time zone does not change the records. Daily summaries made before keep the days they were made with.

### 5.5 How long data is kept

**Nothing is removed unless it is set to be.** Removing old records is an automation at a set time (chapter 7). Choosing "remove what is older than 1 year" makes one.

### 5.6 Tables

| Table | One row |
|---|---|
| Channels | One kind |
| List of fields | One item in a channel |
| Stretches of records | Records of one channel that follow each other in time, those of all devices together (chapter 13). The primary key is "channel, first time". There is only one record of the same channel, device and time. For unregistered devices the device is 0 |
| Devices | Name, tags, identifier, model, version of the program |
| Sessions | The Device URL (its hash), when it ends, the whole of the settings, the whole of the present state the device gave back |
| Commands | One instruction. Belongs to a session |

A registered device has one session row, which stays until the device is removed. The rows of unregistered devices are cleaned up by HubShip itself when their time is over.

### 5.7 Correcting values, hiding fields

Decided (2027-01-02). Parts of it are not built yet (chapter 18).

- **A wrong value is corrected itself, and a history of changes is kept.** There is no mark that says "do not use": everything that reads would have to look at the mark.
  - One value can be removed, one value can be rewritten, and for a period and some devices values can be corrected or removed together. The other fields of a record stay.
  - The history holds when, who, which value, from what, to what. From there it can be put back.
  - Notifications that were sent and devices that were moved are not done over.
- **A hidden field disappears from all of them: the screens, CSV and the API,** so that the columns do not differ from place to place. The values that arrived are still there, and when the field is shown again, those from the time it was hidden come out, too. An export of everything includes them. When a field is hidden, the Automations that use it are named. They go on as before.

### 5.8 Reports

Decided (2027-01-02). Not built yet (chapter 18).

- **A report is one table.** Down: hours, days or months. Across: devices, tags or fields. Inside: average, highest, lowest, sum or number.
- **It is not stored but worked out from the records when it is looked at.** When a value is corrected, the table is, too. For a table of days and devices over a year that 5 devices sent every 5 minutes (520,000 records), 1,454 rows were read and it took 1.3 seconds (measured on a local machine).
- The Dashboard, CSV and the API give the same table.
- **Keeping one at a set time is an action of an Automation** (chapter 7): the table becomes a CSV inside HubShip. How to send it by mail or to a spreadsheet is not decided.
- A summary written into another channel is not used for looking at tables. It is there for keeping the daily average after old records were removed. What it reduces is the size, not the number of rows (many records share a row already; chapter 13).

## 6. Operating

### 6.1 Targets

Pointed at in the same form everywhere: one device, a tag, all.

**Setting many at once means writing to each device that matches at that moment.** A tag holds no settings. For devices that come later, use "a device was registered" as a trigger (chapter 7).

### 6.2 Commands and sync

| | Command | Sync |
|---|---|---|
| What it is | An instruction for one time | The state something should be in |
| Examples | Sound the buzzer, open the valve for 5 minutes | The light is on, the interval is 60 seconds |
| How they collect | Many can wait; they arrive in the order they were sent | Only the last state |
| Until when | Not delivered after its timeout | No end. It stays until the device connects |
| How it ends | Success, failure, timeout | If the device gives its present state back, you can see whether it took effect (may be left out) |

- A timeout does not always mean "it was not done". The answer alone can be lost after it was done.
- Even when one item is changed on the screen, HubShip rewrites the whole and sends the whole to the device.
- **The change that reached HubShip last applies,** whether it came from the screen, the device or an automation. Times of the clock in the device are not compared.

### 6.3 Manual only

An admin marks **what must not move by itself**, such as the lock of the front door, heating or a valve. Automations and API keys cannot move what is marked. A person is asked once more before moving it. That a device itself moves cannot be stopped.

### 6.4 Handing out programs

- **Handed out in the same form as sync.** "It should be this version" is written for each device and arrives apart from the settings (`program` in 4.3). Only the last one stays. Naming an earlier version goes back.
- A device whose version differs fetches it from the URL, replaces its program, and tells its version when it connects after starting.
- You can name one device first and, when that went well, go on to a tag or all.
- If the new program cannot connect to HubShip, the device goes back to the earlier one and does not try that version again. The library takes care of this.

### 6.5 Handing out files

**Write the URL into a value of the settings.** When the URL changes, the device fetches it again. Where the file is can be chosen.

| Where | How to put it there | Suits |
|---|---|---|
| Inside HubShip (the standard) | On the screen. Large ones are divided into rows | Most files |
| Static files | Together with the deploy (up to 25 MiB each; a limit of Cloudflare) | What hardly changes and is fetched many times. Fetching does not count as a request of the Worker |
| Outside (releases of GitHub, R2 and so on) | Put it there yourself | Large files, and what is already looked after there |

Static files put into a forked repository can be seen by anyone. Put files that hold secrets inside HubShip.

### 6.6 How the screen knows what can be operated

Decided (2027-01-02). Not built yet (chapter 18).

- **The device tells it.** When it sends "`light` is on or off, `level` is 0–100, there is a Command `beep`", the fitting parts (a switch, a slider, a button) appear on the screen.
- **People can correct it and add to it in the Console.** Where the name is the same as one the device told, what the person wrote is shown. A device that tells nothing can be operated in the same way once a person has written it.
- Without any of this, operating by name and value works as before.

## 7. Automations

Not a program but **settings**. They have one form: **trigger → check (may be left out) → actions** (decided). They can be taken out and given to others, and an AI can be asked to write them.

- **Summaries at a set time, and removing old records, have this form, too.** The trigger is a time, and the action is "write the result of a query into another channel" or "remove old records". There is an easy way to make these two; what it makes is the same as what you make yourself.
- **A Webhook received from an outside service is a trigger.** It does not go into a channel directly. To keep it, write it into a channel with an action.
- Work on data as it arrives (5.3) happens before storing, so it is not part of this.
- **An email that arrives is a trigger, too** (decided, 2027-01-02). The sender, the subject and the text are used like fields. **Any email that comes to this HubShip starts it,** unless it is narrowed down by the address it came to or by the sender. Addresses are added in HubShip, as a subaddress (`hubship+word@…`, added in HubShip alone; advised) or as another address (`power@…`, for which the user makes a rule at Cloudflare from the example shown). Every Automation that fits an email runs. When senders are narrowed down, only those that Cloudflare found to be real are taken.
- **Two kinds of trigger move when a value arrives** (decided, 2027-01-02; [what was compared](research/alerts-and-destinations.ja.md), Japanese).
  - **A state began:** the same as an alert. It moves once when the alert condition comes to fit, and once when the recovery condition does. The recovery condition may be left out (it has recovered when the alert condition no longer fits). "How long it goes on" and "how long nothing arrives" belong to this one only. A device that stopped coming moves in the same way.
  - **A record arrived:** it moves every time the check fits. For things that happen one at a time, such as a button.
  - Alerts are not made a thing apart from Automations, so that a notification and an operation can be written in one.
- **Which other triggers, checks and actions there are is not decided.** What is below is of the earlier form. `point` in the JSON stands for a field, and `{{dataset}}` for the name of a channel.

To look at when deciding: whether past data sent together may move things now. Whether replacing a record of the same time starts it again. How data that arrives late gets into a summary already made (written again with the same time, it is replaced).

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
| The present state a device gave back is like this | `{of, state, is / not / above / below}` |
| A device is offline | `{of, silent: true}` |
| The values of a time span are beyond a threshold (on trial) | `{of or in, point, over: "1h", how: "sum", above or below}`. `how` is the mean (`mean`, also if left out), the sum (`sum`), how much it rose (`rise`: last minus first) or how far it moved (`spread`: highest minus lowest). `over` is from 1 minute to 1 day, or `"today"` (from midnight in the time zone of the HubShip) |

| Things that happen | How to write it |
|---|---|
| An Event of a device | `{of, event}`. With `person: true` it means "a person pressed it", and it is not held back by the manual override even right after something was moved by hand (on trial) |
| A time | `{every: "1h"}`, `{at: "07:30", days: ["mon", …]}` |
| A day of the month (on trial) | `{at: "09:00", dates: [1, 15, "last"]}`. `"last"` is the last day of that month. With 31, only months that have a 31st. It cannot be written together with `days` |
| Sunrise, sunset (on trial) | `{at: "sunset", before: "30m"}`. `sunrise`, too. `before` or `after` moves it by up to 6 hours. It needs degrees north and east (`where: [35.68, 139.77]` in `POST settings`. Two decimals are kept) |
| By hand (on trial) | `{hand: true}`. A button in the Console, or `POST flows/<ID>/start`, starts it. From "control" up. `data` can be handed over |
| From outside (Webhook) | `{hook: true}`. POST to the Webhook URL of this Automation alone (up to 64,000 characters). With an `id`, the same thing counts once. `take` chooses what to keep. `signed` checks who sent it (below) |
| A phone arrived or left | `{hook: "automation" or "owntracks", place, event}`. The position itself is not kept |

**Things that last are decided by how long they last.**

- `for` (duration): it begins when it has lasted this long. Being beyond the threshold for a moment does not ring.
- `calm` (cooldown): it ends when it has been over this long.
- `back` (hysteresis): how far it must return from the threshold to count as over.
- When many devices send to the same channel, whether each is looked at by itself or all together is not decided.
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
| `notify` | Notifies people (chapter 9). With `later`, delivery to phones waits until a time, and those waiting for the same time are put into one (on trial. `"later": "07:00"`). With `to`, it narrows down whose phones it reaches (on trial. `["owner", "<ID of a person>"]`. In the list in the Console, everyone who may look sees it) |
| `desired`, `command` | Moves things (chapter 6) |
| `wait` | Waits. **A time limit (`limit`, up to 7 days) is always needed.** It can also wait until something happens (`until`). You write whether to go on or stop when it happens and when the limit comes |
| `check` | Goes on if the condition is met, stops if not. The present state a device gave back, whether a device is online, the present value, the time of day (`between`), the answer of a `call` (`answer`), what the trigger brought with it (`data`. On trial. `{"data": "long", "is": true}`) |
| `branch` | With the same conditions, to one of two rows of actions |
| `keep` | Puts what came from outside (what the trigger brought with it, the answer of a `call`) in **as if a device had reported it.** `{"as": ID of a device or {"name": "data.dev"}, "values": {"level": "data.level"}, "state": {…}}`. The way to bring values held by a network service or another cloud into a channel (on trial) |
| `read` | Reads the mean, the sum, how much it rose or how far it moved in a time span, and adds it to the answers (on trial). `{"of": …, "point": "rain", "over": "1d", "how": "sum", "as": "rain"}`. In later texts and in the body of a `call`, `{{answer.rain}}`; in `check`, `{"answer": "rain", "above": 10}`. Up to 7 days. Three more ways to read were added on trial: `last` (the newest value), `min`, `max` |
| `calc` | Works out one number from several and adds it to the answers (on trial). `{"as": "left", "is": "200 - answer.made"}`. Plus, minus, times, divided by, brackets, numbers, `data.name`, `answer.name`, functions (min, max, abs, round, sqrt, exp, ln, pow, or. `or(answer.was, 0)` means "0 if there is none"). What is written is only read character by character; it is not run as a program. If a part is missing or something is divided by 0, the result is "nothing". Mistakes in the formula are refused when saving |
| `ask` | Asks a person and waits for the answer (on trial). `{"text": "Switch the heating on?", "limit": "30m", "as": "heat", "needs": 1}`. It notifies people and waits for `{"run": …, "yes": true}` at `POST flows/<ID>/answer`. The answer becomes `true` (`needs` people said yes), `false` (one said no) or "nothing" (the limit came), and a later `check` or `branch` looks at it. Only people can answer (from "control" up. API keys of programs and AIs are refused). What is being asked is in `GET flows/asked`. It appears under "Overview" in the Console, too, and can be answered there. Notifications on phones also get "Yes" and "No", and can be answered without opening the Console (as the person signed in in that browser. If that fails, the Console opens. In browsers that show no buttons, it is an ordinary notification) |
| `call` | Calls another service. Only hosts an admin allowed, only https. A Secret (`{{secret.name}}`) is put in just before sending (headers and body. On trial also in the URL, after the host: `https://hooks.slack.com/services/{{secret.slack_hook}}`. It cannot stand in the host itself. If the host has changed after putting it in, it is not sent). `keep` keeps up to 10 things out of the answer (written like `take`) |

- Up to 30 actions. `branch` can be nested 3 deep.
- **Parts with an unknown name are refused when saving** (an Automation can have `name`, `when`, `steps` and `after`. The same goes for the inside of the trigger, of actions and of conditions). Otherwise a mistyped part (another word meant as `after`) would stay without a word and do nothing (found by running it).
- **The judgement can be left to others.** Call your own program or an AI with `call` and look at the answer with `check` or `branch`. Moving what has the mark "manual only" (6.3) is still not possible.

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
| It is too early | What happened before the wait is not kept. But if the present state it waits for is so already, it does not wait |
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

- A device gets rows of a name and a value (by the same way as operations; the form is not decided). How to draw them is for the device to decide.
- The order: largest first, smallest first, by name. It can also give only one total.
- When a value changes, it is handed out again. At most once every 5 seconds (can be changed).
- **Making a browser the screen as it is** (on trial). `GET /<device>/screen` returns a page that becomes that device. It shows the `show` that arrives in large letters. No signing in is needed (the secret is in the URL). When returning the page, only the mark of the URL is looked at, and the Object is not woken. Each opening uses the entrance 4 times (page, program, style, line). After that it is like any device on a persistent connection.

## 9. Notifications and Events

- **Destinations are kept apart from Automations** (decided, 2027-01-02; [what was compared](research/alerts-and-destinations.ja.md), Japanese). A destination has a name, ways to deliver, and hours. "Notify" in an Automation only chooses a destination, so when people or hours change there is one place to fix.
  - There is none from the beginning. A notification without a destination only stays in the Console.
  - A notification outside the hours is not delivered. It stays in the Console.
  - There is no sorting of notifications by marks put on things.
- **No way of delivering is the standard one; there are several** (decided, 2027-01-02): browser notifications, email, outside services such as Slack. A destination holds any number of them. When one does not work, the others are still used, and the reason stays beside the notification. Email is supported as far as it can be used for free; but a domain of one's own costs money, so it is treated and marked as **an extra that costs money**. A domain just for HubShip is advised.

What is below is of the earlier form.

- **A notification** first stays in the HubShip, then arrives at open Consoles and registered browsers: those of admins and of the invited people.
- That a notification failed to arrive stays beside the notification.
- **Invited people can also send a test notification to their own browser.** A test notification arrives only at the browser of whoever pressed: neither at an admin's nor at other invited people's.
- **Of what concerns the HubShip Worker itself,** only admins are notified. It looks for itself once a day. Each thing is said once.
  - A new version is out (chapter 15: the body only says that there is one).
  - The version went back to the earlier one (looked at right after the version changed).
  - How much of the free allowance was used is not told (decided, 2027-01-02; chapter 13).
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
| **Operator** (with authentication; not yet) | The same | What a viewer can do, and in addition use the switches and buttons on the Dashboard, and mark an alert as being handled |
| **Viewer** (with authentication) | The same | See the Dashboard. Receive their own notifications |

**These three are the roles** (decided, 2027-01-02; the names are provisional). Everyone but an admin sees only the Dashboard. **What they see and what they can operate is set by what an admin puts on the Dashboard.** There are no settings that give rights channel by channel or device by device. If people should see different things, there can be several Dashboards, given to different people (it can be added later).

- **There is one Console URL.** It holds long random text. Everyone uses the same one. There are no URLs for each person. It can be regenerated from the Console (the earlier URL stops).
- **Opening it for the first time:** open the Worker's URL with the value of `CONSOLE_PATH` (3.2) after it. It sends you to the Console URL. This works once; afterwards it sends you to the page at `/`.
- **At `/` there is a page that says where to go:** look up the value of `CONSOLE_PATH` at Cloudflare and paste it here. It is the same for every HubShip and says nothing about this one. When you deploy from your own computer with `npm run deploy`, the URL to open is shown at the end.
- **At first there is no authentication.** Whoever knows the Console URL can do everything. People cannot be added.
- **Turning authentication on:** the first admin registers a passkey. From then on, everyone authenticates. With and without authentication are not mixed.
- **Adding a person:** choose a role, and an invite link that works once is shown. The person opens it and registers a passkey of their own.
- The list of people shows name, role and when they last signed in. The last admin cannot be removed.
- **Back to no authentication:** an admin does it, in the Console. All passkeys and the list of people are removed.
- **Nobody can get in, the URL was lost, the URL of the Worker changed:** the Cloudflare account owner adds a Secret named `RESET` to the Worker and opens the URL with `CONSOLE_PATH` once. A new Console URL is shown, and all passkeys and the list of people are removed. Devices, values, settings, connection URLs and Device URLs stay. The same value of the Secret never does it a second time.
- A passkey is bound to the URL of the Worker. If the Worker is renamed, the earlier passkeys do not work. Nothing special is built for that; the way back above is what the guide tells.
- For a team, it is covered by practice: the Cloudflare account owner is registered as an admin, too.
- Authentication is passkeys only for now. Passwords are not decided. There are no e-mails.
- After signing in, that browser stays signed in for 30 days.

Not decided.

- **What a person may do in each Workspace** (view, control, control and change). In the earlier form it was given to invited people Workspace by Workspace. The present provisional body does not have it. For API keys (10.2) and the AI (10.4) one chooses "view" or "view and control", for the whole HubShip.
- What the earlier form kept "only for the owner" (Automations that call other services, Secrets, the mark "manual only", API keys, export and removal, settings, people) is the admin's now.

### 10.2 API keys

Keys for your own programs. **They are assumed to be taken out,** so what they can do is kept narrow.

- Only "view" (`see`) or "control" (`use`). A limit on how often a day (1,000 at first; it can be changed).
- Automations, Events and who did what cannot be seen. Nor can it start an Automation, answer what people are asked, or stop a staged rollout.
- For a target with even one device that has the mark "manual only" (6.4), it cannot clear what was set either (clearing moves the device, too).
- It can be called from a browser on another site, too.
- How it refuses: 400 if the form is wrong, 403 if what the API key may do is not enough, 429 beyond the number a day (`retry` has the seconds until it comes back). If the API key is right but there is no such path, a 404 in JSON. With a wrong API key, a method other than `GET` and `POST`, or a body beyond 8,000 characters, the entrance answers 404 (not JSON). With a wrong path at the beginning of the URL, it is as in 4.6.
- The forms of the answers are in chapters 3 and 4 of [Use it from your own program](guide/app.md) (the names are provisional; the provisional body answers in this form, too).
- After something was moved with an API key, too, the manual override holds: an Automation leaves that device alone for 15 minutes (everything but an Automation counts as done by a person. Not decided).
- **The path that reads the HubShip answers even without the `/` after the API key.** `/<API key>` and `/<API key>/` give the same answer.
- **It does not write a row for counting with every call** (on trial). While awake it counts in memory and writes for each 50th of the daily number, after a minute, and when the limit is reached. What could not be written before sleeping is not counted (at most one 50th for each sleep). It does not help with programs that read with time in between (it sleeps after about 10 seconds and writes each time it wakes). API keys with up to 50 a day are written each time.
- **Changes can be listened to while staying connected** (on trial): `wss://…/<API key>/live`. When a value, the present state of a device, or whether a device is online changes, one message arrives for each. Notifications and requests do not. When the API key is regenerated, it is cut off with 4001. Messages leaving the Object are not charged, so it is lighter than reading again and again. What happened while it was cut off does not arrive, so read once first after connecting. The JavaScript and Python libraries have the listening part (it keeps reading and changes in order, notices a dead line, and ends when the API key was regenerated).
- **Times that look like milliseconds are refused.** When `from` or `to` is too large for seconds (beyond 100 billion), it returns 400 and the reason, "write it in seconds". Otherwise an empty answer would come back and the mistake would go unnoticed.

### 10.3 Entrusted Secrets

- They are kept encrypted, and the key to decrypt them is somewhere else (in the settings of the Worker). Reading one of the two does not give the content.
- Once put in, they are never shown again. They are not in exports either.

### 10.4 The admin's AI

**Everything works without it.** An AI is only one more entrance.

- Make an API key as "for an AI" and give the URL you get (`/<API key>/mcp`) to an AI that speaks MCP. A limit for a day can be set.
- It sees almost what people see in the Console (Automations, Events and notifications, too). It does not see URLs and keys, invited people and Secrets.
- **What it cannot do becomes a request.** They are listed first in the Console, with the reason and the content. When a person says yes, it is done as something that person did.

| What the AI wants to do | With an API key for "view" | With an API key for "control" |
|---|---|---|
| Settings of devices, Commands | A request | Done at once |
| Moving what has the mark "manual only" | A request | A request |
| Automations (add, change, switch on and off), names and tags of devices, Boards, names and settings of channels | A request | A request |
| Adding, removing, URLs and keys, taking marks off, people, Secrets | Not possible. Not even a request | Not possible. Not even a request |

- Content that makes no sense is returned to the AI before people see it.
- People with "control and change" can say yes. For Automations that call other services, only an admin.
- Up to 20 requests can wait for an answer. They run out after 7 days.
- Names of devices and what they send are also text that came from outside. The AI is told not to read them as instructions. **But that is no promise.** What protects is giving an API key only for "view", and the mark "manual only".

## 11. API

The paths the Console uses are under `/<Console URL path>/api/`. The table below is from the earlier form. The paths of the present provisional body are in [console.js](../core/src/console.js) and [program.js](../core/src/program.js). With an API key they are under `/<API key>/` in the same form (only those with ○).

| Path inside | What it does | Needs | API key |
|---|---|---|---|
| `GET` (the HubShip itself) | Time zone, number of devices, tags, amounts | View | ○ |
| The list of devices, one device | Name, tags, identifier, model, version of the program, when something last arrived, settings and present state | View | ○ |
| Adding, changing, removing devices | Registering and rewriting identifiers, resetting the ID, making a Device URL invalid, simulating the device | Control and change | |
| Connection URLs | List, add, remove. Whether an unknown identifier gets a new ID | View; control and change | |
| Settings of devices | Read, change (one, a tag, all; written to each that matches at that moment) | View; control | ○ |
| `GET rollouts`, `rollouts/<ID>/stop` | Staged rollouts, stopping one | View; control | |
| `GET commands`, `commands/<number>`, `POST commands` | Commands (`to`, `name`, `args`, `ttl`) | View; control | ○ |
| `GET guards`, `POST guards`, `guards/remove` | The marks "manual only" (`to`, `name`) | View; admin | |
| `GET files`, `files/<name>`, `POST files?name=`, `files/<name>/remove` | Files: list, content, put (send the content as it is), remove | View; control and change | |
| `GET progress?to=` | How many of how many are in sync | View | ○ |
| Channels, lists of fields, records | Read, narrowed down by period, device, tag and values of fields. Read as a summary | View | ○ |
| CSV | What was narrowed down, with times that carry their offset | View | |
| Adding, changing, removing channels | Name, names and units to show for fields, work as data arrives, whether channels are made by themselves | Control and change | |
| Removing records | Those narrowed down by channel, period, device and so on (on trial) | Control and change | |
| Putting records right | Multiplies and adds to all values in a time span (on trial. For a sensor that was off. The original values are not kept) | Control and change | |
| A person writes one record down | A time can be attached. No Automation starts (on trial) | Control and change | |
| `GET flows`, `flows/<ID>` | Automations and runs | View | |
| `POST flows`, `flows/<ID>`, `…/enable`, `…/cancel`, `…/key`, `…/remove`, `flows/try` | Add, change, switch on and off, stop a run, the Webhook URL, remove, backtest | Control and change | |
| `POST flows/<ID>/start` | Starts an Automation that is started by hand (on trial) | Control | |
| `GET flows/asked`, `POST flows/<ID>/answer` | What people are asked, answering (`run`, `yes`. On trial. People only) | View; control | |
| `POST flows/<ID>/back` | Returns an Automation to the settings before (on trial). With each change, the settings before are kept, one set only (`before` in `GET flows/<ID>`). When you return, the present settings become "before" (once more, and you are back). The earlier settings are checked like new ones (refused if a device they name is not there) | Control and change | |
| `GET boards`, `POST boards`, `boards/<ID>`, `…/remove` | Boards | View; control and change | ○ viewing only |
| `GET events?before=`, `GET notices` | Events, notifications | View | |
| `POST settings` | Time zone (`zone`), degrees north and east (`where`. On trial) | Control and change | |
| `GET asks`, `asks/<number>/yes`, `…/no` | Requests from an AI, answering | View; control and change | |
| `GET apps`, `POST apps`, `apps/<ID>/key`, `…/remove` | API keys (with `ai`, an API key for an AI) | Admin | |
| `GET export` | Exports | Admin | |
| `GET moment`, `GET moments`, `POST moments`, `POST back` | Get the name of the present moment, the list of noted moments, note one (`why`), go back (`moment` or `ago`) (chapter 14. On trial) | Admin | |
| `live` (WebSocket) | Changes arrive at open pages (the Console, the Dashboard) at once. Over this line a page can ask only for the list of channels and for values (`{"id":1,"sets":true,"read":[{"set":…,"name":…,"from":…,"to":…}]}`). It can ask for nothing else and change nothing | View | |

For everything (invited people can use only signing in, and notifications to themselves):

| Path | What it does |
|---|---|
| `GET state`, `POST signin/…`, `passkey/…`, `signout` | Signing in, signing out, passkeys |
| `GET people`, `POST people`, `people/<ID>`, `…/invite`, `…/remove` | Invite, change how far they reach and what they may do, make a new invite link, take someone out. On trial, a time limit (`until`: seconds since 1970; `null` removes it): when it is over, the person cannot enter and gets no notifications. How far they reach stays, and extending it brings it back. In the list it appears as `ended` |
| `GET updates` | Whether the main branch of the original repository has a newer version (chapter 15) |
| `GET secrets`, `POST secrets`, `secrets/remove`, `hosts`, `hosts/remove` | Secrets (only the names are returned), allowed hosts |
| `GET push`, `POST push/subscribe`, `push/unsubscribe`, `push/test` | Notifications to this browser |
| `GET export`, `POST import` | Export everything, restore it |

## 12. The Console and the Dashboard

- The Console has seven pages: Dashboard, Data, Connections, Devices, Automations, Notifications, Settings. **The Dashboard comes first** (decided by the owner on 2027-01-02).
- **The name, the icon and the banner of the Dashboard can be changed** (the same day). The name and the icon are at the top of every page, on the tab of the browser, and on the home screen of a phone. The banner is one of five colors, or a picture of your own. The browser makes a picture small before it sends it. The banner is handed only to those who are signed in.
- **A field can be left out of the screens** (the same day). What arrived is not touched. The field is taken out of the graphs, the lists, the Dashboard, the CSV and the API (5.7; the present provisional body still has it in the CSV and the API).
- **One device, a tag and all are chosen in the same field.**
- **The graphs you look at every day are put on the Dashboard** (chapter 2 of [Use cases and range](use-cases.md)). "Data" has graphs for looking into one channel, narrowed down by time span and conditions.
- A graph of values can lay several fields or devices over each other. When you look at only one, the time span before it or a year ago can be laid under it faintly on the same time axis.
- What has the mark "manual only" (6.3) brings up a window that asks before it moves.
- Files are put in under "Act" and handed out by choosing the target in the same field. As a value they appear with their original file name.
- An Automation can be made from common shapes by filling in fields (the shape that switches with each press was added on trial. Its target is one device). What comes out is exactly the settings of chapter 7. What does not fit a shape is written as JSON.
- Even without a device, you can send from the Console what it would send ("Simulate the device").
- **The Dashboard** shows the alerts that are going on, the latest values of each device, the graphs you chose, and the latest notifications. Switches and buttons (6.6) and the tables of reports (5.8) can be put there, too (not yet). This is all that viewers and operators see (10.1).
- While it is open, changes appear at once. Japanese and English. It can be used on a phone, too.
- It loads not one file from outside.
- **Handing out the files of the Console in a form that is not counted** (not yet; the form is not decided). Cloudflare does not count files that do not change and were deployed with the Worker (static assets), however often they are handed out. At present the Worker returns them as text, and each opening uses the entrance 3–4 times. There are two forms. With the second, "whoever does not have a right URL gets no answer but 'not there'" in chapter 6 of [What it should be](vision.md) no longer holds for the files of the Console. To choose it, begin by looking again at how the document above says it.

| Form | How often at the entrance | In exchange |
|---|---|---|
| Behind the random path of the Console URL (as now) | 3–4 times each time it is opened | The files of the Console, too, can be had only by someone who knows the Console URL |
| As static assets, at fixed paths | 0 | Anyone who knows the host name can get the files of the Console (they hold no secrets). "Every unknown path is the same 'not there'" no longer holds for the files of the Console |

## 13. Sleeping, and the clock

While nothing happens, the Object sleeps, and what is in its memory is gone. Now and then it is suddenly started anew, and its connections are gone, too. So what it remembers is divided into three.

| Where | What | When it is lost |
|---|---|---|
| Memory | Only what can be made again from the two below | With each sleep |
| The attachment of a connection | Which session that device is | With the connection |
| Rows | What changed | Not lost |

- **A record that arrived is written at once, and many records share one row** (decided, 2027-01-02). Cloudflare counts how many rows there are, not how large they are (checks [44](research/check-44-record-shapes.ja.md), [45](research/check-45-many-in-one-row.ja.md) and [46](research/check-46-paths-and-one-row-for-all.ja.md), Japanese).
  - **A row is one stretch of time of one channel, with the records of all devices in the order of time.** Stretches do not overlap. They are not cut by day or by hour. They are not divided by device, because the screens usually read all devices and narrow down in the browser.
  - Reading one device alone reads those of the others, too. With many devices, reading long stretches of only one of them takes more rows than if rows were divided by device.
  - The last row of a channel also holds when each device sent its newest record. From there, the present values of all devices are found with few rows.
  - A record whose time is more than a minute later than its arrival goes into a sequence of its own, so that one device with a wrong clock does not make the others write more rows. When reading, they come out together.
  - **At the end, a row grows to 64 KB.** Each record that arrives is added to the end of the row. When it is full, the next row begins. One sending writes one row (100 records sent together also write one).
  - **In the middle, a row may grow to 128 KB.** A record that comes late goes into the row that holds its time. Beyond that, only this row is cut in two. The rows behind it are not touched.
  - 64 KB is not a limit on what can be sent. A larger record gets a row of its own.
  - For whoever sends, for the API, in the CSV and in an exported file, records are still one by one.
  - With 20 devices sending every 5 minutes for 90 days, the size is about 38 MB (the number with one row for each record. [Rethinking how data is managed](research/data-from-zero.ja.md), Japanese. Measured on a local machine).
- There is one clock (alarm). **What to do next is not remembered but worked out each time.**
- **A failure inside the clock does not stop the clock.** Cloudflare tries a failed alarm up to 6 times and, when they are used up, rings no more. Failures inside are caught and stay among the Events (`clock failed`: where, and what. For each part once an hour), and the next time is set by itself. The failure of one Automation does not stop other Automations or the watch for devices going offline. After a failure, it leaves at least a minute before the next ring (so that something that fails is not tried again and again).
- Once a day it removes what is old.

How the free allowance (100,000 a day) is used is in chapter 2 of the [Material for the design](design-options.ja.md) (Japanese). "Settings" in the Console shows the size of the storage and leads to the Cloudflare dashboard.

**When it is used up, it cannot be used until the allowance comes back (00:00 UTC).** How it behaves in between is not promised. When it is used up, Cloudflare sends an e-mail to the Cloudflare account owner.

- **What was used is neither counted nor shown** (decided, 2027-01-02). A count would always be off: the free allowance is one amount for the whole account, and HubShip sees neither what other Workers used nor what was refused at the entrance (chapter 7 of [check 43](research/check-43-where-to-process.ja.md), Japanese).
- **What was looked at once stays in the browser as far as possible** (decided, 2027-01-02). It is held day by day, and only what is missing is fetched.
  - A day that can still grow is held as its records. A day that is over is held, for long periods, as the average, lowest and highest of every 15 minutes or hour. Narrowing down works on the records that are held. For a long period HubShip reads them once, and the browser keeps the result.
  - HubShip marks only the days that change later (a record arrived whose time is more than an hour past, or records were deleted). The browser reads just those days again. It drops everything when a backup was put in, when HubShip went back to an earlier moment, and when the time zone or the person changed.
  - A page that is left open adds what arrives and fetches nothing. A page nobody looks at is not redrawn, and catches up when it is looked at. What came while the line was cut is read when it is back, and only that.
  - Signing out deletes it, and so does a button in "Settings". Viewers are handed only the channels, devices and fields that are on the dashboard.
- **To rewrite a row that is there already, write it not as a replacement (`INSERT OR REPLACE`) but as an update (`UPDATE`, `ON CONFLICT DO UPDATE`).** In a table whose primary key is not an integer, a replacement counts as 2 rows and an update as 1 ([check 30](research/check-30-rows-and-restore.ja.md), Japanese). The spots that are written often (the usage, what Automations wait for, what was set) do it that way in the provisional body, too.

| What | Free allowance | What is done |
|---|---|---|
| Rows written | 100,000 a day | 1 row for each sending, however many records it holds |
| Rows read | 5 million a day | Many records share one row. The same value is not read twice (above) |
| Size of the storage | On the free plan, 5 GB for the whole account. 10 GB for one Object | The size is shown |
| Time awake | 13,000 GB-seconds a day | An Object that can sleep [is not charged for the wait before it sleeps either](https://developers.cloudflare.com/durable-objects/platform/pricing/) |

- A device that sends every minute writes 1,440 rows a day. The free allowance (100,000 rows a day) is enough for about 70 of them (worked out).
- On a day when nothing happens, 2 rows are written. An Automation that runs every hour writes about 190 rows a day even if it does nothing. Every minute, it is expected to go beyond 10,000 rows a day.

## 14. Export and restore

- One JSON for each line. Something cut off halfway or in a wrong order is refused, and nothing of it stays.
- **Everything** can be restored only into an installation with nothing in it yet, so that two histories do not mix.
- Files are included.
- Not included: passkeys, all URLs and keys, Secrets, where notifications go. All of these are tied to the original URL of the Worker.
- After restoring, devices need a new connection URL. Their identifiers are the same, so each goes on as the same device.
- What a new version wrote is not restored into an old version.

### Going back to an earlier moment (on trial)

When something was removed or broken by mistake, it can be taken back to any moment of the last 30 days. Cloudflare keeps this for the storage of each Object, so no export is needed. Admins only. It does not run on your computer, so there it is refused, with the reason.

| What to do | Path |
|---|---|
| Get the name of the present moment, note it | `GET moment`, `POST …/moments` |
| Go back | `{"moment": "<name>"}` or `{"ago": <seconds>}` to `POST back` |

- **To a moment noted by name it goes back as intended. Asked for by time, it points to the nearest mark before the time asked for.** The marks are about 2 minutes apart (measured; Cloudflare's documentation says only "approximately"). It never points to later than the time asked for. So note the name of the moment before large operations (restoring everything, removing).
- The answer has the name of the moment just before going back (`undo`). Going back can be undone, too.
- Values that came in and devices that were added after that moment are gone.
- It takes a little under 6 seconds for about 950 MB, and about 2 seconds for 20,000 small rows ([check 33](research/check-33-core-back-on-account.ja.md) and [35](research/check-35-headed-on-account.ja.md), Japanese).

## 15. Updating

Settled on 2026-12-31 in this form (chapter 6 of [check 38](research/check-38-fork.ja.md), Japanese).

- **The main branch of the repository is the stable version.** Only what is fit to hand out goes into main. People are advised to stay at the newest main.
- **It is deployed straight from the repository.** Fork it and connect the fork to Cloudflare (Workers Builds), or clone it and run `npm run deploy`. What gets deployed is the same either way.
- **Updating is the same operation as deploying.** With a fork: "Sync fork" on GitHub, and Cloudflare deploys again. With a clone: `git pull`, then `npm run deploy`.
- **Before deploying there is a step that settles the paths at the beginning of the URLs (3.2)** (at Cloudflare `npm run build`, which Cloudflare finds and fills in by itself when connecting). It reads the variables of the Worker that is deployed now, uses each path that is there again, and makes only the missing ones at random. So an update does not change the URLs.
  - **If the present variables cannot be read, it stops there,** because new ones would change every URL in use. Deploying without this step stops, too.
  - **Changing a path:** take its variable away from the Worker at Cloudflare and deploy again. From your own computer: `npm run deploy -- --new device` (one of `console`, `device`, `api`, `webhook`). The URLs with the old path stop at once. Records and settings stay.
- The version number is a file in the repository ([version.json](../version.json)). The change that goes into main raises it.
- **The body cannot rewrite itself.** All it can do is read the number on the main branch of the original repository and say "there is a new version".
- There are no packaged releases and no signatures on them. Rolling back to the version before is done in Cloudflare's dashboard (the history of deployments), or by deploying an earlier commit with Git.
- The form of the data is only added to. The tables the version before reads are neither removed nor renamed. Rolling back works. **While the form is being settled, this is not kept** (2027-01-02): when the form of the records changed, the earlier records were not taken along.
- An update does not cut off connected devices.

## 16. How it is made safe, and how far each kind of URL reaches

Safety comes from how it is built.

- **What it runs on belongs to Cloudflare.** Cloudflare repairs the runtime, the encryption of the connection and the storage. HubShip is responsible only for the program inside the Worker. No outside libraries are taken in.
- **The only way in is a URL with a random part.** There is no fixed path (the page at `/` is a file that does not reach the Worker). Every unknown path is the same "not there".
- **Whoever does not know a URL cannot make the Worker run,** because the path at the beginning of the URLs is random for each HubShip (3.2).
- **For each kind of URL and key, how far it reaches is set** (the second table below). When it is regenerated, the old one stops at once.
- **The Console and the page for looking at values are under the same URL, and authentication with passkeys can be added.** The screen of a device (chapter 8) and a page opened with an API key (a trial) open with the URL alone.
- **The body does not rewrite itself.** The version that was deployed keeps running as it is (chapter 15).

**"Refused" and "does not reach" are different things.** A request ends at one of these stages.

| Stage | What is refused | How far it has come | What is counted |
|---|---|---|---|
| 1. Before Cloudflare lets it in | After the free allowance is used up. What the protection of Cloudflare stopped | The Worker does not run | — |
| 2. Files that do not change | **The path at the beginning of the URL is wrong** (every request from someone who does not know a path ends here) | **The Worker does not run.** A file answers (404, 405) | Not counted |
| 3. The entrance (the Worker) | The path is right, but: not HTTPS. The form of the URL is wrong. The mark in the URL is wrong. The Console URL is wrong | As far as the Worker. The body is not read. **It does not reach the Object** (not woken, nothing read, nothing written, nothing among the Events) | One request to the Worker |
| 4. The Object | The mark is right but it is not the URL of this moment (regenerated, removed). Too many requests, the number for a day, the number of devices, not enough of "what it may do" | As far as the Object | One request to the Worker, one request to the Object, the rows read |

- That stage 2 is not counted was seen in the numbers of the Cloudflare dashboard ([check 39](research/check-39-base-path-at-deploy.ja.md), Japanese). It has not been compared with a bill yet.
- Stages 3 and 4 were counted on a local machine (`test/flood.test.mjs`, the test of the body of the earlier form, commit `0b77d2f`). A made-up URL 200 times: 0 requests to the Object, 0 rows written. (Counted with the URLs of the earlier form. Not counted yet with connection URLs.)
- **When a path is known, what is refused at stage 3 is still counted as a request to the Worker.** Then change that path (chapter 15). Every device and person that has a URL of that use knows its path.
- When it is deployed straight from the repository (chapter 15), one Object for the whole installation holds the secret that the URLs are made from. This Object is woken once each time the Worker starts, and at most once in ten seconds for a wrong Console URL of the right form. Until the Console has been opened for the first time, the URL with `CONSOLE_PATH` wakes it, too.

How far each kind of URL reaches:

| What someone has | What they can do | The range, and how to stop it |
|---|---|---|
| Nothing (only the host name) | See the page at `/`. Send masses to made-up URLs | The Worker does not run. It is not counted as requests either |
| Only the path at the beginning of a URL | Send masses and use up requests to the Worker | It does not let anyone in. The Object is not woken. **Sending masses itself cannot be stopped.** To stop it, change that path |
| The Console URL (while there is no authentication) | Everything | The URL is long random text. If it leaks, regenerate it from the Console. With authentication on, the URL alone does not let anyone in. **Going without authentication is the choice of the people who use it** |
| The Console URL (with authentication) | See the page for signing in. Have questions for signing in made again and again | A passkey is needed to get in. Only the 15 newest questions are remembered |
| The shared sending URL | Send false values. If channels are made by themselves, make more channels | Only sending. Nothing can be read and no operations received. Making channels by themselves can be switched off |
| One Device URL | Pretend to be that device and send false values. Read the settings and Commands for that device, and change its settings | Only that one device. It ends 1 week after it was received. It ends at once when the device connects again or when it is made invalid on the screen |
| A connection URL | Add false devices. With an identifier known as well, pose as that device | Wide, because it is put into all devices. Without new IDs for unknown identifiers, none can be added. Posing is prevented with random strings as identifiers. With several URLs, each can be removed by itself. **With the settings at first, it is not "one leak does not spread". How far to protect is the choice of the people who use it** |
| A relaying device | It holds the identifiers of its children and a connection URL | The same as when a connection URL leaked |
| A Webhook URL | Trigger that Automation falsely | That is all it can do. Up to 500 a day. With `signed`, the URL alone cannot trigger it. Make what matters "manual only" |
| An API key | View that HubShip, move things | It can be made an API key for "view" only. A number a day. It cannot add, remove, or do anything with Automations (view, start). Nor can it move what is "manual only", or clear that |
| Text the AI is given to read (what devices send) | Trick the AI into moving things | With an API key for "view", everything becomes a request. What is "manual only", and changes of the mechanism, always wait for a person's yes. With an API key for "control", moving what has no mark **cannot be prevented** |
| The invite link for adding a person | Use it first and become that person | Once, a week. If it was used, the real person cannot get in and notices |
| The passkey of an admin or a viewer | What that role can do. An admin: everything | Only what the role covers. When the person is removed, Consoles that are open end at once, too |
| A page on another site | Make an admin's browser do things for it | Operations from another site are refused. The cookie is not sent from other sites |
| Text a device sends | Run it as a program in the Console. Turn a CSV into formulas of a spreadsheet. Draw out a Secret | The Console shows it as text. The only program that can be loaded is its own. In a CSV it is put into a form that does not become a formula. The way of writing a Secret is broken up |
| Someone who can put files in | Put in a page with a program inside and have an admin open it | Every file is returned in the form that is saved, not opened. It does not run as a page of the Worker's URL |
| Someone who can change Automations | Send a Secret elsewhere | Only hosts an admin allowed can be called. Only an admin can make such Automations |
| Reading what is stored | Secrets, URLs and keys | Secrets are encrypted. Of URLs and keys there are only hashes |
| Whoever hands it out (whoever can write to the repository) | Hand a bad version to everyone | It is deployed only when the Cloudflare account owner brings it in (Sync fork, `git pull`). No signature is checked. **If the repository is broken into, it cannot be prevented** |
| The Cloudflare account | Everything | The product cannot protect against it. When deploying, people are asked to check that two-step sign-in is on |

- **Deploy it with the setting that keeps no logs at Cloudflare (Workers Logs)** (in the trial repository, switching them off in the settings was seen to work, [check 39](research/check-39-base-path-at-deploy.ja.md), Japanese). The secret is in the path of the URL. If logs are kept, the URL stays at Cloudflare for 7 days. Only people who can get into the account see it, but there should not be more things to be treated like a secret URL. What to look at in trouble should be covered by the Events and runs. If a form that keeps logs is chosen, a way to keep the path out of them is needed. In the live log of a real account, the random part of the Console URL and the last part of a Device URL were masked, and the first parts and the value of a query came out as they were. Run once more, a Device URL came out whole, as it was (2026-12-31).

## 17. Functions that were chosen, and ones that were not

| Function of Cloudflare | What was done | Why |
|---|---|---|
| Workers | Chosen. The entrance | |
| Durable Objects (SQLite) | Chosen. Home and Place | Connections, the clock and the data are in one spot. While it sleeps, no time is charged even if things stay connected |
| D1 | Not chosen | It would be somewhere other than the processing. For now, the inside of Place is enough |
| Workflows | Not chosen | It took 2–3 seconds to start ([check 03](research/check-03-flow-as-settings.ja.md), Japanese). Inside an Object, you write one row and wait |
| Analytics Engine | Not chosen | Gone after 3 months. It samples when written fast |
| R2 | Not chosen | It has a free allowance but needs signing up. Small files fit into rows of Place. It will be considered again for large things |
| Access | Not chosen | A way to pay has to be registered before using it. People get into the Console with passkeys |
| Email | Goes in (2027-01-02) | Sending notifications, and an email that arrives as a trigger, as far as it is free. It needs a domain of your own (an extra that costs money) |

Parts not in the table above, listed as material for adding them (2026-12-25. None is decided. What each part is, the money, and when to use which is in [Adding parts of Cloudflare](guide/cloudflare-parts.md)).

| Function of Cloudflare | Kind of effort | What it makes possible | How it is done now |
|---|---|---|---|
| Static assets | Standard | Opening the Console does not use the allowance at the entrance | Used to refuse unknown paths without running the Worker (3.2). The files of the Console are returned by the Worker as text (chapter 12 has two forms) |
| Cron Triggers | Standard (5 for an account) | Looking round at set times even if Place is not awake | Not used. The only clock is the one of Place. Nothing sets a stopped clock going again |
| Service bindings | Standard | Putting functions only some people add into a separate Worker | Everything is in one |
| KV | Added inside Cloudflare | The entrance reads without waking the Object (public pages, the list of versions) | Not used |
| Queues | Added inside Cloudflare | Gathering work to send outside. A program outside comes to fetch it | Not used. Retries use the rows and the clock of Place |
| The Rate Limiting binding | Added inside Cloudflare | Thinning out masses before they wake the Object | Not used. URLs whose mark does not match are refused at the entrance. For URLs that match, Place counts who sends too much |
| Workers AI | Added inside Cloudflare | Telling what is on a picture that was sent. Leaving a judgement to it without registering with an outside AI | Not used. Judgements are asked for outside with `call` |
| Browser Run | Added inside Cloudflare | Sending a graph as a picture or PDF | Not used |
| Client certificates | Registration or money (a domain of your own) | The secret is not in the path of the URL | The secret is in the path |
| Tunnel | Registration or money | Reaching equipment at home from here | Not used. A relaying device is placed inside |
| Containers | Registration or money (paid plan only) | Work that does not fit into a Worker, such as staying connected to an outside MQTT | Not used |

## 18. What does not run yet, and what is on trial

### Not yet (not built. All of them after the form is decided)

| What | Chapter |
|---|---|
| Handing out the files of the Console in a form that is not counted | 12 |
| Undoing, in the Console, that the installation went back to an earlier moment | 14 |

What has its form decided (2027-01-02):

| What | Chapter |
|---|---|
| Correcting values, the history of changes, leaving hidden fields out of CSV and the API, too | 5.7 |
| Reports (tables worked out when looked at), keeping them as CSV at a set time | 5.8, 7 |
| What can be operated: told by the device, corrected by people. Switches and buttons on the Dashboard | 6.6, 12 |
| The role of operator | 10.1 |

### On trial (built in a small form and run. Not decided to go in)

| Chapter | What |
|---|---|
| 2 | Choosing the region (nearby, only within the EU) |
| 6, 12 | Definitions of what can be operated (written by people at the Worker, or reported by the device itself) and the operating screen drawn from them. The material is chapter 18 of [Methods for each function](research/methods-by-function.ja.md) (Japanese) |
| 7.1 | Events a person caused, such as a button, are not held back by the manual override (`person`) |
| 7.1 | Triggers: values of a time span, days of the month, sunrise and sunset, by hand |
| 7.2 | Actions: `keep`, `read`, `calc`, `ask`. `later` and `to` of `notify`. `data` of `check`. Secrets inside a URL |
| 7 | Reading values of other devices, or of several together, before the check ([material](research/judging-several-devices.ja.md), Japanese) |
| 7 | An action that gives or takes tags. A time within which a Command or a call is not repeated. Keeping the answer from the outside as a record. Summaries as one record for everything, or with a field for each tag ([check 42](research/check-42-five-uses.ja.md), Japanese) |
| 8 | The page that makes a browser the screen of a device |
| 10.2 | Writing the number of uses together. Listening to changes while staying connected. A page of one's own, shown under an API key and kept apart |
| 10.1 | Authentication (one Console URL, no authentication at first, admin and viewer, back with `RESET`). A third role (operator: can operate, cannot change settings) was added at the API only |
| 11 | Removing, putting right and writing down values. Returning an Automation to the settings before. A time limit for invited people |
| 16 | A daily cap for each device (what is over it is refused without a row being written). What one request uses up when many are sent was counted. The material is chapter 18 of [Methods for each function](research/methods-by-function.ja.md) (Japanese) |
| 14 | Going back to an earlier moment |

### In the earlier form, and not looked at again yet

These were not talked about when the decisions were made. Whether they go in is not decided, either.

| What | What it is |
|---|---|
| Manual override | For 15 minutes after a person moved something, Automations do not change that item |
| Gradual rollout | First one device, then a tenth, then all, widening by itself; going back if it fails |
| A device sends a small file | A still picture of a camera and so on |
| Waiting for approval | A new device is not accepted until a person approves it |
| Boards (chapter 8) | Putting some values in order and handing them to the screens of devices |

What else is missing, seen from the uses, is in chapters 5 and 6 of [Widening the use cases](research/use-case-catalog.ja.md) (Japanese). Everything that is missing is in the [list of gaps](research/gaps.ja.md) (Japanese). Material for adding parts of Cloudflare that are not used is in the second table of chapter 17.

## 19. What the owner of the project is asked to decide

There is no hurry. "The present form" is the one written in this document; some of it is not in the provisional body.

| What to decide | The present form | Other choices |
|---|---|---|
| How long the manual override lasts after a person moved something | 15 minutes. One for everything | Choosing it for each Automation |
| How far "Show" goes | Only putting values in order and handing them out. The device draws | The Console's side also makes the page that is shown |
| How long the Device URL of an unregistered device lasts | Not decided | From some minutes to 1 day |
| Whether an issued URL can be shown again | It cannot (shown once; only the hash is stored) | Store it encrypted and show it to admins |
| Where reports are sent outside | Not decided. They are kept as CSV inside HubShip (5.8) | Mail, spreadsheets outside and so on |

## 20. The five typical uses, written in these words

The condition for the end of stage 0 (chapter 11 of [Ideas for how to make it](vision-options.ja.md), Japanese). They are written in the form of chapters 1 to 6. What came of running them in the provisional body, and what is written here but could not be done, is in [check 42](research/check-42-five-uses.ja.md) (Japanese).

### Home

- The device with the button sends `{"press": "short"}` to the channel `button`. That record is the trigger of an Automation. Its action changes the settings of the devices with the tag "light" to `{"light": "on"}`.
- At 7 on weekdays, a Command `ir` goes to the device with the remote control. The trigger is a time. Not one value is collected.
- When a window stays open for 10 minutes, people are notified. When it closes, once more.
- The phone arrived at home. The Webhook from the phone is the trigger. Only from 17:00 to 06:00, the light of the front door is switched on.

### Farm

- Two thermometers in greenhouse 1 get the tag "greenhouse 1". Both send to the channel `climate`. When it has been above 32°C for 15 minutes, the settings of the fans are changed. When it falls below, they stop.
- When a thermometer breaks, the new one gets the same tag. Narrowed down by the tag, its records can be followed together with those before.
- People are notified, by name, of a device that went silent.

### Mountain

- A relaying device sends what its children have, together, some times a day. It connects with the identifier of each child, so each is a device of its own.
- They are sent with the times they were measured. Sending the same 6 hours twice does not double them.
- The interval of the children is changed with their settings (`{"interval": 600}`). It arrives in the answer to the relaying device.

### Shops

- Devices have the tags "screen" and "shop 2". The screens of all shops are pointed at with "screen", those of shop 2 with "shop 2" and "screen".
- Pictures are put into HubShip, and their URL is written into a value of the settings. If devices give their present state back, shops that have not changed yet are known. For another picture in shop 2 alone, set the screens of shop 2 after that.
- Daily summaries of the shops are written by an automation at a set time, as one record with one field for each shop.

### Factory

- The same program goes into twelve devices. There is one connection URL, and their identifiers differ, so they are registered as twelve. "A device was registered" is the trigger for giving them tags and settings.
- When a count arrives, the settings of the displays at work are changed. Only the last value has to arrive, so sync suits.
- When a record arrives that says a machine stopped, the factory's system is called. If it does not answer, it is tried again. If that fails, people are notified.
