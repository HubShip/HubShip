# More devices

With one device you need not think about anything. With ten, how you name them, group them and hand out Device URLs changes how much work comes later. This page is about what to decide before you have ten.

- **For people who use it.** The steps are in chapter 9 "Add more, and look after them" of [From beginning to end](tour.md).
- The page before: [Handling URLs and keys](security.md)

On this page

- [1. Three things that tell devices apart](#1-three-things-that-tell-devices-apart)
- [2. Separate by tag, or by another HubShip?](#2-separate-by-tag-or-by-another-hubship)
- [3. How to give tags](#3-how-to-give-tags)
- [4. Choosing how to add](#4-choosing-how-to-add)
- [5. The Provisioning URL](#5-the-provisioning-url)
- [6. The same program for all](#6-the-same-program-for-all)
- [7. Replacing, letting go](#7-replacing-letting-go)
- [8. Inviting people](#8-inviting-people)
- [9. The free allowance and the number of devices](#9-the-free-allowance-and-the-number-of-devices)
- [10. When it does not work](#10-when-it-does-not-work)
- [11. Before you have ten](#11-before-you-have-ten)

## 1. Three things that tell devices apart

| What | Who decides it | Can it change? | What it is for |
|---|---|---|---|
| **Name** | A person | Any time | People tell them apart ("thermometer A", "north shelf") |
| **Tag** | A person (or by itself, with a Provisioning URL) | Any time. Up to 20 | Meaning several at once (`["shop 2", "screen"]`) |
| **Device URL** | HubShip | Can be regenerated | The device shows who it is |

**Do not write the whole location into the name.** With "shop 2 - entrance - screen - 03", you have to correct the name each time you move it. Make the location and the job into tags.

## 2. Separate by tag, or by another HubShip?

You have several shops, or several greenhouses. There are two ways to separate them.

| How | What you can do | What you cannot do |
|---|---|---|
| **One HubShip, separated by tags** ("shop 2") | Move them all at once. Compare them side by side. Watch all with one Automation | Show each shop to different people |
| **One more HubShip** | Invite people to each HubShip. Export and remove each HubShip. Different time zones | An Automation across HubShips (the thermometer in shop 1, the fan in shop 2). Meaning them all at once. Seeing them all in one Console |

**Usually, put them in one HubShip and separate them by tags.** Put one more in place when you want a wholly separate environment. People are invited to a HubShip; a HubShip is exported and removed as a whole. Nothing reaches across HubShips.

- Your home and your parents' home: one more HubShip, if your parents should see only theirs.
- Three greenhouses on your own farm: one HubShip, separated by tags.
- Equipment you install for customers: a HubShip for each customer.

To put one more in place, deploy under another name ("Deploying one more" in [Deploying](install.md)).

## 3. How to give tags

The target is the devices that have **all** the tags you write. So give one tag for each question you want to narrow by.

| Question | For example |
|---|---|
| Where is it? | `shop 2`, `greenhouse 1`, `upstairs` |
| What is its job? | `screen`, `thermometer`, `fan` |
| Which kind (the same program)? | `esp32-temp-v2` |
| Which stage? | `trial` (devices that get a new program first) |

- `["shop 2", "screen"]` means only the screens of shop 2. `["screen"]` means the screens of all shops.
- **A device that gets the tag later also receives the desired state that was set for the tag.** Give a new screen the tags "shop 2" and "screen", and it shows the same picture.
- Automations name their targets by tags, too. When you add a device, you need not change the Automation.

## 4. Choosing how to add

| How | When | Effort |
|---|---|---|
| **One by one (manual provisioning)** | A few devices, all different | For each, add it in the Console and put its Device URL into the program |
| **Auto-provisioning** | Many of the same | Make one Provisioning URL and put the same program into all. The devices register themselves |
| **Behind a gateway** | Devices without Wi-Fi (BLE, LoRa, a cable) | The gateway forwards for them all. For names it does not know, no values go in until a person approves them ([Gateways: connecting devices without Wi-Fi](relay.md)) |

## 5. The Provisioning URL

![When a device runs for the first time and says its name at the Provisioning URL, HubShip checks the number and the time limit and gives it a Device URL of its own. The device remembers it and connects with its own URL from then on](img/fig-join.svg)

What to decide when you make one:

| What | A guide |
|---|---|
| Number of devices | Exactly as many as you build. Not more |
| Expiry (24 hours at first; up to a year) | Until you have handed them out. Then remove it |
| Tags to give | The kind and the location. They have their tags from the moment they are provisioned |
| Wait for a person's approval? | If they go outside or to other people, let them wait. No values go in until you approve |

For "I am this board" (`chip`), use something that belongs to that board alone and does not change (on an ESP32, the number burned into the chip).

> **Nothing can take another's place**
> If something comes with the same `chip` as a device that already has a Device URL, it gets no new one. A `chip` is not a secret. If it got one, saying a name would be enough to become that device. When you have reset a device and it forgot its Device URL, the Events say "it wants to come back". A person then regenerates the Device URL of that device.

## 6. The same program for all

Do not write into the program what differs from device to device.

| What differs | Where to put it |
|---|---|
| The Device URL | Received at auto-provisioning, and remembered where it does not vanish |
| Name, location | Given in the Console (name, tags) |
| Thresholds, intervals, brightness | Handed out as desired state, to one device or to a tag |
| Name and password of the Wi-Fi | HubShip does not hand these out. They are in the program of the device, or set on the device itself |

Then there is only one program. For a new version, you give one file to the tag ([Updating the programs of devices](updating-devices.md)). **Let each device report the version of its program in its reported state.** The list then shows which devices are old.

## 7. Replacing, letting go

| What you want | What to do | What goes on |
|---|---|---|
| **Replace a broken device** | "Regenerate its Device URL" in the Console. Put the new Device URL into the new device | Name, tags, the record of values, Automations. The graph goes on without a break |
| **Remove it** | Remove it in the Console. Its Device URL stops working at once | The values stay (they belong to the Dataset, not to the device) |
| **Give it away, throw it away** | First remove it in the Console. Then delete the Device URL and the Wi-Fi password inside the device | — |

- To move a device to another HubShip, add it there and put the new Device URL into the device. The values so far stay in the old HubShip.

## 8. Inviting people

Only an admin can invite. Send an invite link (works once, within a week), and the other person makes a passkey of their own. There is no password and no e-mail to register.

| Role | What they can do | For whom, for example |
|---|---|---|
| **View** | See. Get notifications | Family, people in the shop |
| **Control** | Also move things (desired state, Commands) | People who look after it with you |
| **Control and change** | Also add, change and remove devices, Datasets and Automations | People you trust with it |

Only an admin can do these: Automations that call other services, the mark "Manual only", API keys, exporting, inviting people.

## 9. The free allowance and the number of devices

| Kind of device | About how many fit in the free allowance |
|---|---|
| Persistent connection, every minute | About 600 |
| Periodic reporting, every 10 minutes | About 200 (144 of each a day for one device) |
| Periodic reporting, every minute | About 20 (1,440 of each a day for one device. Not recommended) |

"Settings" in the Console shows an estimate for the present settings, how much was used today, and **the devices that use the most.** Look here before you add more. When the estimate goes above 80%, admins get a notification ([Money and the free allowance](costs.md)).

## 10. When it does not work

| What you see | Common cause |
|---|---|
| A device that tries to auto-provision is refused | The number is used up. The time limit has passed. There already is a device with the same `chip` ("it wants to come back" among the Events) |
| It was auto-provisioned, but no values go in | It waits for a person's approval. Approve it in the list |
| You set it for a tag, but one device is different | That one was set to something else later. Open it and see whose setting applies |
| You addressed a tag, and the target is 0 devices | No device has **all** the tags you wrote. Look at the spelling, and at capitals |
| The replaced device has a graph of its own | You added it as a new device instead of "Regenerate its Device URL". Set the new device to fill the old Dataset |

## 11. Before you have ten

- [ ] You decided between tags and one more HubShip
- [ ] You decided on the questions for tags (location, job, kind)
- [ ] What differs from device to device is outside the program
- [ ] Devices can be added by auto-provisioning (with a Provisioning URL)
- [ ] Each device reports the version of its program in its reported state
- [ ] You can replace programs from afar
- [ ] The Automation for devices going offline watches the whole tag
- [ ] You looked at the estimate in "Settings" in the Console

Next: [Updating the programs of devices](updating-devices.md)
