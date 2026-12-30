# Reading runs and Events (draft)

This page is about where to look first when something does not work: what is kept where, and in which order to search for the cause.

- **For people who use it.** Open it when you need it.
- Causes by what you see are in [When things go wrong](pitfalls.md).

On this page

- [1. First: does it arrive?](#1-first-does-it-arrive)
- [2. Five places where something stays](#2-five-places-where-something-stays)
- [3. Reading Events](#3-reading-events)
- [4. Reading the runs of a Workflow](#4-reading-the-runs-of-a-workflow)
- [5. Looking on the side of the device](#5-looking-on-the-side-of-the-device)
- [6. The order of searching](#6-the-order-of-searching)
- [7. What does not stay](#7-what-does-not-stay)

## 1. First: does it arrive?

The problem is usually in one of three spots.

```text
 device ──(1)──▶ entrance ──(2)──▶ place (values, State) ──(3)──▶ Workflows, screen
```

| Spot | What to look at | If it is wrong here |
|---|---|---|
| (1) It does not arrive | "Last heard" in the list of devices is old | The device, the Wi-Fi, the address, the key |
| (2) It arrives, but does not go in | "Last heard" is recent, but no values or State appear | What is sent (names, number or text) |
| (3) It goes in, but nothing moves | The values appear, but the Workflow does not start | The settings of the Workflow |

**Do not skip (1) and suspect (3).** It is common to work on a Workflow for an hour and then find that the device was unplugged.

## 2. Five places where something stays

| Where | What | How long |
|---|---|---|
| **The list of devices** | When it was last heard. Whether it is connected. Whether it is silent | Now |
| **An opened device** | State. Desired state (and whose word holds). Commands and results. The Events of that device | State is how it is now. Commands, 30 days after their time limit |
| **Events** ("What happened" on the screen) | What devices said, what the place noticed, what people did. Who moved it | 90 days |
| **Runs of a Workflow** | For each time it started, one line for each Step. Why it did not do something | The last 50 |
| **Notices** | What people were told. Also when a notice could not be delivered | The last 200 |

## 3. Reading Events

There are three kinds of Events, by who said them.

| Who | For example | What it is |
|---|---|---|
| **A device said it** | `press`, `boot`, `program-failed` | What the program of the device sent |
| **The place noticed it** | Silent, back, cut off for talking too much, values that did not go in, "it wants to come back", values that are too old | What HubShip noticed while watching |
| **A person did it** | Changed a key, moved something, changed a Workflow, invited someone | Who it was stays, too (the owner, an invited person, an app, a Workflow) |

You will often see these:

| On the screen | Meaning | What to do |
|---|---|---|
| "silent" / "back" | It passed the time it may be silent / it talks again | If it comes often: the time it may be silent, or the signal |
| `boot`, again and again | It keeps restarting | Power, memory, the watchdog |
| "cut off" | More than 100 messages in 10 seconds | Where the program of the device sends |
| "values dropped" | Not a number, a name against the rules, the 17th name and later in one message. It says which name, and why | What is sent. The device also sees it in `dropped` of the answer |
| "too old to start" | A value from more than 15 minutes ago arrived, and a Workflow watches that value. It says how many seconds ago it was | Normal for a device that stores up values. Send urgent ones at once |
| "asks to come back" | A device that lost its key came with a joining key | If it is the real one, give that device a new key |
| "same key twice" | Within 30 minutes, a line with the same key was replaced by a new one 3 times | Is the same key in two devices? If there is only one, it is the signal (it connects again before the break was noticed) |
| "clock failed" | One of the jobs done at a set time (times and waits of Workflows, watching for silence, tidying up) failed. It says where, and what | The other jobs go on. If it keeps happening at the same spot, switch that Workflow off and look at its settings |

## 4. Reading the runs of a Workflow

```text
 Greenhouse is hot   started 12/25 14:32 (thermometer A, temp 33.1)
   1 desired   greenhouse 1, fan (2 devices): fan: on
   2 notify    "Temperature of greenhouse 1: 33.1°C"
 12/25 15:10 it was over
   after 1 desired   fan: off
   after 2 notify    "Temperature of greenhouse 1 is fine again"
```

- **Did it start?** If there is no line, what starts it was never so. Go through the settings one by one. Are the tags right? Is the name of the value right? Did it cross the line? Did it last for `for`? Was it already beyond it?
- **Where did it stop?** The reason is at the Step where it stopped.

| On the screen (in the present build) | Meaning |
|---|---|
| `temp is 21.5: stopped` | The condition of `check` was not met. The value it looked at comes first. It works as it should |
| `…: then` / `…: else` | Which way `branch` went |
| `set: 2 device(s), 1 connected` | `desired`. There are 2 devices, and 1 of them was connected. The other gets it when it next comes |
| `set: 0 device(s), 0 connected` | **There is nobody.** No device has all of those tags. This does not appear as an error. Look at the number |
| `; left alone, set by hand a moment ago: fan` | A person had just moved it (also with the key of an app, or an AI), so it gave way. For 15 minutes |
| `; only a person may do this to: front door` | It has the mark "Only by hand" |
| `waiting up to 10m` | `wait` began to wait |
| `the limit passed: stopped` / `: went on` | What it waited for did not happen. `onLimit` decides which way it goes |
| `it is so already` | It was already so, without waiting |
| `it is over` | It ended while it was waiting. The waiting run stops |
| `answered 200` | The other side answered a `call` |
| `… answered 503: again later` | The other service does not answer. It tries 3 more times, after 30, 60 and 90 seconds |
| `gave up after 4 tries: …` | It did not work. You get a notice, too |
| `this is 1200 s old: kept, nothing done` | What started it was more than 15 minutes old (the number is an example) |
| `the Workflow was changed` | Someone saved the Workflow while it was running |
| `caused by a chain of Workflows that is too long: stopped` | Workflows form a circle (the depth reached 5) |
| `there is no "this": no device started it` | A Workflow that started with a time or a call from outside named `"this"` as its target |

If you want to know why it does not start without changing the settings, **try it on the past.** It shows when it would have started in the last week.

## 5. Looking on the side of the device

The screen cannot see inside the device. Print two things to its output (serial).

| What | Library | What it tells you |
|---|---|---|
| The last trouble | `problem()` | Is it the Wi-Fi, the connection, or was it refused? |
| The code with which the line was closed | `closed()` | 4000 (the same key), 4001 and 4002 (the wrong key), 4008 (talks too much) |

Once it is installed, you cannot see the output. **Let it send how it is as values and State** (signal, battery, free memory, version, number of restarts). See chapter 9 of [Making it hard to break](reliable.md).

## 6. The order of searching

1. In the list of devices, look at "Last heard". If it is old, it is on the side of the device (chapter 5).
2. If it is recent, open the device and see whether the State and the values are what you expect. If not, it is what the device sends. Try sending the same with "Send in its place" on the screen.
3. If they are right, look at the Events (chapter 3).
4. If a Workflow is involved, look at its runs (chapter 4).
5. If you said something and it does not move, open the device and look at whose word holds, and at the results of the Commands.
6. If there is nothing anywhere, look at how much was used today, in "Everything" on the screen. Is the allowance used up?

## 7. What does not stay

- **There is no record of each message.** Keeping every message of the devices would use up the "rows written" of the free allowance by itself. What stays is what changed (State, Events) and the summaries (values).
- Requests with a wrong key stay nowhere, because they are refused without waking the place. The screen does not say "wrong key".
- The output (serial) of a device does not reach HubShip. Send what you want to see as an Event or as State.
- Runs before the last 50, and Events older than 90 days.

If you want to check messages one by one, use "Send in its place". You see at once what was sent and what came back.
