# Four ways to move things (draft)

There are four forms of talking with a device. Choose by what happens **when the device was asleep, when the same thing arrives twice, and when there are many devices.** Mix them up, and lights flicker or buzzers keep ringing.

- **For people who use it.** The steps are in chapters 7 and 8 of [From beginning to end](tour.md).
- The page before: [Building Workflows](workflow.md)

On this page

- [1. The four forms](#1-the-four-forms)
- [2. Which one to choose](#2-which-one-to-choose)
- [3. Desired state and State](#3-desired-state-and-state)
- [4. Command: once, with a result](#4-command-once-with-a-result)
- [5. Settings are a desired state, too](#5-settings-are-a-desired-state-too)
- [6. Event: saying that something happened](#6-event-saying-that-something-happened)
- [7. Whom you mean: one, a group, all](#7-whom-you-mean-one-a-group-all)
- [8. When things contradict each other](#8-when-things-contradict-each-other)
- [9. Only by hand](#9-only-by-hand)
- [10. What happens if you mix them up](#10-what-happens-if-you-mix-them-up)
- [11. Example: the light at the entrance](#11-example-the-light-at-the-entrance)
- [12. When it does not work](#12-when-it-does-not-work)
- [13. What to decide](#13-what-to-decide)

## 1. The four forms

![To the device: desired state and Command. From the device: State and Event](img/fig-four.svg)

| Form | Direction | What it says | How it is kept |
|---|---|---|---|
| **Desired state** (`desired`) | To the device | "It should be so" | Holds until it is taken back |
| **State** | From the device | "This is how it is now" | Only the newest |
| **Command** | To the device | "Do this once" | Until its time limit. When done, the result is kept |
| **Event** | From the device | "This happened" | Each one, for 90 days |

Values (numbers that keep changing, such as a temperature) are a fifth form. They are in [Designing values](data.md).

## 2. Which one to choose

![To tell the device something: if the result is the same however often it arrives, desired state; if not, Command. To hear from the device: how it is now, State; what happened, Event; a number that keeps changing, a value](img/fig-choose.svg)

## 3. Desired state and State

The two are a pair. A person or a Workflow says "it should be so", and the device answers "this is how it is now". **They are compared under the same name. If they are the same, it is as it should be.**

![You set fan to on on the screen, and HubShip keeps it. When the sleeping device comes to talk, it is handed over. The device starts the fan and says so with State, and the screen shows that it is as it should be](img/fig-desired.svg)

- **The device may be asleep or cut off.** When it next comes, it gets only what holds now. If that changed three times in between, only the last one arrives.
- The screen shows how many of how many devices are as they should be, and which are not yet.
- If a device does not say its State, nobody can know. **After moving something, say so with State** (the samples of the libraries do).
- When a device restarts and connects again, all of it arrives again. The device does not have to remember.

> **State says what the device sees**
> Not "I was told on, so on", but how it is after the relay was really switched. If it did not switch, do not say it (or say `off`). Then "not yet" on the screen really means "not yet".

## 4. Command: once, with a result

![You send the Command to open a valve for 5 seconds. HubShip hands it over with a number and a time limit. The device does it once and returns the result](img/fig-command.svg)

- **It always has a time limit.** 60 seconds at first, up to 7 days. A device that does not come in time does not do it.
- The device knows it by its number and does it **only once.** If the connection breaks and the same Command arrives again, it is not done twice.
- The device can return a result (text). For each device, whether it is done and what it said is kept for 30 days.

How to choose the time limit:

| Command | Time limit | Reason |
|---|---|---|
| A buzzer, taking a picture now | Short (60 seconds) | Done late, it is pointless, or a nuisance |
| Restarting, having a log sent | Long (hours to days) | It should reach sleeping devices, too |

## 5. Settings are a desired state, too

What decides how a device behaves, such as "from how many degrees to tell", "measure every how many seconds" or "how bright the screen is", is **handed out as desired state, too.** There is no separate mechanism.

- The pace (`every`) is one of them. HubShip has it from the start.
- The names are up to you and the program of the device (`limit`, `bright` and so on).
- Small files (pictures, sounds, programs of devices) work the same way: "it should have the file of this name" ([Updating the programs of devices](updating-devices.md)).
- You can spread it **little by little:** one device first, then a tenth, then all. If a device says that it failed, or goes silent, it stops and goes back.

## 6. Event: saying that something happened

- It has a kind (`press`, `boot` and so on) and a small content (`{"long": true}`).
- It can say how many seconds ago it happened. As with values, the clock of the device need not be right.
- **With a number, it counts once even if it arrives twice** (the libraries add one). A Workflow starts only once, too.
- It can start a Workflow. An Event older than 15 minutes is only kept and starts nothing.
- A kind that ends with `-failed` (`program-failed` and so on) means that something failed. It stops what is being spread little by little.

**State or Event?** A door can have both: "it is open now" (State) and "it opened" (Event).

| What you want | Choose |
|---|---|
| Show on the screen how it is now. "Tell me when it stays open for 10 minutes" | State |
| "Turn the light on as soon as it opens." "How often did it open today?" | Event |

You may send both.

## 7. Whom you mean: one, a group, all

It is written the same way everywhere.

| How to write it | Whom |
|---|---|
| `"all"` | All |
| `["shop 2", "screen"]` | Devices that have **all** of these tags |
| `"d…"` | One device |
| `"this"` | Only in a Workflow: the device that started it |

What matters is the difference when you tell a group.

| | Desired state | Command |
|---|---|---|
| Devices that were cut off then | They follow when they next come | Not done after the time limit |
| **Devices that get the tag later** | They follow | Not done |
| Told to 100 devices | One entry is kept | For each device, whether it is done is kept |

Say "the screens of shop 2 show the autumn picture", and a screen you add next month shows it as soon as it has the tag.

## 8. When things contradict each other

You said "all screens show the autumn picture", and then "only the screen at the entrance shows the notice". Which one does the entrance show?

**What was said last wins.** It does not matter whether it was said to one device or to a group. Besides that:

| What you want | How |
|---|---|
| "All show the winter picture, but leave those that were told something else" | Say it with "leave the exceptions" (`keep`) |
| Stop saying something | Take it back. What was said before it holds again |
| Know who had been told something else | The screen says so on the spot. Nothing is changed in silence |
| Know whose word holds now | Open the device: it is there for each part |

For 15 minutes after a person moved something by hand, Workflows give way (chapter 8 of [Building Workflows](workflow.md)). If a person did it by pressing a button, add `"person": true` to what starts the Workflow, and it does not give way (on trial).

## 9. Only by hand

The owner marks **what must not move by itself,** such as a door lock, a heater or a valve. A mark has a target and the name of a Command, or of a part of the State.

| Who | Something with the mark |
|---|---|
| A person (the owner, or an invited person from the level "use") | Can do it. The screen asks once more first |
| A Workflow | Cannot. The run says so |
| Your own program (key of an app), an AI | Cannot. With an AI, it becomes a request to a person |

- The mark is looked at when something is moved. It also holds for devices that get the tag later.
- **It cannot stop a device that moves by itself.** The mark is for what goes through HubShip.

## 10. What happens if you mix them up

| What you did | What happens | How to put it right |
|---|---|---|
| Switched a light with Commands | While it sleeps, "on", "off", "on" pile up, and it flickers when it wakes. With a short time limit, nothing arrives | Make it a desired state |
| Made "ring once" a desired state | It rings again at every restart and every new connection | Make it a Command |
| Made "toggle" a Command | The result turns round depending on whether it arrived. Nobody knows how it is now | Say where it should end up: "on", "off" |
| Sent a button as State (`pressed: true`) | If the `false` at release does not arrive, the next press is no change | Send it as an Event |
| The device does not say its State | "How many are as they should be" stays at 0 | After moving something, say it under the same name |
| Handed out a setting to a group with a Command | Devices added later do not have it | Hand it out as desired state |

## 11. Example: the light at the entrance

| Part | Form | Content |
|---|---|---|
| Switch on, switch off | Desired state | `{"light": "on"}` |
| Whether it is on now | State | `{"light": "on"}` (said after the relay was switched) |
| After how many seconds it goes off | Desired state (a setting) | `{"off_after": 180}` |
| Someone passed | Event | `motion` |
| Blink, to show where it is | Command | `blink`, time limit 60 seconds |
| Switch it on when someone passes at night | Workflow | Starts with the Event `motion`. Check: only at night. Step: `light` to `on` |

"Off after 3 minutes" happens inside the device (`off_after`), so that it goes off even when the connection is down.

## 12. When it does not work

| What you see | Where to look | Common cause |
|---|---|---|
| You said it, and it does not move | "Last heard" in the list of devices | The device has not come. A device that visits gets it when it next comes |
| It moved, and it still says "not yet" | The State of the device | The device does not say its State. The name or the way of writing the value differs (`"on"` and `true`) |
| A Command ends as "not done" | The time limit of the Command | It is shorter than the time between visits |
| What you said goes back at once | Open the device and see whose word holds | A Workflow says it again afterwards. It collides with what was said to a group |
| The Workflow does not move it | The runs of the Workflow | A person moved it less than 15 minutes ago. The mark "Only by hand" |
| It was done twice | The program of the device | It does not look at the number of the Command. With the libraries, it is done once |

## 13. What to decide

- [ ] There is a table of names and how their values are written (`light` is `"on"` / `"off"`)
- [ ] The device says its State under the same name after moving something
- [ ] What stays on is a desired state. What happens once is a Command
- [ ] The time limit of each Command was chosen by whether a late one would be a nuisance
- [ ] What must not move by itself has the mark "Only by hand"
- [ ] What the device does while it is cut off is written inside the device

Next: [How connections work](connection.md)
