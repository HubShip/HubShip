# From what you want to what you need (draft)

For each thing you may want: the device, the parts, the effort and the money. And what it is not suited to. Tables and a checklist to help you decide.

- **For people who have not started yet.** If you do not know HubShip, read [What you can do with HubShip](before.md) first.
- If you would rather touch than read, go to [Try all of it on your own computer](try.md). It takes no Cloudflare account and no device.
- For the kind of sensor, how many, and their power, see [Uses, and the devices they need](uses.md).
- These guides call whatever you connect to HubShip a **device**: a small computer with a sensor or the like joined to it (a microcontroller), a program on a computer, or a page in a browser.
- 【Undecided: when it will be released】 What you can try today is the demo on your own computer. This page describes the finished product. How it is deployed is in [Deploying](install.md).

On this page

- [1. From what you want to what you need](#1-from-what-you-want-to-what-you-need)
- [2. What it takes](#2-what-it-takes)
- [3. What it costs](#3-what-it-costs)
- [4. What you do, and what HubShip does](#4-what-you-do-and-what-hubship-does)
- [5. What it is not suited to](#5-what-it-is-not-suited-to)
- [6. How to go about it: start small](#6-how-to-go-about-it-start-small)
- [7. Before you decide](#7-before-you-decide)

## 1. From what you want to what you need

"Standard" means that deploying HubShip to a free account (putting the program there and setting it running) is enough. "Extra" means another sign-up or another part.

### To know

| You want | At the device | In HubShip | Try it |
|---|---|---|---|
| To look back on the temperature of a room | A microcontroller and a temperature sensor | Standard | [Collect the temperature of a room](make-room.md) |
| To be notified when it gets hot | The same | Standard, and a browser that may show notifications | The same page |
| To notice a door or window left open | A microcontroller and a magnetic switch | Standard | [A button and a door](make-button.md) |
| To know when a device or a computer has stopped | Anything that is connected | Standard | [Try all of it](try.md), chapter 7 |
| To measure where there is no power, in a field or on a hill | A microcontroller that sleeps on a battery, and **Wi-Fi or another line that reaches it** | Standard | [Running on a battery](battery.md) |
| To measure where Wi-Fi does not reach | Devices with a radio such as LoRa, and one gateway (a device that forwards what it receives by radio to HubShip) within reach of Wi-Fi | Standard | [Gateways: connecting devices without Wi-Fi](relay.md) |

### To move things

| You want | At the device | In HubShip | Try it |
|---|---|---|---|
| A button that lights a lamp far away | A device with the button, a device with the lamp | Standard | [A button and a door](make-button.md) |
| The fan to run only while it is hot | A device that measures, a device that can switch the fan | Standard | [Collect the temperature of a room](make-room.md), chapter 7 |
| The air conditioner to follow the clock | A device that acts as the infrared remote. **The program that learns and sends the signal is yours to supply** | Standard | [Automation recipes](recipes.md), chapter 7 |
| The lights on when you get home | A device with the light, and a setting on your phone | Standard | [A phone as the trigger](phone.md) |
| To move a smart appliance from a shop | Nothing (its maker's API is called) | **Extra:** an account and a key from that maker. Without an API it cannot be done | [Automation recipes](recipes.md), chapter 16 |

### To show it, or let others use it

| You want | At the device | In HubShip | Try it |
|---|---|---|---|
| The numbers of every shop on a screen | A screen with a browser; an old tablet will do | Standard | [Numbers on a screen in the shop](make-screen.md) |
| Your family or a manager to look and to use it | Nothing | Standard. Turn authentication on, add them and choose a role (what each may do) | [Deploying](install.md), chapter 4 |
| To use it from an app you wrote | Nothing | Standard. An API key (a key for your program) | [From your own programs](app.md) |
| Notifications to Slack or another service | Nothing | **Extra:** an account there | [Automation recipes](recipes.md), chapters 18 to 21 |
| Notifications by email | Nothing | **Extra:** a domain of your own, or a service that sends mail | — |
| Anyone to see it without a secret URL or a sign-in | Nothing | **Extra.** Its form is not decided yet | — |

## 2. What it takes

![What it takes: what you have, what is free, what you buy, and what you do yourself](img/fig-needs.svg)

### For everyone

| What | More about it |
|---|---|
| A Cloudflare account | Free. Made with an email address |
| A browser | One that can use passkeys (signing in with a fingerprint, a face or the lock of the screen). The ordinary browser of a recent phone or computer |
| Deploying HubShip | Once. Fork on GitHub and connect Cloudflare, or clone and deploy from the command line ([Deploying](install.md)) |

### To connect a device

| What | More about it |
|---|---|
| Something to be the device | For the first one we suggest an **ESP32 development board**. It is the only microcontroller checked on real hardware. On a computer or a Raspberry Pi, use JavaScript or Python |
| Sensors, buttons, relays | Whatever your purpose needs. See chapter 1 |
| Wi-Fi | Most ESP32 boards use 2.4 GHz only |
| A program for the device | **You put it there yourself.** The HubShip library connects, keeps and retries. You write how to measure and how to move |

> **A sensor from a shop will not simply connect**
> Most thermometers and appliances you can buy connect only to their maker's service. HubShip can connect to something **you can program**, or something **with an API that others may call**. Check which one it is before you buy.

### How much you do yourself

![Four steps of what you do yourself. 1 Fill in blanks on the screen. 2 Load a sample program. 3 Join parts with wires. 4 Write a program](img/fig-stairs.svg)

| You want | You need to know |
|---|---|
| To look in the Console (the web page for settings and control), to make Automations (settings that say "when this happens, do that"), to add people | Nothing. You fill in blanks |
| To load a sample program | How to upload with the Arduino IDE ([Connecting a real board](board.md) has the steps) |
| To change a sensor or do the wiring | The first steps of electronics |
| An Automation that the blanks do not cover | How to read and write JSON. You can copy from the [Automation recipes](recipes.md) |
| To connect your own app | How to write a program that sends and receives over HTTP |

## 3. What it costs

| What | Money |
|---|---|
| HubShip | Nothing |
| Cloudflare | **On the free plan, no bill comes.** When the allowance of the day is used up, it stops until the allowance is back (00:00 UTC) |
| Devices, sensors | You buy them. For the first one, about $20 for the board of the small computer and about $6 for the part that measures temperature and humidity ([a board](https://www.adafruit.com/product/5400) and [a part](https://www.adafruit.com/product/4885) at Adafruit, prices seen on 30 December 2026) |
| Power, internet | What you use already |
| A domain, a paid plan, other services | Only if you want to add them |

Roughly how many devices fit within the free allowance:

| How the device connects | About |
|---|---|
| Powered, and stays connected | Several hundred |
| Sends every 10 minutes | 200 |
| Sends every minute, each time anew | 20 |

A home or one shop will hardly reach the limit. More in [Money and the free allowance](costs.md).

## 4. What you do, and what HubShip does

No company runs it for you. This is the greatest difference from renting a service.

| HubShip and Cloudflare do | You do |
|---|---|
| Run the servers and look after them | Build the devices, supply power and Wi-Fi |
| Keep the values, run the Automations, send the notifications | Decide what to be notified of and what to move |
| Reconnect devices, send values again | Replace a device that broke |
| Notify you when the allowance is running low | Look now and then whether all is well. Keep a copy |
| Notify you of a new version | Decide whether to move to it |

What looking after it involves is in [Operating it](operate.md).

## 5. What it is not suited to

| You want | Why it does not suit |
|---|---|
| The **only** protection against fire or gas, or in medical or personal care | The line and the allowance can both stop. Guard what is dangerous inside the device, or with equipment made for it |
| Video from a security camera, sound recordings | Too heavy. A small still picture now and then is possible |
| Dozens of readings a second, fine control of a machine | Sum it up in the device and send only the result |
| To run where there is no internet | The Automations run at Cloudflare |
| Customer accounts, bookings, payments | It has no system for dealing with customers |
| Thousands of devices, or devices that belong to people you do not know | It is for small and medium sites |
| Devices that speak only MQTT, as they are | It has no MQTT. A device has to translate in between |

The other limits are in [What it cannot do, and its limits](limits.md).

## 6. How to go about it: start small

Take the next step when the last one works. You can stop at any step.

| Step | What you do | What is new | Page |
|---|---|---|---|
| 0 | Touch everything in the demo | A computer, Node.js | [Try all of it](try.md) |
| 1 | Deploy it to your own account | A Cloudflare account | [Deploying](install.md) |
| 2 | Connect one device, see its value | An ESP32 | [Connecting a real board](board.md) |
| 3 | Be notified, and move something | A sensor, a button | [Collect the temperature of a room](make-room.md), [A button and a door](make-button.md) |
| 4 | Add more, show it to others | A few more devices | [Numbers on a screen in the shop](make-screen.md), [More devices](fleet.md) |

If you buy one thing first, make it **one ESP32 development board with an LED and a button on it.** You can get through step 2 without a sensor.

## 7. Before you decide

- [ ] What I want is in the tables of chapter 1, or can be said as measuring, telling and moving
- [ ] None of chapter 5 applies
- [ ] I can program the thing I want to connect, or it has an API that others may call
- [ ] There is power and Wi-Fi where it goes, or I am ready to use a battery or a gateway
- [ ] If it stops, that is a nuisance and not a danger
- [ ] I am fine with looking after it myself

If you ticked them all, go on to [Try all of it on your own computer](try.md).
