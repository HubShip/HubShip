# How connections work (draft)

When does a device talk, and when do instructions arrive? This page shows how time passes on the two roads, staying connected and visiting. It explains "heard" and "written", which keep values from being lost, and why the numbers are 60 seconds, 10 minutes, 15 minutes and 1 hour.

- **For people who use it.** With a library, the library does everything written here. Read this when you want to know why an instruction is late, a value is missing or a device is cut off, or when you write the program without a library.
- The page before: [Four ways to move things](control.md)
- Everything a message can hold is in chapter 4 of the [draft of the specification](../spec.md).

On this page

- [1. One round trip carries everything](#1-one-round-trip-carries-everything)
- [2. Staying connected](#2-staying-connected)
- [3. Visiting](#3-visiting)
- [4. Which one to choose](#4-which-one-to-choose)
- [5. The Worker decides the pace](#5-the-worker-decides-the-pace)
- [6. "Heard" and "written": the promise that no value is lost](#6-heard-and-written-the-promise-that-no-value-is-lost)
- [7. What "silent" means](#7-what-silent-means)
- [8. When it is cut off, when it is refused](#8-when-it-is-cut-off-when-it-is-refused)
- [9. The reasons for the numbers](#9-the-reasons-for-the-numbers)
- [10. The order, if you write it yourself](#10-the-order-if-you-write-it-yourself)
- [11. When it does not work](#11-when-it-does-not-work)

## 1. One round trip carries everything

The message a device sends and the answer it gets have the same form on both roads. **It brings everything it has to say, and takes home everything that was waiting.**

![The device sends values, how it is now, Events and the Commands it has done. The answer holds how far it was heard, the clock and the pace, the desired state, and the Commands still to do](img/fig-round-trip.svg)

Any part may be left out. Parts that are not known are skipped. That is why a device with an old program and a new Worker can talk.

## 2. Staying connected

It connects to `wss://<address>/<key>` with a WebSocket.

![A device that stays connected. When it connects, the clock, the pace, the desired state and the waiting Commands arrive. It sends values every 60 seconds. What is changed on the screen arrives in about a second](img/fig-stay.svg)

- **What changed arrives at once.** Desired state, Commands and what to show on a screen come over this line as soon as they change.
- Right after connecting, everything that should be so now, and the Commands not yet done, arrive. **The device does not have to remember what was before.**
- Lines break. The Wi-Fi drops, the router restarts, something is replaced at Cloudflare. The libraries connect again, waiting a little longer each time. Once connected, everything arrives again.
- When a second line connects with the same key, the first is cut. If the same key is in two devices, they keep cutting each other off.
- Moving HubShip to a new version does not cut the lines.

While nobody talks, the place inside the Worker sleeps. **The line stays connected even while it sleeps.** The device cannot tell the difference. Talk to it, and it wakes and answers.

## 3. Visiting

It sends a POST to `https://<address>/<key>`.

![A device that visits. What is changed on the screen while it sleeps is kept waiting. It wakes every 10 minutes, sends its values, and gets it with the answer. It tells the result the next time it wakes](img/fig-visit.svg)

- **Instructions arrive when it next comes.** They are late by at most the time between two visits.
- Once it has the answer, it can disconnect and sleep at once.
- It tells the result (State) on the next visit. "As they should be" on the screen is one visit late. If you are in a hurry, send once more after moving something.

## 4. Which one to choose

The key and the form of the messages are the same. You change from one to the other by rewriting the beginning of the address in the program.

| | Staying connected | Visiting |
|---|---|---|
| Until an instruction arrives | About a second | Until it next comes |
| Power | The Wi-Fi stays on | Only while sending |
| Free allowance (one device talking every minute) | At the entrance, 1 when it connects. Requests to the place: **1 for 20 messages** (about 72 a day) | Each message counts 1 at the entrance and 1 at the place (**1,440 of each a day**) |
| How often values are written | Together, once an hour | Each time it comes |
| Suits | Devices with mains power. Devices that are moved. Screens | Devices that sleep on a battery. Devices that only measure |

> **Do not let a device that visits talk at short intervals**
> A device that sends a POST every minute uses 1.4% of the day's allowance at the entrance (100,000) by itself. Counting the entrance alone, 70 devices use it up. Rows written run out sooner: with two values, at about 20 devices (chapter 4 of [Money and the free allowance](costs.md)). If it has mains power, let it stay connected. On a battery, measure often and send together (every 10 minutes makes 144 a day).

## 5. The Worker decides the pace

How often to talk (`every`, in seconds) comes with the answer. The device follows it. At first it is 60 seconds.

- If "every 60 seconds" is fixed in the program of the device, you have to rewrite the program to change it. You would have to go and fetch a device on a mountain or in a factory.
- You can change it on the screen, for one device, a group or all (it is a desired state).
- If the free allowance gets short, slow the pace down. Speed it up only when you want to look closely.

**How often it measures and how often it talks are separate.** The device may decide how often it measures (every minute, and talk every 10). Each value says how many seconds ago it was measured.

## 6. "Heard" and "written": the promise that no value is lost

Send values with a running number (`n`), and the answer holds two numbers.

| In the answer | Meaning | What the device does |
|---|---|---|
| `ack` (heard) | Received up to here | It need not send the same again |
| `kept` (written) | Written up to here, to where it does not vanish | **It may let go up to here** |

**The device does not let go of a value until "written" comes.**

Why two? If each value of a connected device were written as it arrives, the "rows written" of the free allowance would soon be used up (one device every minute: 1,440 rows a day). So the Worker keeps received values in hand and **writes them together once an hour** (24 times a day; as the allowance counts, about 96 rows for one value). In between, they are "heard, but not yet written".

![Send value 41, and the answer says heard 41, written 40. After an hour they are written together, the answer says written up to 100, and the device lets go up to 100](img/fig-kept.svg)

Now and then, the place inside the Worker is suddenly started anew and forgets the values it had in hand. Even then nothing is lost, because the device still has them.

| What happens | What comes of it |
|---|---|
| The answer does not arrive, and the device sends the same value again | The number shows it. It does not go in twice |
| The Worker forgot values it had only heard | The number of the next message shows the gap. The Worker answers "heard up to here", and the device sends again from there |
| The device has more than it can hold | It throws away the oldest. It says so (`have`), so the Worker does not wait for them |
| The device restarted and lost its numbers | The mark of the start (`boot`) changes. Counting begins again at 1 |

- Values of a device that visits are written when they come. "Written" in the answer moves on at once.
- Sending without a number (`now`) is outside this promise. If the answer does not arrive, that value is gone.
- How much a device can hold depends on its memory. The sample for a sleeping device holds 240 (measuring every minute, 4 hours).

## 7. What "silent" means

HubShip notices when a device stops talking.

- **The time it may be silent** is at first 5 times its pace (at least 10 minutes). You can change it for each device (30 seconds to 30 days).
- When it has passed, "silent" stays among the Events. It can start a Workflow. When the device talks again, it is "back".
- **A broken line alone is not silence.** A broken line is usually back soon. If each break sent a notice, nobody would look at them any more.

| Device | A guide for the time it may be silent |
|---|---|
| Stays connected, every minute | As it is at first (10 minutes) |
| Sends every 10 minutes | 50 minutes (as it is at first). Where the signal is poor, 2 hours |
| Sends once a day | 2 days |

## 8. When it is cut off, when it is refused

The Worker sometimes cuts a device off. A number says why.

| Staying connected (close code) | Meaning | What the device does |
|---|---|---|
| 4000 | A new connection came with the same key | If it did not connect again itself, the same key is in two devices |
| 4001, 4002 | The key was changed, the device was removed | Connecting again is refused, too. A person puts in the new key |
| 4003 | It was moved to another place | Connect again to the same address. It leads to the new place |
| 4008 | It talks too much (more than 100 messages in 10 seconds) | Wait, then connect again |
| 1009 | A message is too large (more than 16,000 characters) | Split it |

| Visiting (HTTP status) | Meaning | What the device does |
|---|---|---|
| 429 | It talks too much | Wait for the seconds in `retry` of the answer |
| 503 | Today's free allowance is used up | Wait for the seconds in `retry`. Hold on to the values |
| 404 | The key is wrong, it was removed, or it waits for a yes | The same however often it tries. A person looks |

With a wrong key, the answer is the same "not there" as for any unknown path. Nobody outside should be able to tell a nearly right key from a wholly wrong one.

**Cloudflare may refuse before the Worker of HubShip runs.** That happens when the day's allowance at the entrance is used up (error 1027), and when a request is caught by the check for "looks like a browser", which is always on at the free address (error 1010). These answers are not JSON. The device should not be upset by an answer of another form, but wait and try again.

## 9. The reasons for the numbers

| Number | Of what | Why |
|---|---|---|
| 60 seconds | The pace at first | Values of a room or a field are rarely needed more often. For devices that stay connected, even 100 fit in the free allowance |
| 5 times the pace, at least 10 minutes | The time it may be silent | One or two gaps are normal. After five in a row, something is wrong |
| 15 minutes | Older values start no Workflow | So that yesterday's values, stored up and sent, do not run the fan today |
| 1 hour, 240 values | How long values are gathered before they are written | For a device every minute, 24 times a day (about 96 rows as the allowance counts). Written one by one: 1,440 rows |
| 16,000 characters | The size of one message | What the Worker can keep in hand for each line |
| 100 messages in 10 seconds | Talking too much | So that one device running wild does not use up everybody's allowance |
| 60 seconds | The time limit of a Command at first | What would be a nuisance if done late was taken as the first case |

## 10. The order, if you write it yourself

If you write it without the libraries (Arduino, JavaScript, Python), do it in this order.

1. When you measure, give the value a running number and put it into a store of your own. Do not keep the time of day, but make sure that you can count how many seconds have passed since.
2. When you talk, send what is in the store and not yet "heard", with its numbers and "how many seconds ago". Add State, Events and the Commands you have done.
3. Remove everything up to "written" in the answer from the store.
4. Look at the desired state in the answer, and change what differs. After that, change the State.
5. Look at the numbers of the Commands in the answer, and do only those not yet done. Put the results into the next message.
6. Wait for the pace in the answer (`every`). If refused, wait for `retry`. If there is no answer, wait a little longer each time (and add a small random amount).
7. When the store is full, throw away the oldest and say so.

Say who you are (`User-Agent`). Do not send under the bare name of a tool (chapter 8).

## 11. When it does not work

| What you see | Where to look | Common cause |
|---|---|---|
| It does not connect | The last trouble on the side of the device (`problem()` in the libraries) | The Wi-Fi. The beginning of the address (`wss://` or `https://`). A slip in copying the key (the answer is "not there") |
| It connects and is cut, again and again | The close code | With 4000, the same key is in two devices |
| Instructions arrive late | The road of the device | It visits. They do not arrive before it comes |
| "Silent" appears again and again | The time it may be silent, and how often the device sends | The time is shorter than the time between two messages |
| Values are missing here and there | How they are sent | Sent with `now` (they can be lost). The store of the device is smaller than the time without a connection |
| The same value goes in twice | How they are sent | No running number. The device restarted and did not change `boot` |
| Nothing is taken until some hour | The amount used, in "Everything" on the screen | The free allowance is used up. It comes back at 00:00 UTC ([Money and the free allowance](costs.md)) |

Next: [Connecting a board](board.md)
