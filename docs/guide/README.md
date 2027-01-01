# Guides

The guides of HubShip are divided into **six kinds, by reader and purpose.** They differ in how they are written and how deep they go.

| Reader | Wants to know | How it is written |
|---|---|---|
| **Before using it** | What can it do, and what does it take? | Introductions, place by place, and tables to look up what you want. Not how to do it |
| **People who use it** | Deploying, connecting, using. Why it is done this way, and what happens if not | Steps and the reasons for them. Not what goes on inside Cloudflare |
| **Invited people** | Getting in, looking, moving things. Not deploying | One page. Five minutes |
| **People who write a client** | Writing the program of a device or an app themselves. Everything it has to promise, and how to test it | The forms of messages and answers, refusals, the order to keep, lists |
| **People who want to know how it works** (new to it) | What goes on behind the scenes, and where money is spent | Comparisons, and the flow of what happens. Not how to build it |
| **People who build something like it** (with experience) | Criteria and fine points for building a new service | Choosing parts, numbers, what not to do |

- All of them describe HubShip **as it is when finished.** The distance from the present build is gathered in "How far the present build gets", below.
- The figures about Cloudflare were checked in its official documents on 25 December 2026. Prices and limits change.
- [日本語のガイド](README.ja.md)

## Before you start

| Page | What is in it |
|---|---|
| [HubShip at a glance](https://hubship.github.io/HubShip/overview.html) | Start here. What goes where and what you need, in one picture that fills in as you read |
| [What you can do with HubShip](before.md) | For people who do not know HubShip. Only what it can do, place by place |
| [Uses, and the devices they need](uses.md) | Home, farm, shop, factory, hills: what you can do, which parts, how many, which power and connection. Tables to look up by part |
| [From what you want to what you need](needs.md) | Devices, parts, effort and money. What it is not suited to. A checklist before you decide |

## Build something

Choose by what you will have at the end. Start each after [Connecting a real board](board.md), or with the [demo](try.md).

| Page | What you will have | Devices |
|---|---|---|
| [Try all of it on your own computer](try.md) | Look, set, be notified, connect, notice a stop, take it out: each once | None, and no account |
| [Collect the temperature of a room](make-room.md) | A record of the temperature to look back on. If you want, a notification on your phone when it is hot, and an LED in place of a fan | One ESP32, a temperature and humidity sensor |
| [A button and a door](make-button.md) | A button that switches a light far away. A door that notifies you when it stays open | One or two ESP32, a button, a magnetic switch |
| [Numbers on a screen in the shop](make-screen.md) | The number of each shop on a browser screen, largest first | A screen with a browser |

## Getting started

| | Page | What is in it |
|---|---|---|
| | [From beginning to end](tour.md) | Deploy it, connect, use it, stop: the steps |
| | [Deploying](install.md) | How to deploy it to your own Cloudflare account |
| 1 | [Your first HubShip](start.md) | Why it has this shape. One picture for each chapter, no steps and no programs |

## Part 1: Values, even without a device

With "Simulate the device" in the Console you send values, store them, look at them, and move things with Automations.

| | Page | What is in it | Steps (From beginning to end) |
|---|---|---|---|
| 2 | [Designing values](data.md) | Fields and units, how to split Datasets, "how many seconds ago", sending together, retention | Chapter 4 |
| 3 | [Building Automations](workflow.md) | When they start and when they do not. Deciding by how long it lasted. Noticing that a device went offline | Chapters 5 and 6 |

## Part 2: Adding devices

| | Page | What is in it | Steps (From beginning to end) |
|---|---|---|---|
| 4 | [Four ways to move things](control.md) | Desired state, reported state, Command, Event, and what happens if you mix them up | Chapters 7 and 8 |
| 5 | [How connections work](connection.md) | Staying connected and visiting. "Acknowledged" and "persisted". When you are cut off |  |
| 6 | [Connecting a real board](board.md) | Send one value from an ESP32 and turn on its LED from the Console. When it does not connect | Chapter 3 |
| 7 | [Handling URLs and keys](security.md) | The kinds of URLs and keys, how to handle them, what to do when one gets out, when to turn authentication on | Chapters 2 and 4 |
| 8 | [More devices](fleet.md) | Sorting with tags, Provisioning URLs, replacing and letting go, inviting people | Chapter 9 |
| 9 | [Updating the programs of devices](updating-devices.md) | Updates that can be rolled back, staged rollout | Chapter 9 |
| 10 | [Making it hard to break](reliable.md) | Cut off, no answer, a wrong clock, a restart, refused. Breaking it on purpose |  |

## Part 3: Going on using it

| | Page | What is in it | Steps (From beginning to end) |
|---|---|---|---|
| 11 | [Money and the free allowance](costs.md) | What uses the allowance, how many devices fit, what happens when it runs out | Chapter 10 |
| 12 | [Taking it out, stopping, moving](leaving.md) | Export and restore, going back in time, moving house | Chapter 11 |
| 13 | [Operating it](operate.md) | Who does what, what to look at, versions, copies, people coming and going | Chapters 9 and 12 |

## When you need it

In no order. Open them when you are in trouble or use that function.

| Page | What is in it |
|---|---|
| [Automation recipes](recipes.md) | Settings for 28 common cases, to copy and change |
| [When things go wrong](pitfalls.md) | From symptom to cause |
| [Reading runs and Events](trace.md) | Where to look first, and in which order |
| [Terms](words.md) | The terms of the guides and the Console, and what other services call them |
| [Reading sensors, moving things](sensors.md) | Temperature, humidity, water, soil, level, weight, movement, rain. Relays and servos. Wiring and short programs for each |
| [Libraries](library.md) | Arduino, JavaScript, Python: who does what, and the same names in each |
| [Running on a battery](battery.md) | How many days it lasts. Reaching a device that sleeps |
| [Gateways](relay.md) | Connecting devices without Wi-Fi (BLE, LoRa, wires) |
| [From your own programs](app.md) | Reading and moving with an API key. Being called by an Automation. Letting an AI use it |
| [Testing devices automatically](test.md) | Ask, wait, compare. Write it with a pretend device, run it on a real one |
| [What it cannot do, and its limits](limits.md) | Limits that are set, the free allowance, what it leaves out on purpose |
| [A phone as the trigger](phone.md) | Start an Automation when you arrive or leave |

## What to keep in mind when using it

- **Watch the allowance yourself.** The free allowance is for a day. When it is used up, nothing runs until 00:00 UTC. Do not leave something that has to be stopped to HubShip alone.
- **A Device URL is a secret.** Do not let a Device URL get into photos or posts.
- **Nobody guarantees storage or running.** What runs it is your own account. Make your own backups.
- **You may make mistakes.** URLs and keys can be regenerated. A HubShip can be put in place again. You can go back up to 30 days.

## How it works

| Page | What is in it |
|---|---|
| [How it works behind the scenes](how-it-works.md) | Starting from what Cloudflare is. With a reception desk and rooms, it follows a temperature until the fan runs. Money, safety and limits, too |

## Invited people

| Page | What is in it |
|---|---|
| [For people who were invited](invited.md) | Getting in, what you can do, what to keep in mind |

## People who write a client

Not needed if you only use the libraries. For moving to a language or microcontroller without one, correcting a library, or connecting your own app or service.

| Page | What is in it |
|---|---|
| [Writing a client: the device](client-device.md) | Everything a device has to promise, in stages, and how to test it |
| [Writing a client: the app](client-app.md) | Everything an app has to know: API keys, paths, answers, errors |

## Building something like it

| Page | What is in it |
|---|---|
| [Building a service like this](build-your-own.md) | What to decide first, what to store where, and what to leave alone |
| [Adding parts of Cloudflare](cloudflare-parts.md) | Every part, what it costs, what it makes possible, and when to choose which |

## How far the present build gets

These notes are working material, in Japanese only.

| Note | What was looked at |
|---|---|
| [Does the implementation fit into the guide?](../research/guide-fit.ja.md) | The steps (From beginning to end) |
| [Does the present form reach what the guides for use say?](../research/guide-fit-use.ja.md) | The 21 pages for people who use it |
| [Does the present form reach what the building guide says?](../research/guide-fit-build.ja.md) | How it works, building something like it |
| [The level of the guides](../research/guide-bar.ja.md) | The distance to the model that was set as the aim |
| [Where the guides are ahead](../research/guide-ahead.ja.md) | The guides describe the finished form. The distance from the present build is gathered here, to be closed |
| [List of gaps](../research/gaps.ja.md) | What is missing, gathered in one place |
