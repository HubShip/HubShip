# Making it hard to break (draft)

Connections break. Answers do not come. Clocks drift. Devices restart. **All of this will happen.** This page explains how to be ready for it: what the libraries take care of, and what is left to your own program. It also shows how to break things on purpose and see what happens.

- **For people who use it.** For those who write the program of a device.
- The page before: [Updating the programs of devices](updating-devices.md)

On this page

- [1. It comes down to five things](#1-it-comes-down-to-five-things)
- [2. While cut off: hold on](#2-while-cut-off-hold-on)
- [3. Trying again: wait longer each time](#3-trying-again-wait-longer-each-time)
- [4. No answer: sent twice, counted once](#4-no-answer-sent-twice-counted-once)
- [5. Clocks drift](#5-clocks-drift)
- [6. Restarting: what to do right after](#6-restarting-what-to-do-right-after)
- [7. Refused: wait as long as you are told](#7-refused-wait-as-long-as-you-are-told)
- [8. How to behave while cut off](#8-how-to-behave-while-cut-off)
- [9. Send how you are](#9-send-how-you-are)
- [10. Break it on purpose](#10-break-it-on-purpose)
- [11. Checklist](#11-checklist)

## 1. It comes down to five things

| What happens | How often | If you are not ready |
|---|---|---|
| **It is cut off** | Every day. The Wi-Fi, the router, the line | The values of that time are lost |
| **No answer comes** | Now and then. Sent, but did it arrive? | The same value goes in twice. A Command is done twice |
| **The clock drifts** | Always, in devices that sleep | Values go to the wrong time |
| **It restarts** | A power cut, the watchdog after a hang, a new program | It forgets its settings. Numbers repeat |
| **It is refused** | It sends too much, or the free allowance is used up | It keeps trying and is refused even more |

The libraries (Arduino, JavaScript, Python) are ready for all of them. If you write it yourself, check the five one by one.

## 2. While cut off: hold on

**Do not let go of a value until the Worker answers "persisted"** (chapter 6 of [How connections work](connection.md)). While cut off, values pile up in the store of the device.

Choose the size of the store by asking: for how long a break do I not want to lose anything?

```text
 time it can hold = how many fit in the store × time between measurements
 For example: 240 × 1 minute = 4 hours
```

| Where it stands | A guide |
|---|---|
| At home (the Wi-Fi drops now and then) | 1 hour |
| A device that stays connected | **At least a little over 1 hour.** The Worker persists values together once an hour. Until then it cannot let go |
| In a field, on a mountain (it can be cut off for half a day) | Half a day. Measure less often, so that fewer have to fit |

- When it is full, **throw away the oldest.** The newer values usually matter more. The Worker is told that they are gone.
- A device that sleeps keeps its store where sleep does not erase it (on an ESP32, `RTC_DATA_ATTR`). It vanishes when the power goes. If that matters, too, put it into the flash memory, but that wears out after a number of writes.
- Hold on to Events and the results of Commands in the same way, until the answer comes.

## 3. Trying again: wait longer each time

If it did not connect, wait 1 second, 2 seconds, 4 seconds and so on. Stop growing at a few minutes. Add a small random amount.

![The time before trying again grows: 1 second, 2, 4, 8. Trying again at once, over and over, uses up the allowance](img/fig-backoff.svg)

> **If you do not**
> A program that tries again at once whenever it fails, without a rest, sends thousands of times in a few seconds. If only the Wi-Fi is down, that does no harm. If you do it **while being refused** (chapter 7), you use up the free allowance yourself.
>
> It is also bad if all devices wait equally long. After a power cut, 100 devices come back together, fail together, and try again in the same second. The random amount spreads them out.

## 4. No answer: sent twice, counted once

After sending, the connection broke before the answer came. The device cannot know whether it arrived. **All it can do is send again.** That is why things are made so that arriving twice counts once.

| What | Known by | If it arrives twice |
|---|---|---|
| Value | Sequence number (`n`) | The second does not go in |
| Event | Boot ID, and number (`boot`, `id`) | The second is not kept. No Automation starts |
| Command | Number (`id`) | The device remembers which it has done, and does not do it |
| Desired state | — | The result is the same however often it arrives |

Sending without a number (`now`) is outside this protection. Use it only for trying things out, and for values you can afford to lose.

## 5. Clocks drift

- **Values are sent as "how many seconds ago".** The clock of the device does not have to know the time.
- Counting seconds while asleep is not exact. The sleep clock of an ESP32 drifts by several percent with the temperature. The device also sends how many seconds have passed since its last answer. The Worker compares this with its own clock and corrects a drift of up to about 20%.
- Leave what goes by the time of day, such as "on at 7 in the morning", to an Automation in the Worker. The device then needs no clock. If you need the time inside the device, use the clock of the Worker, which comes with the answer.

## 6. Restarting: what to do right after

| What to do | Why |
|---|---|
| Make a new boot ID (`boot`) | To say that the numbers begin at 1 again. The libraries do it |
| Send the whole reported state | So that it does not differ from the reported state the Worker has |
| Send the version of the program in the reported state | To see which devices are old |
| Send the Event `boot` | You can see later how often it restarted. If that grows, something is wrong with the power or the program |
| **Wait for the desired state** | On connecting, all of it arrives. The device does not have to remember its settings |

- Until it is connected, stay **on the safe side** (chapter 8).
- Use a watchdog in case it hangs. If `loop()` has not run for a while, the device restarts by itself.

## 7. Refused: wait as long as you are told

| Refusal | Meaning | What to do |
|---|---|---|
| Sends too much | More than 100 messages in 10 seconds | Wait for the seconds in the answer. Look at where the program sends |
| Today's allowance is used up | It waits for the free allowance to come back (00:00 UTC) | Wait for the seconds in the answer. **Hold on to the values** |
| The Device URL is wrong, it was removed | The same however often it tries | Slow down to about once an hour, and wait for a person to look |
| An answer of another form (HTML and so on) | Cloudflare refused it earlier | Try again, waiting longer each time |

**When refused, the worst thing to do is hurry.**

## 8. How to behave while cut off

Automations run inside the Worker. While cut off, they do not reach the device. Decide for each device what it does then.

| Device | When cut off |
|---|---|
| Heater, pump, valve | **It stops at a limit inside the device** (temperature, time). For "open for 5 minutes", the device counts the 5 minutes |
| Fan, light | It goes on as it was last set. Or it returns to the safe side after a set time |
| Lock | It stays closed. Opening is only a Command with a short expiry |
| Screen | It keeps showing what it showed last, with a small "not connected" |
| Sensor | It goes on measuring and stores the values |

> **Do not make "open" and "close" two Commands**
> If the connection breaks after "open the valve" and "close" does not arrive, the water keeps running. Send "open for 5 minutes", **with the end in it.** The device is the one that ends it.

## 9. Send how you are

If a device sends how it is itself along with its values, you can notice trouble before it stops.

| What to send | How | What it tells you |
|---|---|---|
| Signal strength | Value (`rssi`) | It is getting weaker: its position, or the access point |
| Voltage of the battery | Value (`battery`) | How long it will last. An Automation notifies you when it falls below a threshold |
| Time since it started | Value (`uptime`) | If it suddenly returns to 0, the device restarted |
| Free memory | Value (`heap`) | If it falls little by little, the device will stop one day |
| Version of the program | Reported state (`fw`) | Old devices |
| It restarted | Event (`boot`) | How often |

And always make **an Automation for going offline.** It is how you notice when a device can no longer tell you how it is.

## 10. Break it on purpose

Before you install it, make each of these happen on your desk. Look at the Console and the output of the device (serial) side by side.

| How to break it | What to look at |
|---|---|
| Unplug the Wi-Fi access point for 10 minutes | It comes back by itself. The values of that time fill the graph afterwards. No value is there twice |
| Unplug the device and plug it in again | It connects by itself. The LED or the fan returns to the desired state. The Event `boot` is there |
| While it is cut off, switch it on and off three times in the Console | When it is back, only the last one arrives |
| While it is cut off, send a Command, and reconnect after its expiry | It is not done. The Console says "expired" |
| Regenerate the Device URL of that device in the Console | The device can no longer connect. It does not hurry, but waits longer each time |
| Put the same Device URL into a second device | They cut each other off. You can tell from the output of the device |
| Set the reporting interval to 5 seconds in the Console | It sends every 5 seconds without a new program |
| Let it run overnight | No value is missing in the morning. The free memory has not gone down |

## 11. Checklist

- [ ] You chose the size of the store by how long it may be cut off
- [ ] The time before trying again grows, and has a random amount
- [ ] Values and Events have numbers (you use a library)
- [ ] After a restart, it sends its reported state and takes in the desired state
- [ ] When refused, it waits for the seconds it is told
- [ ] What is dangerous unless it stops, stops at a limit inside the device
- [ ] "Open" and "close" are one Command
- [ ] It sends its signal, battery and version. There is an Automation for going offline
- [ ] You went through chapter 10 once

Next: [Money and the free allowance](costs.md)
