# Four ways to move things (draft)

There are four forms of exchange with a device. Choose by what happens **when the device was asleep, when the same thing arrives twice, and when there are many devices.** Mix them up, and lights flicker or buzzers keep ringing.

- **For people who use it.** The steps are in chapters 7 and 8 of [From beginning to end](tour.md).
- The page before: [Building Automations](workflow.md)

On this page

- [1. The four forms](#1-the-four-forms)
- [2. Which one to choose](#2-which-one-to-choose)
- [3. Desired state and reported state](#3-desired-state-and-reported-state)
- [4. Command: once, with a result](#4-command-once-with-a-result)
- [5. Settings are a desired state, too](#5-settings-are-a-desired-state-too)
- [6. Event: saying that something happened](#6-event-saying-that-something-happened)
- [7. The target: one, a tag, all](#7-the-target-one-a-tag-all)
- [8. When things contradict each other](#8-when-things-contradict-each-other)
- [9. Manual only](#9-manual-only)
- [10. What happens if you mix them up](#10-what-happens-if-you-mix-them-up)
- [11. Example: the light at the entrance](#11-example-the-light-at-the-entrance)
- [12. When it does not work](#12-when-it-does-not-work)
- [13. What to decide](#13-what-to-decide)

## 1. The four forms

![To the device: desired state and Command. From the device: reported state and Event](img/fig-four.svg)

| Form | Direction | What it says | How it is kept |
|---|---|---|---|
| **Desired state** (`desired`) | To the device | "It should be so" | Holds until it is cleared |
| **Reported state** (`state`) | From the device | "This is how it is now" | Only the newest |
| **Command** | To the device | "Do this once" | Until its expiry. When done, the result is kept |
| **Event** | From the device | "This happened" | Each one, for 90 days |

Values (numbers that keep changing, such as a temperature) are a fifth form. They are in [Designing values](data.md).

## 2. Which one to choose

![To tell the device something: if the result is the same however often it arrives, desired state; if not, Command. To hear from the device: how it is now, reported state; what happened, Event; a number that keeps changing, a value](img/fig-choose.svg)

## 3. Desired state and reported state

The two are a pair. A person or an Automation sets "it should be so", and the device reports "this is how it is now". **They are compared under the same name. If they are the same, it is in sync.**

![You set fan to on on the screen, and HubShip keeps it. When the sleeping device connects, it is handed over. The device starts the fan and reports its state, and the screen shows that it is in sync](img/fig-desired.svg)

- **The device may be asleep or cut off.** When it next comes, it gets only the desired state that holds now. If that changed three times in between, only the last one arrives.
- The Console shows how many of how many devices are in sync, and which are not yet.
- If a device does not report its state, nobody can know. **After moving something, report the state** (the samples of the libraries do).
- When a device restarts and connects again, all of it arrives again. The device does not have to remember.

> **The reported state is what the device sees**
> Not "I was set to on, so on", but how it is after the relay was really switched. If it did not switch, do not report it (or report `off`). Then "not yet" in the Console really means "not yet".

## 4. Command: once, with a result

![You send the Command to open a valve for 5 seconds. HubShip hands it over with a number and a time limit. The device does it once and returns the result](img/fig-command.svg)

- **It always has an expiry.** 60 seconds at first, up to 7 days. A device that does not come in time does not execute it.
- The device knows it by its number and executes it **only once.** If the connection breaks and the same Command arrives again, it is not executed twice.
- The device can return a result (text). For each device, whether it is done and what it returned is kept for 30 days.

How to choose the expiry:

| Command | Expiry | Reason |
|---|---|---|
| A buzzer, taking a picture now | Short (60 seconds) | Done late, it is pointless, or a nuisance |
| Restarting, having a log sent | Long (hours to days) | It should reach sleeping devices, too |

## 5. Settings are a desired state, too

What decides how a device behaves, such as "from how many degrees to tell", "measure every how many seconds" or "how bright the screen is", is **handed out as desired state, too.** There is no separate mechanism.

- The reporting interval (`every`) is one of them. HubShip has it from the start.
- The names are up to you and the program of the device (`limit`, `bright` and so on).
- Small files (pictures, sounds, programs of devices) work the same way: you set "it should have the file of this name" ([Updating the programs of devices](updating-devices.md)).
- You can do it as a **staged rollout:** one device first, then a tenth, then all. If a device reports that it failed, or goes offline, it stops and rolls back.

## 6. Event: saying that something happened

- It has a kind (`press`, `boot` and so on) and a small content (`{"long": true}`).
- It can say how many seconds ago it happened. As with values, the clock of the device need not be right.
- **With a number, it counts once even if it arrives twice** (the libraries add one). An Automation starts only once, too.
- It can trigger an Automation. An Event older than 15 minutes is only kept and starts nothing.
- A kind that ends with `-failed` (`program-failed` and so on) means that something failed. It stops a staged rollout.

**Reported state or Event?** A door can have both: "it is open now" (reported state) and "it opened" (Event).

| What you want | Choose |
|---|---|
| Show in the Console how it is now. "Notify me when it stays open for 10 minutes" | Reported state |
| "Turn the light on as soon as it opens." "How often did it open today?" | Event |

You may send both.

## 7. The target: one, a tag, all

It is written the same way everywhere.

| How to write it | Target |
|---|---|
| `"all"` | All |
| `["shop 2", "screen"]` | Devices that have **all** of these tags |
| `"d…"` | One device |
| `"this"` | Only in an Automation: the device that triggered it |

What matters is the difference when the target is a tag.

| | Desired state | Command |
|---|---|---|
| Devices that were cut off then | They get in sync when they next come | Not executed after the expiry |
| **Devices that get the tag later** | They get in sync | Not executed |
| With 100 devices as the target | One entry is kept | For each device, whether it is done is kept |

Set "the screens of shop 2 show the autumn picture", and a screen you add next month shows it as soon as it has the tag.

## 8. When things contradict each other

You set "all screens show the autumn picture", and then "only the screen at the entrance shows the directions". Which one does the entrance show?

**What was set last counts.** It does not matter whether it was set for one device or for a tag. Besides that:

| What you want | How |
|---|---|
| "All show the winter picture, but leave those that were set to something else" | Set it with "Keep overrides" (`keep`) |
| Stop setting something | Clear it. What was set before it applies again |
| Know which targets had been set to something else | The Console says so on the spot. Nothing is changed without telling you |
| Know whose setting applies now | Open the device: it is there for each part |

For 15 minutes after a person moved something by hand, Automations do not change it (manual override; chapter 8 of [Building Automations](workflow.md)). If a person did it by pressing a button, add `"person": true` to the trigger of the Automation, and the manual override does not apply (on trial).

## 9. Manual only

An admin marks **what must not move by itself,** such as a door lock, a heater or a valve. A mark has a target and the name of a Command, or a name in the desired state.

| Who | Something with the mark |
|---|---|
| A person (someone who can operate from the Console) | Can do it. The Console asks once more first |
| An Automation | Cannot. The run says so |
| Your own program (an API key), an AI | Cannot. With an AI, it becomes a request to a person |

- The mark is looked at when something is moved. It also holds for devices that get the tag later.
- **It cannot stop a device that moves by itself.** The mark is for what goes through HubShip.

## 10. What happens if you mix them up

| What you did | What happens | How to put it right |
|---|---|---|
| Switched a light with Commands | While it sleeps, "on", "off", "on" pile up, and it flickers when it wakes. With a short expiry, nothing arrives | Make it a desired state |
| Made "ring once" a desired state | It rings again at every restart and every new connection | Make it a Command |
| Made "toggle" a Command | The result turns round depending on whether it arrived. Nobody knows how it is now | Write where it should end up: "on", "off" |
| Sent a button as reported state (`pressed: true`) | If the `false` at release does not arrive, the next press is no change | Send it as an Event |
| The device does not report its state | "How many are in sync" stays at 0 | After moving something, report it under the same name |
| Handed out a setting to a tag with a Command | Devices added later do not have it | Hand it out as desired state |

## 11. Example: the light at the entrance

| Part | Form | Content |
|---|---|---|
| Switch on, switch off | Desired state | `{"light": "on"}` |
| Whether it is on now | Reported state | `{"light": "on"}` (reported after the relay was switched) |
| After how many seconds it goes off | Desired state (a setting) | `{"off_after": 180}` |
| Someone passed | Event | `motion` |
| Blink, to show where it is | Command | `blink`, expiry 60 seconds |
| Switch it on when someone passes at night | Automation | Trigger: the Event `motion`. Condition: only at night. Action: `light` to `on` |

"Off after 3 minutes" happens inside the device (`off_after`), so that it goes off even when the connection is down.

## 12. When it does not work

| What you see | Where to look | Common cause |
|---|---|---|
| You set it, and it does not move | "last seen" in the list of devices | The device has not come. A device that reports periodically gets it when it next comes |
| It moved, and it still says "not yet" | The reported state of the device | The device does not report its state. The name or the way of writing the value differs (`"on"` and `true`) |
| A Command ends as "expired" | The expiry of the Command | It is shorter than the time between visits |
| What you set goes back at once | Open the device and see whose setting applies | An Automation sets it again afterwards. It collides with what was set for a tag |
| The Automation does not move it | The runs of the Automation | A person moved it less than 15 minutes ago. The mark "Manual only" |
| It was done twice | The program of the device | It does not look at the number of the Command. With the libraries, it is done once |

## 13. What to decide

- [ ] There is a table of names and how their values are written (`light` is `"on"` / `"off"`)
- [ ] The device reports its state under the same name after moving something
- [ ] What stays on is a desired state. What happens once is a Command
- [ ] The expiry of each Command was chosen by whether a late one would be a nuisance
- [ ] What must not move by itself has the mark "Manual only"
- [ ] What the device does while it is cut off is written inside the device

Next: [How connections work](connection.md)
