# Your first HubShip (draft)

Systems that connect devices and collect values mostly have the same shape. If you know that shape, and the reason for each part, new features will not confuse you later. What is particular to HubShip (it sits in your own account, and a key becomes an address) is explained here, too.

- If you do not know what HubShip is, read [What you can do with HubShip](before.md).
- **For people who use it.** The steps are in [From beginning to end](tour.md). This page is the "why" behind them.
- What goes on inside Cloudflare is in [How it works behind the scenes](how-it-works.md).

On this page

- [1. The whole shape: why something sits in between](#1-the-whole-shape-why-something-sits-in-between)
- [2. Why it sits in your own account](#2-why-it-sits-in-your-own-account)
- [3. Three words to remember](#3-three-words-to-remember)
- [4. Sending a value](#4-sending-a-value)
- [5. The key: the address says which device it is](#5-the-key-the-address-says-which-device-it-is)
- [6. How often it talks](#6-how-often-it-talks)
- [7. Moving things: "it should be so" and "do it once"](#7-moving-things-it-should-be-so-and-do-it-once)
- [8. Two roads: staying connected, and visiting](#8-two-roads-staying-connected-and-visiting)
- [9. Be ready for failure](#9-be-ready-for-failure)
- [10. What to read next](#10-what-to-read-next)

## 1. The whole shape: why something sits in between

![Devices and people never talk directly. Both talk to HubShip, which sits in between](img/fig-whole.svg)

Devices and people do not talk to each other directly. Both talk to the HubShip Worker. **It is always the device or the person who starts.** The Worker never calls a device.

Why not connect them directly?

- A device at home or in a field cannot be called from outside. The router stops connections from outside, and the address changes.
- A device on a battery is asleep most of the time.
- People do not always have the screen open. Even then, values should be kept and rules should run.

So the device speaks first, outward. The Worker works like a mailbox: it holds what is to be handed over until the device comes by.

> **If you did not**
> You could open a hole in the router and call the device from outside. Then attacks from all over the world reach it. Cases of devices with old software being taken over started from this shape.

## 2. Why it sits in your own account

Many services connect everyone's devices to servers that someone runs. HubShip has **no service that anyone runs.** The Worker is placed on the Cloudflare account of each person who uses it.

| | A service someone runs | HubShip, in your own account |
|---|---|---|
| Where the values are | With the company | Inside your own account |
| Money | Monthly, by devices or messages | Nothing, within Cloudflare's free allowance. To go beyond it, you choose a paid plan yourself |
| If the service ends | You can no longer use it | What you installed keeps running |
| Effort to set up | You sign up | You install it once ([Installing](install.md)) |
| When you are stuck | You ask the company | You look into it yourself |

In return, **the allowance and the keys are yours to look after.** The free allowance is counted by the day. When it is used up, nothing runs until it is back. Whoever can get into the Cloudflare account can see everything.

## 3. Three words to remember

| Word | What it is | For example |
|---|---|---|
| **Place** (Namespace) | Holds devices, values and rules together. It is also the unit for inviting people, exporting, and removing | Greenhouse 1, home, the second shop |
| **Device** | One thing that talks. It has a name, tags and a key | Thermometer A, the fan, the screen at the entrance |
| **Dataset** | Where values go. One is made when you add a device | The temperature of Greenhouse 1 |

**Values go into the Dataset, not into the device.** If a thermometer breaks and is replaced, the graph of Greenhouse 1 goes on. Several thermometers can share one Dataset; which one a value came from is kept.

## 4. Sending a value

The smallest way is to POST this to the address of the device.

```sh
curl -X POST "https://<address>/<key of the device>" -d '{"now": {"temp": 21.5}}'
```

| Part | Meaning |
|---|---|
| `https://<address>` | The address of your Worker. It is set when you install |
| `/<key of the device>` | Which device it is. Shown once, when you add the device |
| `{"now": {"temp": 21.5}}` | "The value named temp, measured now, is 21.5." You choose the name |

The answer holds the Worker's clock, the pace to talk at, and what is waiting for the device (desired state, Commands). **Sending and receiving are done in one round trip.**

Without a device, **"Send in its place"** on the screen does the same.

`now` is the simplest way, and one that **can lose values**: what was measured while the connection was down is kept nowhere. The way that loses nothing adds a number and "how many seconds ago" to each value. The sample programs (Arduino, JavaScript, Python) use that way from the start.

## 5. The key: the address says which device it is

A device goes through no steps to identify itself. **The key is part of the address.**

- Each device has one key. It is shown once when you add the device, and never again.
- Whoever knows the key can send values as that device and read what it is told. **They cannot see or change any other device.**
- If you think it got out, give the device a new key on the screen. The old one stops working at once. The name, the records and the rules go on.

> **Take care**
> Do not put a program with a key in it in a public place such as GitHub. If you did, change the key. To load the same program onto many devices, use a joining key instead of a key for each.

## 6. How often it talks

The time between messages is one of the most important choices. A shorter time shows more detail, but costs more of these:

| What grows | What happens |
|---|---|
| Battery | Every use of the radio takes power. Wi-Fi is especially hungry |
| Free allowance | For a device that visits, each visit counts once at the entrance and once at the place. Every minute, that is 1,440 a day for one device. The allowance is 100,000 a day |
| Amount of values | Storage fills up sooner |

Ask yourself: "When I see this value, within how many seconds do I have to do something?" For the temperature of a room or a greenhouse, 1 to 10 minutes is often enough.

**The Worker sets the pace, not the program of the device** (it is `every` in the answer; 60 seconds at first). You can change it on the screen for one device, for a group, or for all, without touching the devices.

> **Tip**
> You can measure every minute and send ten values together every 10 minutes. Each value says how many seconds ago it was measured, so the graph still has a point for every minute. That is easy on the battery and the allowance. In return, values arrive later.

## 7. Moving things: "it should be so" and "do it once"

There are two ways to move a device. Which one you use decides what happens when the device was asleep or cut off.

| | Desired state | Command |
|---|---|---|
| What it says | "It should be so" (the fan is running) | "Do this once" (sound the buzzer) |
| If it arrives several times | The result is the same | The device does it only once; it knows it by its number |
| If the device was asleep | When it wakes, it gets only what holds now | If it comes in time, it does it. If not, it does not |
| How you know the result | The device says its State. The same name is compared, and you see when they match | The device says that it is done, and what came of it |
| Suits | Lights, fans, settings, a picture to show | A buzzer, opening a valve for 5 minutes, a restart |

> **If you mix them up**
> - Switch a light with Commands, and "on", "off", "on" pile up while the device sleeps. With a short time limit, none arrives. With a long one, the light flickers when the device wakes.
> - Make "ring once" a desired state, and it rings again whenever the device restarts.

If in doubt, ask: "Does it matter if this arrives more than once?" If not, use the desired state. If it does, use a Command.

## 8. Two roads: staying connected, and visiting

![A device that stays connected is told at once. A device that visits is told the next time it comes](img/fig-two-ways.svg)

| Road | Until it is told something | Suits |
|---|---|---|
| **Staying connected** (`wss://…`) | At once (about a second) | Devices with power. Devices that are moved |
| **Visiting** (`https://…`) | The next time it comes | Devices that sleep on a battery. Devices that only measure |

The key and the form of the messages are the same. You switch by changing only the beginning of the address in the program. They use the free allowance very differently: staying connected takes far less.

## 9. Be ready for failure

Every network fails at some point. Build these four in from the start. The sample programs and the libraries have them.

1. **Keep it and send it later.** Do not let go of a value until the Worker says it is written.
2. **Wait longer each time you retry.** If every device retries at the same moment, they knock over what had just come back.
3. **When refused, wait as long as you are told.** Whether you talked too much or the allowance is used up, the answer says how many seconds to wait.
4. **Decide what the device does while it is cut off.** Rules (Workflows) run inside the Worker. They do not reach a device that is cut off.

> **The most important thing**
> Whatever is dangerous unless it stops at once, such as fire, water or heat, must be **judged inside the device.** "Above 80°C, switch the heater off" belongs in the program of the device. Use the rules in the Worker to tell people and to move other devices.

## 10. What to read next

It makes more sense once you have tried things. The pages go with the steps of [From beginning to end](tour.md).

| Step (From beginning to end) | Read |
|---|---|
| 3. Make a place and connect a device | This page, [Connecting a real board](board.md), [Reading sensors, moving things](sensors.md) |
| 4. Look at the values | [Designing values](data.md) |
| 5. Be told, 6. Let it move by itself | [Building Workflows](workflow.md) |
| 7. Move things by hand, 8. Show things on a screen | [Four ways to move things](control.md), [How connections work](connection.md) |
| 9. Add more, look after them | [More devices](fleet.md), [Keeping it safe](security.md) |
| 10. What to do with the records | [Money and the free allowance](costs.md) |
| 11. Take it out, stop | [Taking it out, stopping, moving](leaving.md) |

To build something useful first: [Tell me when it gets hot](make-room.md), [A button and a door](make-button.md), [Numbers on a screen in the shop](make-screen.md).

Next: [Designing values](data.md)
