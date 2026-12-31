# Terms (draft)

The terms of the guides and the Console, one line each. Also general terms such as JSON and HTTPS, and how to read one request and its response.

- **For people who use it.** A page to open when you need it.
- The names of Cloudflare's parts (Worker, Durable Object and so on) are in chapter 10 of [How it works behind the scenes](how-it-works.md).
- The guides are being moved to these terms. Until that is done, some pages still use the earlier wording; chapter 9 maps one to the other.

On this page

- [1. Reading one request](#1-reading-one-request)
- [2. HubShip terms](#2-hubship-terms)
- [3. Data and time](#3-data-and-time)
- [4. Control](#4-control)
- [5. Automations](#5-automations)
- [6. People, URLs and keys](#6-people-urls-and-keys)
- [7. General terms](#7-general-terms)
- [8. What other services call them](#8-what-other-services-call-them)
- [9. Earlier wording](#9-earlier-wording)

## 1. Reading one request

A device that reports periodically sends one request.

```text
request    POST https://<Worker hostname>/<Device URL path>
           {"msg": 12, "boot": 834112, "n": 41, "rows": {"ago": [300, 0], "temp": [21.5, 21.7]}, "state": {"fan": "off"}}

response   200
           {"msg": 12, "ack": 42, "kept": 42, "time": 1798000000, "every": 60, "desired": {"fan": "on"}}
```

| Part | How to read it |
|---|---|
| `POST` | An HTTP request that sends data |
| `https://<Worker hostname>` | Your own HubShip, over HTTPS |
| `/<Device URL path>` | Which device it is. This random path is what makes the Device URL secret |
| `msg: 12` | The number of this message. The response repeats it |
| `boot`, `n: 41` | The boot ID, and the sequence number of the first value (41) |
| `rows` | A table of values: "5 minutes ago 21.5, now 21.7" |
| `state` | The reported state of the device |
| `200` | Received |
| `ack: 42`, `kept: 42` | Acknowledged up to number 42. Persisted up to number 42 (the device may drop everything up to here) |
| `time` | The clock of the Worker |
| `every: 60` | The reporting interval: next time in 60 seconds |
| `desired` | The desired state. The device reports `fan` as `off`, so it starts the fan |

## 2. HubShip terms

| Term | Meaning |
|---|---|
| **HubShip Worker** | The program of HubShip, deployed to your own Cloudflare account. Devices and people connect to it |
| **Workspace** | Holds devices, data and Automations together. The unit for exporting and deleting. Nothing crosses from one Workspace to another |
| **Device** | One thing that reports: a microcontroller, a small computer, a program |
| **Tag** | A label on a device, used to address several devices at once |
| **Dataset** | Where values are stored. It continues when a device is replaced |
| **Event** | A record of something that happened: what a device reported, what HubShip detected, what a person did. Kept for 90 days |
| **Notification** | A message to people. It is kept in the Workspace and reaches the Console and every browser that allowed push notifications |
| **Board** | Several values, sorted, and sent to devices that have a display |
| **Console** | The web page where you manage devices, settings and operations |
| **Dashboard** | A separate web page, only for viewing charts |
| **Settings** | The tab of the Console for the whole installation: users, access, version, usage estimate |
| **Simulate a device** | Sends from the Console what a device would send, without a device |
| **Gateway** | A device that forwards the messages of devices that cannot reach the internet themselves. A device behind it is a child device |

## 3. Data and time

| Term | Meaning |
|---|---|
| **Value** | A number that keeps changing: temperature, humidity, power |
| **Field** | The name of a value (`temp`). Starts with a lowercase letter, up to 24 characters |
| **Record** | The values measured at the same time. One row |
| **Retention** | How long values are kept. Set for each Dataset |
| **Age** (`ago`) | The seconds from measuring to sending. Sent instead of a timestamp |
| **Sequence number** (`n`) | One number for each row of values, so that the same row is not stored twice |
| **Boot ID** (`boot`) | A number that tells that the device restarted and counts from 1 again |
| **Acknowledged** (`ack`), **persisted** (`kept`) | The Worker's response. A device keeps its values until they are persisted |
| **Raw data** | The values one by one. Kept for 90 days by default |
| **Hourly aggregate** | For each hour: count, minimum, maximum, sum. Kept permanently |
| **Time zone** | The time zone of a Workspace (`Asia/Tokyo`). It decides where a day begins, and when scheduled Automations run |
| **Reporting interval** (`every`) | How many seconds between messages of a device. The Worker sets it |
| **Offline timeout** | When a device has not reported for longer than this, it counts as offline |
| **Online, offline** | Whether a device keeps reporting or has stopped. Decided from the time it was last seen |

## 4. Control

| Term | Meaning |
|---|---|
| **Desired state** (`desired`) | What the device should be. It holds until it is cleared. It also reaches devices that were asleep, and devices added later |
| **Reported state** (`state`) | What the device reports about itself |
| **In sync** | The desired state and the reported state have the same value under the same name |
| **Command** | A one-time instruction. It has an expiry. The device executes it only once |
| **Expiry** (TTL) | How long a Command stays valid. 60 seconds by default |
| **Target** | Which devices are meant: all, a tag, one device, or the device that triggered it |
| **Keep overrides** (`keep`) | When you set something for a tag, devices that were set individually stay as they are |
| **Clear** | Remove a desired state. What was set before it applies again |
| **Staged rollout** | One device first, then a tenth, then all. If it fails, it stops and rolls back |
| **Manual only** | What carries this flag cannot be done by Automations, API keys or an AI |
| **Manual override** | For 15 minutes after a person controlled something, Automations do not change it |

## 5. Automations

| Term | Meaning |
|---|---|
| **Automation** | Settings that define a trigger, conditions and the actions that follow |
| **Trigger** (`when`) | The condition. Either something that lasts (a value, a reported state, a device being offline) or something that happens (an Event, a schedule, a Webhook) |
| **Condition** | What is checked after the trigger. If it does not hold, the actions do not run |
| **Action** | One thing it does: notify, control, wait, check, branch, call |
| **On clear** (`after`) | What to do when a lasting condition has ended |
| **Threshold** | The number a value is compared with (`above: 32`) |
| **Duration** (`for`) | It triggers only after the condition has lasted this long |
| **Hysteresis** (`back`) | How far a value must return from the threshold before the condition counts as ended |
| **Cooldown** (`calm`) | It ends only after the condition has been clear for this long |
| **Run** | The log of what an Automation did, or why it did not. One line for each Action |
| **Backtest** | Before saving, see when it would have triggered in the last week |
| **Webhook** (`hook`) | Another service or a phone calls the Automation's own URL and triggers it |
| **Chain depth** | How often something an Automation caused has triggered an Automation again. It stops at 5 |

## 6. People, URLs and keys

| Term | Meaning |
|---|---|
| **Cloudflare account owner** | Whoever holds the Cloudflare account that HubShip is deployed to. Deploys, updates and can reset (take the Console back to its first state) |
| **Admin** | Uses the Console and can do everything in it |
| **Viewer** | Can only view |
| **Role** | What a person may do in the Console: admin, viewer. People have one when authentication is on |
| **Authentication** | Checking who uses the Console, with passkeys. It is off at first, and whoever knows the Console URL can do everything |
| **Passkey** | Replaces a password. You sign in with the fingerprint or face check of your phone or computer. The secret stays inside it |
| **Invite link** | A one-time link with which a person creates their own passkey |
| **Console URL** | The URL of the Console. It contains a long random part and is a secret |
| **Device URL** | The URL one device sends to. It tells which device it is. It is a secret |
| **Provisioning** | Registering a device. Covers manual provisioning (you create the device in the Console and write its Device URL into it), auto-provisioning and pairing |
| **Provisioning URL** | The URL used for auto-provisioning: a device calls it once and receives its own Device URL |
| **Webhook URL** | A URL that triggers one Automation from outside |
| **API key** | With it, your own program reads a Workspace, or controls devices in it |
| **Secret** | The key of another service, stored in HubShip. Kept encrypted and never shown again |
| **Allowed hosts** | The outside services that an Automation may call. An admin allows them |
| **Regenerate** | Issue a new URL or key. The old one stops working at once. Names and data continue |

## 7. General terms

| Term | Meaning |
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

| HubShip | Also called |
|---|---|
| Desired state, reported state | Device shadow, device twin |
| Command | Direct method, job, downlink, RPC |
| Value | Telemetry, data point |
| Event | Event |
| Dataset | Channel, feed, time series |
| Workspace | Project, tenant, namespace |
| Tag | Group, attribute |
| Automation | Rule, rules engine, workflow |
| OTA update | FOTA |
| Staged rollout | Canary |
| Provisioning URL | Zero-touch enrolment, claim code |
| Gateway | Relay, bridge |
| Persistent connection / periodic reporting | Always connected (such as MQTT) / polling |
| Offline | Missing heartbeat |

## 9. Earlier wording

Pages that have not been moved yet use the words on the left.

| Earlier wording | Term |
|---|---|
| Place, Namespace | Workspace |
| The screen, the screen for values | Console, Dashboard |
| The door | Console URL |
| Small device | Device |
| Key of a device | Device URL |
| Joining key, to join | Provisioning URL, to provision |
| Workflow, step | Automation, action |
| Key of a Workflow | Webhook URL |
| Key of an app | API key |
| Notice | Notification |
| Relay | Gateway |
| Talks, silent | Reports, offline |
| Pace, time it may be silent | Reporting interval, offline timeout |
| Running number, mark of the start | Sequence number, boot ID |
| Heard, written | Acknowledged, persisted |
| Single values, summary | Raw data, hourly aggregate |
| As it should be | In sync |
| Take back | Clear |
| Little by little | Staged rollout |
| Only by hand, give way | Manual only, manual override |
| What starts it, line, the way back, calm | Trigger, threshold, hysteresis, cooldown |
| Trying it on the past | Backtest |
| Owner | Cloudflare account owner, admin |
| Level | Role |
| Registration URL, invitation link | Invite link |
| Name (of a value) | Field |
| Install, go back to the version before | Deploy, roll back |
