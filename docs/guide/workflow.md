# Building Automations (draft)

"Notify me when it is above 32°C" takes one Automation. Built without a thought, though, it rings dozens of times in one night, or stays quiet on the day it matters. This page explains when an Automation starts and when it does not, and how to make it run just often enough.

- **For people who use it.** The steps are in chapters 5 and 6 of [From beginning to end](tour.md).
- The page before: [Designing values](data.md)
- An Automation here is a rule inside HubShip. It is not the part of Cloudflare called Workflows.

On this page

- [1. The shape of an Automation](#1-the-shape-of-an-automation)
- [2. Two kinds of triggers](#2-two-kinds-of-triggers)
- [3. What lasts is judged by how long it lasted](#3-what-lasts-is-judged-by-how-long-it-lasted)
- [4. On clear: what to do when it is over](#4-on-clear-what-to-do-when-it-is-over)
- [5. Going offline is noticed, too](#5-going-offline-is-noticed-too)
- [6. Choosing the actions](#6-choosing-the-actions)
- [7. Waiting and checking](#7-waiting-and-checking)
- [8. When it collides with a person](#8-when-it-collides-with-a-person)
- [9. Do not build an endless circle](#9-do-not-build-an-endless-circle)
- [10. Backtest before you save](#10-backtest-before-you-save)
- [11. Where to look when it does not run](#11-where-to-look-when-it-does-not-run)
- [12. Before you rely on it](#12-before-you-rely-on-it)

## 1. The shape of an Automation

![An Automation goes from the trigger, through the actions, to what is done on clear. What it did is kept as a run](img/fig-workflow.svg)

An Automation is not a program but **settings.** You can make one with "Make one from a common shape" in the Console by filling in blanks. It is JSON inside, so you can take it out, give it to someone, or have an AI write it.

It runs **inside the Worker,** not on the device. Why?

- You can move the threshold without touching the program of the device.
- The value of one device can move another (a thermometer, a fan).
- The runs are kept in one place.

In return, **it does not reach a device that is cut off.** Whatever is dangerous unless it stops at once, such as fire, water or heat, is judged inside the device.

## 2. Two kinds of triggers

| | Something that lasts | Something that happens |
|---|---|---|
| For example | A value is beyond a threshold. The reported state is so. A device is offline | An Event of a device (a button). A time of day (a schedule). A call from outside (a Webhook). A phone arrived |
| It starts | **Once**, when it becomes so | Once each time it happens |
| Does it end? | Yes. Once, when it is over | No |
| The actions on clear (`after`) | Can be used | Cannot be used |

An Automation for "above 32°C" does not keep running while it is above 32°C. **It starts once, when it goes from not above to above.** It does not start again until it is over.

| Temperature that arrives | 30 | 31 | 33 | 34 | 35 | 30 | 33 |
|---|---|---|---|---|---|---|---|
| The threshold (32) is | — | — | crossed | still crossed | still crossed | over | crossed |
| Automation | | | **starts** | | | **ends** | **starts** |

> **Why this shape**
> If it started with every value, a device that sends every minute would give you hundreds of notifications in one hot night. People stop looking at a notification that keeps ringing, and miss the one that matters.

**A value or an Event?** If you send a button as a value (1 when pressed, 0 when released) and the 0 does not arrive, the next press is no change. Send what happens as an Event.

## 3. What lasts is judged by how long it lasted

If the temperature goes back and forth between 31.9 and 32.1, it would be "crossed" and "over" each time. Even at a steady temperature, a sensor varies by 0.1 to 0.3 degrees. A cloud before the sun can move it by a degree. HubShip stops this with three numbers.

| What you write | Meaning | A first value to try |
|---|---|---|
| `for` (duration) | It starts after it has **lasted this long** | 5 to 15 minutes to notify people |
| `back` (hysteresis) | **How far it must return** from the threshold to count as over | About three times how much the sensor varies |
| `calm` (cooldown) | It ends after it has **been over this long** | The same as `for`, or a little less |

![It starts after it has been above 32 degrees for 15 minutes. It ends after it has stayed below 31 degrees for 5 minutes](img/fig-for-calm.svg)

- If it goes below once during `for`, counting starts anew. A short peak does not start it.
- It is over when it goes below the threshold less the hysteresis (31°C) and stays there for `calm`. Going down to 31.5°C is not enough.
- When several devices fill the same Dataset, the **highest (or lowest) value** counts. If one is above, it is above.

> **Too short, too long**
> With `for` at 0, a single misreading rings. Too long, and you notice late. Ask: "When I see this value, within how many minutes do I have to do something?" For a greenhouse in a night of frost, 5 minutes. For the humidity of a warehouse, an hour may do.

## 4. On clear: what to do when it is over

Switching on and switching off go into **one Automation.**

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

This goes wrong less often than two separate Automations ("on at 32", "off at 31"). You cannot switch off only one of them, or move only one threshold.

When it is over, actions that were still waiting stop there. If it ends in the middle of "wait 30 minutes, then notify me again", the second notification is not sent.

## 5. Going offline is noticed, too

A trigger on a value runs when a value arrives. If the thermometer stops, no values come, and the Automation for "hot" goes quiet, too. You cannot tell whether it is cool or broken.

HubShip can trigger an Automation when **a device has gone offline.**

```json
{ "name": "Thermometer is silent", "when": { "of": ["greenhouse 1"], "silent": true }, "steps": [ { "notify": { "text": "{{device}} is silent" } } ] }
```

- Offline means that **the offline timeout** has passed. At first that is 5 times its reporting interval, and at least 10 minutes. You can change it for each device (30 seconds to 30 days).
- A lost connection alone does not make it offline. It is often back soon.
- For a device that reports once a day, set it to 2 days.

**For everything you watch by a value, make a second Automation for going offline.** That is why chapter 5 of the steps has you make one.

## 6. Choosing the actions

| Action | Suits | Take care |
|---|---|---|
| Notify (`notify`) | Telling people | It stays in the Workspace and reaches every open Console and every browser that allowed notifications, of the people who use the Console |
| Desired state (`desired`) | Lights, fans, displays | The result is the same however often it is set. A sleeping device gets it when it wakes |
| Command (`command`) | A buzzer, opening a valve for 5 minutes | A device that does not come before the expiry does not execute it. If a late one would be a nuisance, keep the expiry short |
| Wait (`wait`) | "After 5 minutes", "until the window is closed" | It always needs a time limit (up to 7 days) |
| Check (`check`), branch (`branch`) | "Only at night", "if the window is open" | If it is not so, it stops. The run says why |
| Call another service (`call`) | Sending to Slack, asking for the weather, asking your own program or an AI to judge | Only hosts an admin allowed. Only an admin can make it |

What stays on is a desired state. What happens once is a Command. If in doubt, see [Four ways to move things](control.md).

A text can hold what is so at that moment: `{{value}}`, `{{device}}` (the name of the device), `{{dataset}}` (the name of the Dataset), `{{state.window}}` (the reported state), `{{time}}`. What does not exist becomes `?`.

## 7. Waiting and checking

"Run the fan. If it is not cooler after 5 minutes, notify someone."

```json
"steps": [
  { "desired": { "to": ["fan"], "set": { "fan": "on" } } },
  { "wait": { "limit": "5m" } },
  { "check": { "of": ["greenhouse 1"], "point": "temp", "above": 32 } },
  { "notify": { "text": "The fan is on, but it does not get cooler ({{value}}°C)" } }
]
```

You can also wait until something happens. "Set the window to open, and wait a minute until it reports that it is open. If it does not open, notify me."

| How to wait | How to write it | How it ends |
|---|---|---|
| A fixed time | Only `limit` | When the time is up, it goes on |
| Until something happens | `until` and `limit` | You write each: go on when it happens, stop when the time is up, and so on |

- **You cannot save a wait without a time limit.** Otherwise Automations that wait forever for what never comes would pile up.
- What happened before the wait is not remembered. But if the reported state you wait for is already so, it goes on at once.
- When you change the settings of an Automation, runs in progress stop.

You can check the time of day, too: "only between 10 at night and 6 in the morning". The time zone of the Workspace counts.

## 8. When it collides with a person

It was hot, so the Automation ran the fan. It was noisy, so a person stopped it in the Console. If it ran again with the next value, that would annoy them.

| Rule | What it does |
|---|---|
| **Manual override** | For 15 minutes after a person moved it, Automations do not change that part of that device. The run says that it was left alone |
| **Manual only** | An admin marks what must not move by itself, such as a door lock, a heater or a valve. An Automation cannot move it. The run says that only a person may do this |

An Automation that moves only things with that mark cannot be saved, because it would do nothing.

## 9. Do not build an endless circle

If what an Automation does causes its own trigger, you have a circle.

1. When the Event `lamp-changed` arrives, it sends the lamp the Command "toggle".
2. The lamp toggles and sends `lamp-changed`.
3. Back to 1.

HubShip gives a depth to everything an Automation causes (the chain depth). **At 5, it stops.** Still, it runs five times. To prevent it:

- Use different kinds of Events for what a person did and for what a Command changed (`lamp-pressed` and `lamp-changed`).
- Avoid Commands whose result depends on how things are, such as "toggle". Write where it should end up: "on". With a desired state, the result is the same however often it arrives.

## 10. Backtest before you save

It is hard to choose the threshold and the times. Before you save, you can see **when, and how often, it would have triggered in the last week.**

- Nothing is sent and nothing moves. Only the trigger is looked at.
- "40 times a week": `for` is too short, or the threshold too close. "0 times": too far.
- Triggers that come from outside (other services, phones) cannot be backtested.

## 11. Where to look when it does not run

Look at the **runs of the Automation.** One line for each action. When it did not do something, the reason is there. The last 50 runs are kept.

| What the run says | Meaning | What to do |
|---|---|---|
| Nothing there | The trigger was never met | Do values arrive (the list of devices)? Is the name right? Did it last for `for`? Was it already beyond the threshold (it does not start again until it is over)? |
| The value was old | It was older than 15 minutes | Happens with devices that store up values. Send urgent ones at once |
| Stopped at the check | The condition of `check` was not met | It works as written. Look at the condition again |
| Left alone, because a person had just set it by hand | Chapter 8 | Wait 15 minutes |
| Only a person may do this | Chapter 8 | Think about the mark again, or do it by hand |
| The limit passed | What it waited for did not come | Does the device report its state? |
| The other service does not answer | Tried 3 times, then stopped | Look at the host and the Secret |

If it is already beyond the threshold when you make the Automation, counting starts with the next value that arrives.

## 12. Before you rely on it

- [ ] You sent a value beyond the threshold with **"Simulate the device"** in the Console and saw that it really starts
- [ ] You set `for`, `back` and `calm`, ran a backtest and looked at how often
- [ ] For what you watch by a value, you made a second Automation for going offline
- [ ] Switching on and switching off are in one Automation
- [ ] You saw the notification arrive on your phone (allow notifications; on an iPhone, add the page to the Home Screen first)
- [ ] What must not move by itself has the mark "Manual only"
- [ ] It is not dangerous when cut off (what must stop at once is judged inside the device)

Next: [Four ways to move things](control.md)
