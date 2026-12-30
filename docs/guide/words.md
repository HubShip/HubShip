# Words (draft)

The words of the guides and the screen, one line each. Also words used elsewhere, such as JSON and HTTPS, and how to read one exchange of messages.

- **For people who use it.** A page to open when you need it.
- The names of Cloudflare's parts (Worker, Durable Object and so on) are in chapter 10 of [How it works behind the scenes](how-it-works.md).

On this page

- [1. Reading one exchange](#1-reading-one-exchange)
- [2. Words of HubShip](#2-words-of-hubship)
- [3. Words for values and time](#3-words-for-values-and-time)
- [4. Words for moving things](#4-words-for-moving-things)
- [5. Words for Workflows](#5-words-for-workflows)
- [6. Words for people and keys](#6-words-for-people-and-keys)
- [7. Words for communication (used elsewhere, too)](#7-words-for-communication-used-elsewhere-too)
- [8. What other services call them](#8-what-other-services-call-them)

## 1. Reading one exchange

A device that visits now and then sends once.

```text
sent       POST https://<address>/<key of the device>
           {"msg": 12, "boot": 834112, "n": 41, "rows": {"ago": [300, 0], "temp": [21.5, 21.7]}, "state": {"fan": "off"}}

answered   200
           {"msg": 12, "ack": 42, "kept": 42, "time": 1798000000, "every": 60, "desired": {"fan": "on"}}
```

| Part | How to read it |
|---|---|
| `POST` | A request of the kind "send" |
| `https://<address>` | Your own HubShip, over an encrypted road |
| `/<key of the device>` | Which device it is. This is the key |
| `msg: 12` | The number of this message. It comes back in the answer |
| `boot`, `n: 41` | The mark of this start of the device, and the running number of the first value (41) |
| `rows` | A table of values: "5 minutes ago 21.5, now 21.7" |
| `state` | What the device is like now |
| `200` | Received |
| `ack: 42`, `kept: 42` | Heard up to number 42. Written up to number 42 (the device may let go of everything up to here) |
| `time` | The clock of the Worker |
| `every: 60` | Next time in 60 seconds |
| `desired` | The desired state. The device's `fan` is `off`, so it starts the fan |

## 2. Words of HubShip

| Word | Meaning |
|---|---|
| **The HubShip Worker** | The program of HubShip, placed on your own Cloudflare account. Devices and people talk to it |
| **Place** (Namespace) | Holds devices, values and Workflows together. The unit for inviting people, exporting and removing. Nothing crosses from one place to another |
| **Device** | One thing that talks: a microcontroller, a small computer, a program |
| **Tag** (a "group" on the screen) | A mark on a device, used to mean several at once |
| **Dataset** | What values go into. It goes on when a device is replaced |
| **Event** | A record of something that happened: what a device said, what the place noticed, what a person did. Kept for 90 days |
| **Notice** | Telling people something. It stays in the place and reaches the screen and every browser that allowed notices |
| **Board** | Several values put in order and sent to the screens of devices |
| **The screen** | Where you handle devices, settings and operations |
| **The screen for values** | A separate screen, only for looking at graphs |
| **Everything** | The page of the screen for the owner only: people, settings, an estimate of the free allowance |
| **Send in its place** | Lets you send from the screen what a device would send, without a device |
| **Relay** | A device that carries the messages of devices that cannot reach the internet themselves |

## 3. Words for values and time

| Word | Meaning |
|---|---|
| **Value** | A number that keeps changing: temperature, humidity, power |
| **Name** | The name of a value (`temp`). Starts with a small letter, up to 24 characters |
| **Seconds ago** (`ago`) | The seconds from measuring to sending. Sent in place of a time |
| **Running number** (`n`) | One number for each value, so that the same value does not go in twice |
| **Mark of the start** (`boot`) | A number that says that the device restarted and counts anew |
| **Heard** (`ack`), **written** (`kept`) | The Worker's answer. A device keeps its values until they are "written" |
| **Single values** | The values one by one. Kept for 90 days at first |
| **Summary** | For each hour: how many, lowest, highest, sum. Kept for good |
| **Time zone** | How a place tells the time (`Asia/Tokyo`). It decides where a day begins, and when Workflows that go by the clock run |
| **Pace** (`every`) | How many seconds between messages of a device. The Worker sets it |
| **Time it may be silent** | When a device has not talked for longer than this, it counts as silent |

## 4. Words for moving things

| Word | Meaning |
|---|---|
| **Desired state** (`desired`) | "It should be so." Holds until it is taken back. It also reaches devices that were asleep, and devices added later |
| **State** | What the device says: "This is how it is now" |
| **As it should be** | The desired state and the State have the same value under the same name |
| **Command** | "Do this once." It has a time limit. The device does it only once |
| **Time limit** | How long a Command holds. 60 seconds at first |
| **Target** | Whom you mean: all, a tag, one device, or the device that started it |
| **Leave the exceptions** (`keep`) | When you tell a group, devices that were told something else stay as they are |
| **Take back** | Stop saying something. What was said before it holds again |
| **Little by little** | One device first, then a tenth, then all. If it fails, it stops and goes back |
| **Only by hand** | What carries this mark cannot be done by Workflows, apps or an AI |
| **Give way** | For 15 minutes after a person moved something, Workflows do not change it |

## 5. Words for Workflows

| Word | Meaning |
|---|---|
| **Workflow** | Settings that say what starts it and what is then done. Not the same as Cloudflare Workflows |
| **What starts it** (`when`) | The condition. Either something that lasts (a value, a State, silence) or something that happens (an Event, a time, a call from outside) |
| **Step** | One thing to do: tell, move, wait, check, branch, call |
| **When it is over** (`after`) | What to do when something that lasted has ended |
| **Line** | The number a value is compared with (`above: 32`) |
| **For how long** (`for`) | It starts only after it has lasted this long |
| **The way back** (`back`) | How far a value must return from the line before it counts as over |
| **Calm** (`calm`) | It ends only after it has been over for this long |
| **Run** | The record of what a Workflow did, or why it did not. One line for each Step |
| **Trying it on the past** | Before saving, see when it would have started in the last week |
| **From outside** (`hook`) | Another service or a phone calls the Workflow's own address and starts it |
| **Depth** | How often something a Workflow caused has started a Workflow again. It stops at 5 |

## 6. Words for people and keys

| Word | Meaning |
|---|---|
| **Owner** | The person who installed HubShip. Can do everything |
| **Invited person** | Someone the owner let into certain places |
| **Level** | What an invited person may do: look, use, or use and change |
| **Passkey** | In place of a password. You get in with the fingerprint or face check of your phone or computer. The secret stays inside it |
| **Set-up link** | A link that works once, shown when you install. It makes the owner's first passkey |
| **Invitation link** | An invited person makes their own passkey with it. Works once, for a week |
| **Key of a device** | How a device shows which one it is. It is the path of the address |
| **Joining key** | A key with which many devices each get a key of their own |
| **Key of a Workflow** | A key to start that one Workflow from outside |
| **Key of an app** | A key with which your own program looks at a place, or moves things in it |
| **Secret** | The key of another service, left in HubShip's care. Kept encrypted and never shown again |
| **Allowed hosts** | The outside services that a Workflow may call. The owner allows them |
| **A new key** | The old key stops working on the spot. The name and the records go on |

## 7. Words for communication (used elsewhere, too)

| Word | Meaning |
|---|---|
| **HTTPS** | Encrypted communication on the Web. It also checks that the other side is genuine |
| **WebSocket** (`wss://`) | A connection that stays open, over which either side can send at any time |
| **POST, GET** | Kinds of requests: send, fetch |
| **JSON** | A way to write names and values as text: `{"temp": 21.5}` |
| **200, 404, 429, 503** | Numbers of answers: received, not there, too much, not possible now |
| **Certificate** | What shows that the other side is genuine |
| **2.4 GHz and 5 GHz Wi-Fi** | Kinds of radio waves. Small microcontrollers often have only 2.4 GHz |
| **Microcontroller** | A small computer, such as an ESP32 |
| **Library** | A program that gathers work that is needed often. HubShip's libraries connect, store and retry for you |
| **Webhook** | A service calls an address you gave it when something happens |
| **CSV** | A table written as text with commas. Spreadsheets can open it |
| **Backoff** | Waiting longer each time you retry |
| **Watchdog** | Restarts a program that has stopped |

## 8. What other services call them

For reading the documents of other IoT services, or for moving from one to the other.

| HubShip | Common names |
|---|---|
| Desired state, State | Device shadow, device twin, desired / reported |
| Command | Direct method, job, downlink, RPC |
| Value | Telemetry, data point |
| Event | Event |
| Dataset | Channel, feed, time series |
| Place | Workspace, project, tenant |
| Tag | Group, attribute |
| Workflow | Rule, rules engine, automation |
| Updating the programs of devices | OTA, FOTA |
| Little by little | Staged rollout, canary |
| Joining key | Provisioning, zero-touch enrolment |
| Relay | Gateway |
| Staying connected / visiting | Always connected (such as MQTT) / polling |
| Silent | Offline, missing heartbeat |
