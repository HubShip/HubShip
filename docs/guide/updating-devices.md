# Updating the programs of devices

You can replace the program of an installed device from afar. This is handy, but **a mistake can lose all your devices for good.** This page explains how a device finds its way back when you hand out a program that does not work, and how to hand out a new one in a staged rollout. Handing out small files such as pictures and sounds works the same way.

- **For people who use it.** The steps are in chapter 9 "Add more, and look after them" of [From beginning to end](tour.md).
- The page before: [More devices](fleet.md)
- The steps use the ESP32 (with the Arduino library) as the example.

On this page

- [1. Why from afar?](#1-why-from-afar)
- [2. What can happen](#2-what-can-happen)
- [3. What you hand out is a desired state](#3-what-you-hand-out-is-a-desired-state)
- [4. On the device: two slots, and accepting it for good](#4-on-the-device-two-slots-and-accepting-it-for-good)
- [5. Staged rollout](#5-staged-rollout)
- [6. Do not give it to another kind of device](#6-do-not-give-it-to-another-kind-of-device)
- [7. Do not break the way to replace it](#7-do-not-break-the-way-to-replace-it)
- [8. Handing out pictures and sounds](#8-handing-out-pictures-and-sounds)
- [9. When it does not work](#9-when-it-does-not-work)
- [10. Checklist](#10-checklist)

## 1. Why from afar?

- You find a mistake after you have installed it. You always do.
- When a security hole is found, you can close it without going there.
- Just fetching a device from a mountain, a factory or someone's home takes a day.

A device you cannot reach from afar **runs the program of the day you installed it, for ever.** Make sure it can be replaced before it leaves your desk.

## 2. What can happen

| What happens | Result | What prevents it |
|---|---|---|
| The connection breaks while receiving | Half a program | It goes on receiving from there. It does not switch until all has arrived (chapter 4) |
| The content is damaged on the way | It does not run | The name comes from the content. If they do not match, it is not used (chapter 3) |
| The new program starts and soon crashes | It restarts again and again | It goes back to the old program by itself (chapter 4) |
| The new program runs but does not connect | It can never be replaced again | It is not accepted until it has connected to the Worker (chapter 4) |
| It went to another kind of device | It does not work | Use a different name for each kind (chapter 6) |
| It went to all devices at once | All fail at the same time | Use a staged rollout (chapter 5) |

## 3. What you hand out is a desired state

1. In "Act" in the Console, put the file of the program into HubShip.
2. Choose the target (one device, a tag, all) and set: "this item (`program`) should be this file".
3. A device reports the name of the program it is running in `program` of its reported state. If it differs, the device comes to fetch the file.
4. After replacing it, the device reports the new name. The Console shows how many of how many devices are in sync.

- **The name of a file comes from its content** (`x` and a hash of the content). The same content has the same name. The device can check by itself that what arrived is not damaged.
- As it is a desired state, **it also reaches devices that were asleep, and devices added later.** You can clear it. Then the program set before it applies again.
- Putting and removing files takes "control and change". Handing them out takes "control" or more. Give replacing programs the mark "Manual only" (then an Automation or a leaked API key cannot do it).

## 4. On the device: two slots, and accepting it for good

An ESP32 can have two slots for programs. The new program is written into **the one that is not running.**

![While running in slot A, it receives the new program into slot B. It restarts in B, and accepts it for good if it can connect to HubShip. If it cannot, it goes back to A by itself](img/fig-slots.svg)

- **Not "it runs" but "it connected to the Worker" is what accepts it.** A program that runs but does not connect is the worst, because it also closes the way to replace it.
- A device that went back does not try the same program again. Otherwise it would go on installing it and use up the battery and the allowance. Set it again, and it tries once more.
- While receiving, the device works as usual.

> **Where the signal is weak**
> Even where small values get through, a large file such as a program may stall. Where there are several access points, let the device choose the strongest (chapter 9 of [Connecting a real board](board.md)).

## 5. Staged rollout

That it runs on the one device on your desk does not mean that it runs on the 100 devices out there. The signal, the power and the connected sensors differ.

**One first, then a tenth, then all.** When you hand out a program in the Console, this is how it goes from the start.

```text
 one ──(has it, and worked for 10 minutes)───▶ a tenth ──(the same)──▶ all
  │                                              │
  └── failed, went offline, or took too long ────┴──▶ stop. Those that got it are rolled
                                                      back. People are notified
```

| It goes on when | every device that got it reports "I have it" and has then worked for 10 minutes |
|---|---|
| **It stops when** | one of them reports that it failed (`program-failed`), goes offline, or does not make it in the set time |
| When it stops | those that got it are set to the old program again (rolled back). People are notified |
| By hand | you can stop it any time |

- Make the first one a device within your reach (tag `trial`).
- This is not only for programs. You can hand out a setting such as "measure every 10 seconds" in a staged rollout, too.

## 6. Do not give it to another kind of device

Give the program of a thermometer to the device of a fan, and the fan becomes a thermometer.

- A device refuses a program for another microcontroller. **It cannot recognise a program for another machine with the same microcontroller.**
- Use a different name for each kind (`temp-program`, `fan-program`). A device looks only at the one for its kind.
- Separate the kinds by tags as well (`esp32-temp-v2`). That makes it harder to choose the wrong target.

## 7. Do not break the way to replace it

When you write a new program, there are things **you must not change.**

| Do not change | If you do |
|---|---|
| Connecting to the Wi-Fi, connecting to HubShip | It cannot connect, so it goes back by itself. You have to hand it out again |
| Receiving programs (that part of the library) | It runs, connects and is accepted. After that, you can never replace it again |
| How the slots are divided | The place to write to no longer fits |
| Where the Device URL is remembered | It loses the Device URL and does not connect |

**Before you hand out a new program, check that you can replace it once more from that program.** On your desk, replace it twice in a row: 1.0 → 1.1 → 1.2.

Also keep the way to write it over a cable (USB). It is the last resort.

## 8. Handing out pictures and sounds

Pictures for the screen at the entrance and sounds to play work the same way. You and your device decide the names (`image`, `sound`).

- Set it for a tag, and once is enough for any number of devices. Screens you add later get it, too.
- An Automation can change it, triggered by a time of day or by an Event ("the opening picture at 9 in the morning").
- You cannot remove a file that is still handed out or named in an Automation.
- Files go into the same store as the values. Many large files fill the store (5 GB in all on the free plan). It does not suit large things such as videos.

## 9. When it does not work

| What you see | Where to look | Common cause |
|---|---|---|
| It never gets in sync | `program` in the reported state of the device. The Events | The device does not report `program`. The name differs. The signal is weak and receiving does not get on |
| `program-failed` appeared | The Events of that device | The new program crashed, or could not connect within 5 minutes. The old program is running |
| The staged rollout stopped at the first one | The reason (shown in the Console) | The first device was asleep and did not make it in time. Begin with one that is awake |
| It does not try, although you set it again | — | It does not try the same file again. A corrected program has other content, so its name differs, too. Hand that out |
| You cannot put a file | The room left in the store, a limit you set | The store is full. The number you set is reached |

## 10. Checklist

- [ ] Each device reports its present program in `program` of its reported state
- [ ] On your desk, you replaced it twice in a row (the way to replace it is not broken)
- [ ] You handed out a program that does not work on purpose, and saw the device go back by itself
- [ ] You use a different name for each kind
- [ ] Replacing programs has the mark "Manual only"
- [ ] You use a staged rollout, beginning with a device within your reach
- [ ] There still is a way to write it over a cable

Next: [Making it hard to break](reliable.md)
