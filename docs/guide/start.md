# Your first HubShip

Why HubShip has the shape it has. One picture for each chapter. There are no steps and no programs here. Read this first, and new features will not confuse you later.

- If you want to grasp the whole in pictures first, see [HubShip at a glance](https://hubship.github.io/HubShip/overview.html).
- **For people who begin to use it.** The steps are in [From beginning to end](tour.md). This page is the "why" behind them.
- From here on, a small computer with sensors or the like connected to it is called a **device.** Other terms are in [Terms](words.md).

On this page

- [1. The whole shape: why something sits in between](#1-the-whole-shape-why-something-sits-in-between)
- [2. Why it is deployed to your own account](#2-why-it-is-deployed-to-your-own-account)
- [3. Three words to remember](#3-three-words-to-remember)
- [4. All it sends is a name and a number](#4-all-it-sends-is-a-name-and-a-number)
- [5. The Device URL: the URL says which device it is](#5-the-device-url-the-url-says-which-device-it-is)
- [6. The reporting interval](#6-the-reporting-interval)
- [7. Moving things: "it should be so" and "do it once"](#7-moving-things-it-should-be-so-and-do-it-once)
- [8. Two roads: staying connected, and visiting](#8-two-roads-staying-connected-and-visiting)
- [9. Be ready for failure](#9-be-ready-for-failure)
- [10. What to read next](#10-what-to-read-next)

## 1. The whole shape: why something sits in between

![Devices and people do not connect to each other directly. Both connect to HubShip in between](img/fig-whole.svg)

Devices and people do not connect to each other directly. Both connect to HubShip. **It is always the device or the person who starts.** HubShip never calls a device.

Why not connect them directly? Because **nobody outside can call a device in your house.** The box where the internet enters your home (the router) stops whatever comes from outside. Going out from inside is always possible.

![From outside, nobody can call a device in the house. When the device connects to HubShip first, the answer carries the Command](img/fig-mailbox.svg)

HubShip is like a mailbox. It holds what is to be handed over until the device comes by. The device may be asleep and nobody may have the Console (the web page where you manage devices and settings) open: with HubShip in between, the records and the Automations (settings that say "when this happens, do that") go on.

> **If you did not**
> You could make a hole at the entrance, so that the device can be called from outside. Then anybody in the world can call it. Cases of devices with old programs being taken over started from this shape.

## 2. Why it is deployed to your own account

Many services connect everyone's devices to computers that someone runs. HubShip has **no service that anyone runs.** Each person deploys it to a Cloudflare account of their own (to deploy is to put a program there and set it running). Cloudflare is a company with computers in cities all over the world, and you can register there for free.

![With a service someone runs, the records of everybody are in the company. With HubShip, your records are in a place of your own. In return, you look after it yourself](img/fig-own-room.svg)

It costs nothing as long as you stay within what Cloudflare gives for free each day.

In return, **the allowance, and the secret URLs and keys, are yours to look after.** When what is free for the day (the free allowance) is used up, nothing runs until it is back ([Money and the free allowance](costs.md)). When you are stuck, you look into it yourself ([When things go wrong](pitfalls.md)). Whoever can get into the Cloudflare account can see everything.

## 3. Three words to remember

![A HubShip holds devices and Datasets. The values a device sends go into the Dataset. Replace the device, and the graph goes on](img/fig-three-words.svg)

| Word | What it is | For example |
|---|---|---|
| **A HubShip** | One deployed instance in your own Cloudflare account. It holds all the devices, values and Automations. One is usually enough | The HubShip of the farm, the HubShip of your home |
| **Device** | One thing that reports. It has a name, tags (labels that tell places and roles apart) and a Device URL (chapter 5) | Thermometer A, the fan, the screen at the entrance |
| **Dataset** | Where values are stored. One is made when you add a device | The temperature of Greenhouse 1 |

**Values go into the Dataset, not into the device.** If a thermometer breaks and is replaced, the graph of Greenhouse 1 goes on. Several thermometers can share one Dataset; which one a value came from is kept.

## 4. All it sends is a name and a number

What a device sends is very small: "`temp` (the temperature) is 21.5." That is all. You choose the name (the field).

The answer holds the time, when to report next, and a Command (what the device is to do), such as "run the fan". **Sending and receiving are done in one round trip.**

- Without a device, **"Simulate the device"** in the Console does the same.
- While the connection is down, the device keeps its values and sends them later. The sample programs do so from the start.
- What the message itself looks like is in chapter 10 of [Connecting a real board](board.md).

## 5. The Device URL: the URL says which device it is

Each device has a URL (an address on the internet) of its own. This is its **Device URL.** **It says which device it is, and it is also a secret.**

![Each device has a URL of its own. If one leaks, it opens the door of that device only](img/fig-own-key.svg)

- The Device URL is shown once in the Console, when you add the device, and never again.
- Whoever knows the Device URL can send values as that device and read the Commands for it.
- If you think it got out, use "Regenerate its Device URL" in the Console. The old URL stops working at once. The name, the records and the Automations go on.

> **Take care**
> Do not put a program with a Device URL in it in a public place such as GitHub. If you did, regenerate the URL. To load the same program onto many devices, use a Provisioning URL (a URL with which devices register themselves) instead of a URL for each.

## 6. The reporting interval

The time between messages (the reporting interval) is one of the most important choices. A shorter time shows more detail, but the battery and what is free for the day run down sooner.

![Send less often, and the battery lasts longer and more devices fit: every minute, about 6 days and 20 devices; every 10 minutes, about 52 days and 200 devices](img/fig-pace.svg)

This is for devices that come by each time (the battery is calculated for 2,000 mAh). Devices with a socket that stay connected can be several hundred (chapter 8).

Ask yourself: "When I see this value, within how many seconds do I have to do something?" For the temperature of a room or a greenhouse, 1 to 10 minutes is often enough.

**HubShip sets the reporting interval, not the program of the device** (60 seconds at first). You can change it in the Console for one device, for a tag, or for all, without touching the devices.

> **Tip**
> You can measure every minute and send ten values together every 10 minutes. Each value says how many seconds ago it was measured, so the graph still has a point for every minute. That is easy on the battery and the allowance. In return, values arrive later ([Running on a battery](battery.md)).

## 7. Moving things: "it should be so" and "do it once"

There are two ways to move a device: **a note on the door,** and **a doorbell.** The difference shows when the device was asleep.

![A note on the door is read when the sleeping device wakes. A doorbell counts for nothing if the device does not wake in time](img/fig-note-bell.svg)

| | A note on the door: desired state | A doorbell: Command |
|---|---|---|
| What it says | "The fan should be running" | "Sound the buzzer once" |
| If it arrives several times | The result is the same | The device does it only once |
| Suits | Lights, fans, settings, a picture to show | A buzzer, opening a valve for 5 minutes, a restart |

> **If you mix them up**
> - Switch a light with Commands, and "on", "off", "on" pile up while the device sleeps. With a short time limit, none arrives. With a long one, the light flickers when the device wakes.
> - Make "ring once" a desired state, and it rings again whenever the device restarts.

If in doubt, ask: "Does it matter if this arrives more than once?" If not, put up a note. If it does, ring the bell.

## 8. Two roads: staying connected, and visiting

![A Command reaches a connected device at once. It reaches a device that visits now and then at its next visit](img/fig-two-ways.svg)

| Road | Until a Command arrives | Suits |
|---|---|---|
| **Staying connected** | At once (about a second) | Devices with power. Devices that are moved |
| **Visiting** | The next time it comes | Devices that sleep on a battery. Devices that only measure |

Think of a phone line that stays open, and of calling again each time. Staying connected uses far less of what is free for the day.

## 9. Be ready for failure

Every network fails at some point. Build these four in from the start. The sample programs and the libraries have them.

1. **Keep it and send it later.** Do not let go of a value until HubShip says it is persisted.
2. **Wait longer each time you retry.** If every device retries at the same moment, they knock over what had just come back.
3. **When refused, wait as long as you are told.** Whether you sent too much or the allowance is used up, the answer says how many seconds to wait.
4. **Decide what the device does while it is cut off.** Automations run inside HubShip. They do not reach a device that is cut off.

> **The most important thing**
> Whatever is dangerous unless it stops at once, such as fire, water or heat, must be **judged inside the device.** "Above 80°C, switch the heater off" belongs in the program of the device. Use the Automations in HubShip to notify people and to move other devices.

More about this: [Making it hard to break](reliable.md).

## 10. What to read next

It makes more sense once you have tried things. The pages go with the steps of [From beginning to end](tour.md).

| Step (From beginning to end) | Read |
|---|---|
| 3. Connect a device | This page, [Connecting a real board](board.md), [Reading sensors, moving things](sensors.md) |
| 4. Look at the values | [Designing values](data.md) |
| 5. Be notified, 6. Let it move by itself | [Building Automations](workflow.md) |
| 7. Operate it, 8. Show things on a screen | [Four ways to move things](control.md), [How connections work](connection.md) |
| 9. Add more, look after them | [More devices](fleet.md), [Handling URLs and keys](security.md) |
| 10. What to do with the records | [Money and the free allowance](costs.md) |
| 11. Take it out, stop | [Taking it out, stopping, moving](leaving.md) |

To build something useful first: [Collect the temperature of a room](make-room.md), [A button and a door](make-button.md), [Numbers on a screen in the shop](make-screen.md).

Next: [Designing values](data.md)
