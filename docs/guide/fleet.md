# More devices (draft)

With one device you need not think about anything. With ten, how you name them, group them and hand out keys changes how much work comes later. This page is about what to decide before you have ten.

- **For people who use it.** The steps are in chapter 9 "Add more, and look after them" of [From beginning to end](tour.md).
- The page before: [Keeping it safe](security.md)

On this page

- [1. Three things that tell devices apart](#1-three-things-that-tell-devices-apart)
- [2. Separate by place, or by tag?](#2-separate-by-place-or-by-tag)
- [3. How to give tags](#3-how-to-give-tags)
- [4. Choosing how to add](#4-choosing-how-to-add)
- [5. The joining key](#5-the-joining-key)
- [6. The same program for all](#6-the-same-program-for-all)
- [7. Replacing, moving, letting go](#7-replacing-moving-letting-go)
- [8. Inviting people](#8-inviting-people)
- [9. The free allowance and the number of devices](#9-the-free-allowance-and-the-number-of-devices)
- [10. When it does not work](#10-when-it-does-not-work)
- [11. Before you have ten](#11-before-you-have-ten)

## 1. Three things that tell devices apart

| What | Who decides it | Can it change? | What it is for |
|---|---|---|---|
| **Name** | A person | Any time | People tell them apart ("thermometer A", "north shelf") |
| **Tag** | A person (or by itself, with a joining key) | Any time. Up to 20 | Meaning several at once (`["shop 2", "screen"]`) |
| **Key** | HubShip | Can be replaced | The device shows who it is |

**Do not write the whole location into the name.** With "shop 2 - entrance - screen - 03", you have to correct the name each time you move it. Make the location and the job into tags.

## 2. Separate by place, or by tag?

You have several shops, or several greenhouses. There are two ways to separate them.

| How | What you can do | What you cannot do |
|---|---|---|
| **One place, separated by tags** ("shop 2") | Move them all at once. Compare them side by side. Watch all with one Workflow | Show each shop to different people |
| **Separate places** | Invite people place by place. Export and remove place by place. Different time zones | A Workflow across places (the thermometer in shop 1, the fan in shop 2). Meaning them all at once |

**What decides is: do the same people see them?** People are invited to a place; a place is exported and removed as a whole. Nothing reaches across places.

- Your home and your parents' home: separate places (your parents see only theirs).
- Three greenhouses on your own farm: one place, separated by tags.
- Equipment you install for customers: a place for each customer.

A place holds up to 500 devices. There can be up to 50 places.

## 3. How to give tags

You mean the devices that have **all** the tags you write. So give one tag for each question you want to narrow by.

| Question | For example |
|---|---|
| Where is it? | `shop 2`, `greenhouse 1`, `upstairs` |
| What is its job? | `screen`, `thermometer`, `fan` |
| Which kind (the same program)? | `esp32-temp-v2` |
| Which stage? | `trial` (devices that get a new program first) |

- `["shop 2", "screen"]` means only the screens of shop 2. `["screen"]` means the screens of all shops.
- **A device that gets the tag later also receives the desired state that was said to the group.** Give a new screen the tags "shop 2" and "screen", and it shows the same picture.
- Workflows name their targets by tags, too. When you add a device, you need not change the Workflow.

## 4. Choosing how to add

| How | When | Effort |
|---|---|---|
| **One by one** | A few devices, all different | For each, add it on the screen and put the key into the program |
| **With a joining key** | Many of the same | Make one key and put the same program into all. The devices join by themselves |
| **Behind a relay** | Devices without Wi-Fi (BLE, LoRa, a cable) | The relay carries for them all. For names it does not know, no values go in until a person says yes ([Relays](relay.md)) |

## 5. The joining key

![When a device runs for the first time and says its name at the address of the joining key, HubShip checks the number and the time limit and gives it a key of its own. The device remembers it and connects with its own key from then on](img/fig-join.svg)

What to decide when you make one:

| What | A guide |
|---|---|
| Number of devices | Exactly as many as you build. Not more |
| Time limit (up to 30 days) | Until you have handed them out. Then remove the key |
| Tags to give | The kind and the location. They are in the right group from the moment they join |
| Wait for a person's yes? | If they go outside or to other people, let them wait. No values go in until you say yes |

For "I am this board" (`chip`), use something that belongs to that board alone and does not change (on an ESP32, the number burned into the chip).

> **Nothing can take another's place**
> If something comes with the same `chip` as a device that already has a key, it gets no new key. A `chip` is not a secret. If it got one, saying a name would be enough to become that device. When you have reset a device and it forgot its key, the Events say "it wants to come back". A person then gives that device a new key.

## 6. The same program for all

Do not write into the program what differs from device to device.

| What differs | Where to put it |
|---|---|
| The key | Received when it joins, and remembered where it does not vanish |
| Name, location | Given on the screen (name, tags) |
| Lines, intervals, brightness | Handed out as desired state, to one device or to a group |
| Name and password of the Wi-Fi | 【Undecided: how to tell the Wi-Fi to a device you hand out. This is outside HubShip】 |

Then there is only one program. For a new version, you give one file to the group ([Updating the programs of devices](updating-devices.md)). **Let each device say the version of its program as State.** The list then shows which devices are old.

## 7. Replacing, moving, letting go

| What you want | What to do | What goes on |
|---|---|---|
| **Replace a broken device** | "Give it a new key" on the screen. Put the new key into the new device | Name, tags, the record of values, Workflows. The graph goes on without a break |
| **Move it to another place** | Choose the other place on the screen. **Nothing changes on the device** (same key, same address) | Name, tags, state, the mark "Only by hand". The values so far stay in the old place; in the new one they go on in a new Dataset |
| **Remove it** | Remove it on the screen. The key stops working at once | The values stay (they belong to the Dataset, not to the device) |
| **Give it away, throw it away** | First remove it on the screen. Then delete the key and the Wi-Fi password inside the device | — |

- Only someone with "use and change" in both places can move a device.
- If you remove the old place, the devices moved from it need a new key.
- So you can rearrange places without fetching devices from a mountain or a factory.

## 8. Inviting people

Only the owner can invite. Send an invitation link (works once, within a week), and the other person makes a passkey of their own. There is no password and no e-mail to register.

| Level | What they can do | For whom, for example |
|---|---|---|
| **Look** | See. Get notices | Family, people in the shop |
| **Use** | Also move things (desired state, Commands) | People who look after it with you |
| **Use and change** | Also add, change and remove devices, Datasets and Workflows | People you trust with it |

Only the owner can do these: Workflows that call other services, the mark "Only by hand", keys of apps, making, removing and exporting places, inviting people.

## 9. The free allowance and the number of devices

| Kind of device | About how many fit in the free allowance |
|---|---|
| Stays connected, every minute | Several hundred (by the allowance alone about 600; one place holds up to 500) |
| Visits, every 10 minutes | About 200 (144 of each a day for one device) |
| Visits, every minute | About 20 (1,440 of each a day for one device. Not recommended) |

"Everything" on the screen shows an estimate for the present settings, how much was used today, and **the devices that use the most.** Look here before you add more. When the estimate goes above 80%, the owner gets a notice ([Money and the free allowance](costs.md)).

## 10. When it does not work

| What you see | Common cause |
|---|---|
| A device that wants to join is refused | The number is used up. The time limit has passed. There already is a device with the same `chip` ("it wants to come back" among the Events) |
| It joined, but no values go in | It waits for a person's yes. Say yes in the list |
| You told a group, but one device is different | That one was told something else later. Open it and see whose word holds |
| You meant a tag, and it is 0 devices | No device has **all** the tags you wrote. Look at the spelling, and at capitals |
| The replaced device has a graph of its own | You added it as a new device instead of "Give it a new key". Set the new device to fill the old Dataset |

## 11. Before you have ten

- [ ] You decided between places and tags by who sees them
- [ ] You decided on the questions for tags (location, job, kind)
- [ ] What differs from device to device is outside the program
- [ ] Devices can be added with a joining key
- [ ] Each device says the version of its program as State
- [ ] You can replace programs from afar
- [ ] The Workflow for silence watches the whole group
- [ ] You looked at the estimate in "Everything" on the screen

Next: [Updating the programs of devices](updating-devices.md)
