# Reading runs and Events (draft)

This page is about where to look first when something does not work: what is kept where, and in which order to search for the cause.

- **For people who use it.** Open it when you need it.
- Causes by what you see are in [When things go wrong](pitfalls.md).

On this page

- [1. First: does it arrive?](#1-first-does-it-arrive)
- [2. Five places where something stays](#2-five-places-where-something-stays)
- [3. Reading Events](#3-reading-events)
- [4. Reading the runs of an Automation](#4-reading-the-runs-of-an-automation)
- [5. Looking on the side of the device](#5-looking-on-the-side-of-the-device)
- [6. The order of searching](#6-the-order-of-searching)
- [7. What does not stay](#7-what-does-not-stay)

## 1. First: does it arrive?

The problem is usually in one of three spots.

```text
 device ──(1)──▶ entrance ──(2)──▶ Workspace (values, reported state) ──(3)──▶ Automations, Console
```

| Spot | What to look at | If it is wrong here |
|---|---|---|
| (1) It does not arrive | "last seen" in the list of devices is old | The device, the Wi-Fi, the Device URL |
| (2) It arrives, but does not go in | "last seen" is recent, but no values or reported state appear | What is sent (field names, number or text) |
| (3) It goes in, but nothing moves | The values appear, but the Automation does not start | The settings of the Automation |

**Do not skip (1) and suspect (3).** It is common to work on an Automation for an hour and then find that the device was unplugged.

## 2. Five places where something stays

| Where | What | How long |
|---|---|---|
| **The list of devices** | When it was last seen. Whether it is connected. Whether it is offline | Now |
| **An opened device** | Reported state. Desired state (and whose setting applies). Commands and results. The Events of that device | The reported state is how it is now. Commands, 30 days after their expiry |
| **Events** | What devices reported, what HubShip detected, what people did. Who moved it | 90 days |
| **Runs of an Automation** | For each time it started, one line for each action. Why it did not do something | The last 50 |
| **Notifications** | What people were notified of. Also when a notification could not be delivered | The last 200 |

## 3. Reading Events

There are three kinds of Events, by where they come from.

| Who | For example | What it is |
|---|---|---|
| **A device reported it** | `press`, `boot`, `program-failed` | What the program of the device sent |
| **HubShip detected it** | Offline, online again, cut off for sending too much, values that did not go in, "it wants to come back", values that are too old | What HubShip noticed while watching |
| **A person did it** | Regenerated a Device URL, moved something, changed an Automation, added a person | Who it was stays, too (a person, an API key, an Automation) |

You will often see these:

| Event | Meaning | What to do |
|---|---|---|
| "went offline" / "online again" | It passed its offline timeout / it reports again | If it comes often: the offline timeout, or the signal |
| `boot`, again and again | It keeps restarting | Power, memory, the watchdog |
| "cut off" | More than 100 messages in 10 seconds | Where the program of the device sends |
| "values dropped" | Not a number, a field name against the rules, the 17th field and later in one message. It says which field, and why | What is sent. The device also sees it in `dropped` of the answer |
| "the value was too old to trigger an Automation" | A value from more than 15 minutes ago arrived, and an Automation watches that value. It says how many seconds ago it was | Normal for a device that stores up values. Send urgent ones at once |
| "asks to come back" | A device that lost its Device URL came with a Provisioning URL | If it is the real one, regenerate the Device URL of that device |
| "the same Device URL keeps reconnecting" | Within 30 minutes, a line with the same Device URL was replaced by a new one 3 times | Is the same Device URL in two devices? If there is only one, it is the signal (it connects again before the break was noticed) |
| "clock failed" | One of the jobs done at a set time (times and waits of Automations, watching for devices that go offline, tidying up) failed. It says where, and what | The other jobs go on. If it keeps happening at the same spot, switch that Automation off and look at its settings |

The same thing is not kept many times: sending too much, values that did not go in, values that were too old and a line that keeps reconnecting are kept once an hour for each device. **One line does not mean that it happened only once.**

## 4. Reading the runs of an Automation

```text
 Greenhouse is hot   started 12/25 14:32 (thermometer A, temp 33.1)
   1 desired   greenhouse 1, fan (2 devices): fan: on
   2 notify    "Temperature of greenhouse 1: 33.1°C"
 12/25 15:10 it was over
   after 1 desired   fan: off
   after 2 notify    "Temperature of greenhouse 1 is fine again"
```

- **Did it start?** If there is no line, the trigger was never met. Go through the trigger in the settings, one part at a time. Is the target (the tags) right? Is the field name right? Did it cross the threshold? Did it last for `for`? Was it already beyond it?
- **Where did it stop?** The reason is at the action where it stopped.

| On the screen (in the present build) | Meaning |
|---|---|
| `temp is 21.5: stopped` | The condition of `check` was not met. The value it looked at comes first. It works as it should |
| `…: then` / `…: else` | Which way `branch` went |
| `set: 2 device(s), 1 connected` | `desired`. The target is 2 devices, and 1 of them was connected. The other gets it when it next comes |
| `set: 0 device(s), 0 connected` | **The target is empty.** No device has all of those tags. This does not appear as an error. Look at the number |
| `; left alone, set by hand a moment ago: fan` | A person had just moved it (also with an API key, or an AI), so it was left alone (manual override). For 15 minutes |
| `; only a person may do this to: front door` | It has the mark "Manual only" |
| `waiting up to 10m` | `wait` began to wait |
| `the limit passed: stopped` / `: went on` | What it waited for did not happen. `onLimit` decides which way it goes |
| `it is so already` | It was already so, without waiting |
| `it is over` | It ended while it was waiting. The waiting run stops |
| `answered 200` | The other side answered a `call` |
| `… answered 503: again later` | The other service does not answer. It tries 3 more times, after 30, 60 and 90 seconds |
| `gave up after 4 tries: …` | It did not work. You get a notification, too |
| `this is 1200 s old: kept, nothing done` | The trigger was more than 15 minutes old (the number is an example) |
| `the Automation was changed` | Someone saved the Automation while it was running |
| `caused by a chain of Automations that is too long: stopped` | Automations form a circle (the chain depth reached 5) |
| `there is no "this": no device started it` | An Automation that started with a time or a Webhook named `"this"` as its target |

If you want to know why it does not start without changing the settings, run a **backtest.** It shows when it would have triggered in the last week.

## 5. Looking on the side of the device

The Console cannot see inside the device. Print two things to its output (serial).

| What | Library | What it tells you |
|---|---|---|
| The last trouble | `problem()` | Is it the Wi-Fi, the connection, or was it refused? |
| The code with which the line was closed | `closed()` | 4000 (the same Device URL), 4001 and 4002 (the wrong Device URL), 4008 (sends too much) |

Once it is mounted, you cannot see the output. **Let it send how it is as values and reported state** (signal, battery, free memory, version, number of restarts). See chapter 9 of [Making it hard to break](reliable.md).

## 6. The order of searching

1. In the list of devices, look at "last seen". If it is old, it is on the side of the device (chapter 5).
2. If it is recent, open the device and see whether the reported state and the values are what you expect. If not, it is what the device sends. Try sending the same with "Simulate the device" in the Console.
3. If they are right, look at the Events (chapter 3).
4. If an Automation is involved, look at its runs (chapter 4).
5. If you set something and it does not move, open the device and look at whose setting applies, and at the results of the Commands.
6. If there is nothing anywhere, look at how much was used today, in "Settings" in the Console. Is the allowance used up?

## 7. What does not stay

- **There is no record of each message.** Keeping every message of the devices would use up the "rows written" of the free allowance by itself. What stays is what changed (reported state, Events) and the values (gathered by the hour).
- Requests with a wrong Device URL stay nowhere, because they are refused without waking the Workspace. The Console does not say "wrong Device URL".
- The output (serial) of a device does not reach HubShip. Send what you want to see as an Event or as reported state.
- Runs before the last 50, and Events older than 90 days.

If you want to check messages one by one, use "Simulate the device". You see at once what was sent and what came back.
