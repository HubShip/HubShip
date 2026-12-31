# How connections work (draft)

When does a device report, and when do a desired state and Commands arrive? This page shows how time passes for the two kinds of connection, the persistent connection and periodic reporting. It explains "acknowledged" and "persisted", which keep values from being lost, and why the numbers are 60 seconds, 10 minutes, 15 minutes and 1 hour.

- **For people who use it.** With a library, the library does everything written here. Read this when you want to know why a desired state or a Command is late, a value is missing or a device is cut off, or when you write the program without a library.
- The page before: [Four ways to move things](control.md)
- Everything a message can hold is in chapter 4 of the [draft of the specification](../spec.md).

On this page

- [1. One round trip carries everything](#1-one-round-trip-carries-everything)
- [2. Persistent connection (staying connected)](#2-persistent-connection-staying-connected)
- [3. Periodic reporting (sending now and then)](#3-periodic-reporting-sending-now-and-then)
- [4. Which one to choose](#4-which-one-to-choose)
- [5. The Worker sets the reporting interval](#5-the-worker-sets-the-reporting-interval)
- [6. "Acknowledged" and "persisted": the promise that no value is lost](#6-acknowledged-and-persisted-the-promise-that-no-value-is-lost)
- [7. What "offline" means](#7-what-offline-means)
- [8. When it is cut off, when it is refused](#8-when-it-is-cut-off-when-it-is-refused)
- [9. The reasons for the numbers](#9-the-reasons-for-the-numbers)
- [10. The order, if you write it yourself](#10-the-order-if-you-write-it-yourself)
- [11. When it does not work](#11-when-it-does-not-work)

## 1. One round trip carries everything

The message a device sends and the answer it gets have the same form for both kinds of connection. **It brings everything it has to report, and takes home everything that was waiting.**

![The device sends values, its reported state, Events and the Commands it has done. The answer holds how far it was acknowledged, the clock and the reporting interval, the desired state, and the Commands still to do](img/fig-round-trip.svg)

Any part may be left out. Parts that are not known are skipped. That is why a device with an old program and a new Worker can communicate.

## 2. Persistent connection (staying connected)

It connects to `wss://<Worker hostname>/<Device URL path>` with a WebSocket.

![A device that stays connected. When it connects, the clock, the reporting interval, the desired state and the waiting Commands arrive. It sends values every 60 seconds. What is changed on the screen arrives in about a second](img/fig-stay.svg)

- **What changed arrives at once.** Desired state, Commands and what to show on a screen come over this line as soon as they change.
- Right after connecting, the whole desired state as it is now, and the Commands not yet done, arrive. **The device does not have to remember what was before.**
- Lines break. The Wi-Fi drops, the router restarts, something is replaced at Cloudflare. The libraries connect again, waiting a little longer each time. Once connected, everything arrives again.
- When a second line connects with the same Device URL, the first is cut. If the same Device URL is in two devices, they keep cutting each other off.
- Moving HubShip to a new version does not cut the lines.

While nothing is sent, the Workspace inside the Worker sleeps. **The line stays connected even while it sleeps.** The device cannot tell the difference. Send something, and it wakes and answers.

## 3. Periodic reporting (sending now and then)

It sends a POST to `https://<Worker hostname>/<Device URL path>`.

![A device that visits. What is changed on the screen while it sleeps is kept waiting. It wakes every 10 minutes, sends its values, and gets it with the answer. It reports the result the next time it wakes](img/fig-visit.svg)

- **A desired state and Commands arrive when it next comes.** They are late by at most the reporting interval.
- Once it has the answer, it can disconnect and sleep at once.
- It reports the result (the reported state) on the next visit. "In sync" in the Console is one visit late. If you are in a hurry, send once more after moving something.

## 4. Which one to choose

The Device URL path and the form of the messages are the same. You change from one to the other by rewriting the beginning of the URL in the program.

| | Persistent connection | Periodic reporting |
|---|---|---|
| Until a desired state or a Command arrives | About a second | Until it next comes |
| Power | The Wi-Fi stays on | Only while sending |
| Free allowance (one device reporting every minute) | At the entrance, 1 when it connects. Requests to the Workspace: **1 for 20 messages** (about 72 a day) | Each message counts 1 at the entrance and 1 at the Workspace (**1,440 of each a day**) |
| How often values are persisted | Together, once an hour | Each time it comes |
| Suits | Devices with mains power. Devices that are moved. Screens | Devices that sleep on a battery. Devices that only measure |

> **Do not let a device that reports periodically send at short intervals**
> A device that sends a POST every minute uses 1.4% of the day's allowance at the entrance (100,000) by itself. Counting the entrance alone, 70 devices use it up. Rows written run out sooner: with two values, at about 20 devices (chapter 4 of [Money and the free allowance](costs.md)). If it has mains power, let it stay connected. On a battery, measure often and send together (every 10 minutes makes 144 a day).

## 5. The Worker sets the reporting interval

How often to report (the reporting interval, `every`, in seconds) comes with the answer. The device follows it. At first it is 60 seconds.

- If "every 60 seconds" is fixed in the program of the device, you have to rewrite the program to change it. You would have to go and fetch a device on a mountain or in a factory.
- You can change it in the Console, for one device, a tag or all (it is a desired state).
- If the free allowance gets short, make the reporting interval longer. Shorten it only when you want to look closely.

**How often it measures and how often it reports are separate.** The device may decide how often it measures (every minute, and report every 10). Each value says how many seconds ago it was measured.

## 6. "Acknowledged" and "persisted": the promise that no value is lost

Send values with a sequence number (`n`), and the answer holds two numbers.

| In the answer | Meaning | What the device does |
|---|---|---|
| `ack` (acknowledged) | Received up to here | It need not send the same again |
| `kept` (persisted) | Stored up to here, where it does not vanish | **It may let go up to here** |

**The device does not let go of a value until "persisted" comes.**

Why two? If each value of a device that stays connected were persisted as it arrives, the "rows written" of the free allowance would soon be used up (one device every minute: 1,440 rows a day). So the Worker keeps received values in hand and **persists them together once an hour** (24 times a day; as the allowance counts, about 96 rows for one value). In between, they are "acknowledged, but not yet persisted".

![Send value 41, and the answer says acknowledged 41, persisted 40. After an hour they are persisted together, the answer says persisted up to 100, and the device lets go up to 100](img/fig-kept.svg)

Now and then, the part of the Worker that runs the Workspace is suddenly restarted and forgets the values it had in hand. Even then nothing is lost, because the device still has them.

| What happens | What comes of it |
|---|---|
| The answer does not arrive, and the device sends the same value again | The number shows it. It does not go in twice |
| The Worker forgot values it had acknowledged but not persisted | The number of the next message shows the gap. The Worker answers "acknowledged up to here", and the device sends again from there |
| The device has more than it can hold | It throws away the oldest. It reports that (`have`), so the Worker does not wait for them |
| The device restarted and lost its numbers | The boot ID (`boot`) changes. Counting begins again at 1 |

- Values of a device that reports periodically are persisted when they come. "Persisted" in the answer moves on at once.
- Sending without a number (`now`) is outside this promise. If the answer does not arrive, that value is gone.
- How much a device can hold depends on its memory. The sample for a sleeping device holds 240 (measuring every minute, 4 hours).

## 7. What "offline" means

HubShip notices when a device stops reporting.

- **The offline timeout** is at first 5 times its reporting interval (at least 10 minutes). You can change it for each device (30 seconds to 30 days).
- When it has passed, "went offline" stays among the Events. It can trigger an Automation. When the device reports again, it is "online again".
- **A broken line alone does not make it offline.** A broken line is usually back soon. If each break sent a notification, nobody would look at them any more.

| Device | A guide for the offline timeout |
|---|---|
| Persistent connection, every minute | As it is at first (10 minutes) |
| Sends every 10 minutes | 50 minutes (as it is at first). Where the signal is poor, 2 hours |
| Sends once a day | 2 days |

## 8. When it is cut off, when it is refused

The Worker sometimes cuts a device off. A number says why.

| Persistent connection (close code) | Meaning | What the device does |
|---|---|---|
| 4000 | A new connection came with the same Device URL | If it did not connect again itself, the same Device URL is in two devices |
| 4001, 4002 | The Device URL was regenerated, the device was removed | Connecting again is refused, too. A person puts in the new Device URL |
| 4003 | It was moved to another Workspace | Connect again to the same URL. It leads to the new Workspace |
| 4008 | It sends too much (more than 100 messages in 10 seconds) | Wait, then connect again |
| 1009 | A message is too large (more than 16,000 characters) | Split it |

| Periodic reporting (HTTP status) | Meaning | What the device does |
|---|---|---|
| 429 | It sends too much | Wait for the seconds in `retry` of the answer |
| 503 | Today's free allowance is used up | Wait for the seconds in `retry`. Hold on to the values |
| 404 | The Device URL is wrong, it was removed, or it waits for approval | The same however often it tries. A person looks |

With a wrong Device URL, the answer is the same "not there" as for any unknown path. Nobody outside should be able to tell a nearly right URL from a wholly wrong one.

**Cloudflare may refuse before the HubShip Worker runs.** That happens when the day's allowance at the entrance is used up (error 1027), and when a request is caught by the check for "looks like a browser", which is always on at the free URL (error 1010). These answers are not JSON. The device should not be upset by an answer of another form, but wait and try again.

## 9. The reasons for the numbers

| Number | Of what | Why |
|---|---|---|
| 60 seconds | The reporting interval at first | Values of a room or a field are rarely needed more often. For devices that stay connected, even 100 fit in the free allowance |
| 5 times the reporting interval, at least 10 minutes | The offline timeout | One or two gaps are normal. After five in a row, something is wrong |
| 15 minutes | Older values trigger no Automation | So that yesterday's values, stored up and sent, do not run the fan today |
| 1 hour, 240 values | How long values are gathered before they are persisted | For a device every minute, 24 times a day (about 96 rows as the allowance counts). Persisted one by one: 1,440 rows |
| 16,000 characters | The size of one message | What the Worker can keep in hand for each line |
| 100 messages in 10 seconds | Sending too much | So that one device running wild does not use up everybody's allowance |
| 60 seconds | The expiry of a Command at first | What would be a nuisance if done late was taken as the first case |

## 10. The order, if you write it yourself

If you write it without the libraries (Arduino, JavaScript, Python), do it in this order.

1. When you measure, give the value a sequence number and put it into a store of your own. Do not keep the time of day, but make sure that you can count how many seconds have passed since.
2. When you report, send what is in the store and not yet "acknowledged", with its numbers and "how many seconds ago". Add the reported state, Events and the Commands you have done.
3. Remove everything up to "persisted" in the answer from the store.
4. Look at the desired state in the answer, and change what differs. After that, change the reported state.
5. Look at the numbers of the Commands in the answer, and do only those not yet done. Put the results into the next message.
6. Wait for the reporting interval in the answer (`every`). If refused, wait for `retry`. If there is no answer, wait a little longer each time (and add a small random amount).
7. When the store is full, throw away the oldest and report it.

Say who you are (`User-Agent`). Do not send under the bare name of a tool (chapter 8).

## 11. When it does not work

| What you see | Where to look | Common cause |
|---|---|---|
| It does not connect | The last trouble on the side of the device (`problem()` in the libraries) | The Wi-Fi. The beginning of the URL (`wss://` or `https://`). A slip in copying the Device URL (the answer is "not there") |
| It connects and is cut, again and again | The close code | With 4000, the same Device URL is in two devices |
| A desired state or a Command arrives late | The kind of connection | Periodic reporting. It does not arrive before the device comes |
| "went offline" appears again and again | The offline timeout and the reporting interval of the device | The offline timeout is shorter than the reporting interval |
| Values are missing here and there | How they are sent | Sent with `now` (they can be lost). The store of the device is smaller than the time without a connection |
| The same value goes in twice | How they are sent | No sequence number. The device restarted and did not change `boot` |
| Nothing is taken until some hour | The amount used, under "Settings" in the Console | The free allowance is used up. It comes back at 00:00 UTC ([Money and the free allowance](costs.md)) |

Next: [Connecting a real board](board.md)
