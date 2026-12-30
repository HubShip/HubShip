# Guides (draft)

The guides of HubShip are written for different readers. These pages are in English:

- All of them describe HubShip **as it will be when finished**. What is not decided is marked 【Undecided】.
- The figures about Cloudflare were checked in its official documents on 25 December 2026. Prices and limits change.
- [日本語のガイド](README.ja.md)

## Before you start

| Page | What is in it |
|---|---|
| [What you can do with HubShip](before.md) | For people who do not know HubShip. Only what it can do, place by place. Start here |
| [Uses, and the sensor nodes they need](uses.md) | Home, farm, shop, factory, hills: what you can do, which parts, how many, which power and connection. Tables to look up by part |
| [From what you want to what you need](needs.md) | Devices, parts, effort and money. What it is not suited to. A checklist before you decide |

## Build something

Choose by what you will have at the end. Start each after [Connecting a real board](board.md), or with the [demo](try.md).

| Page | What you will have | Devices |
|---|---|---|
| [Try all of it on your own computer](try.md) | Look, set, be told, connect, notice a stop, take it out: each once | None, and no account |
| [Tell me when it gets hot](make-room.md) | A record of the temperature. When it is hot, a notice on your phone and an LED in place of a fan | One ESP32, a temperature and humidity sensor |
| [A button and a door](make-button.md) | A button that switches a light far away. A door that tells you when it stays open | One or two ESP32, a button, a magnetic switch |
| [Numbers on a screen in the shop](make-screen.md) | The number of each shop on a browser screen, largest first | A screen with a browser |

## Use it

| Page | What is in it |
|---|---|
| [From beginning to end](tour.md) | Install it, use it, stop: the steps. Start here |
| [Installing](install.md) | How to install it on your own Cloudflare account |
| [Your first HubShip](start.md) | The whole shape. Why something sits in between, why it is in your own account. Keys, pace, the two ways to move things |
| [Connecting a real board](board.md) | Send one value from an ESP32 and turn on its LED from the screen. When it does not connect |
| [Reading sensors, moving things](sensors.md) | Temperature, humidity, water, soil, level, weight, movement, rain. Relays and servos. Wiring and short programs for each |

## In Japanese only, so far

These pages are not in English yet.

| Page | What is in it |
|---|---|
| [Designing values](data.ja.md) | Names and units, how to split Datasets, "how many seconds ago", sending together, how long values stay |
| [Building Workflows](workflow.ja.md) | When they start and when they do not. Deciding by how long it lasted. Noticing silence |
| [Four ways to move things](control.ja.md) | Desired state, State, Command, Event, and what happens if you mix them up |
| [How connections work](connection.ja.md) | Staying connected and visiting. "Heard" and "written". When you are cut off |
| [Keeping it safe](security.ja.md) | Kinds of secrets and where they are, how they get out, what to do then |
| [More devices](fleet.ja.md) | Places and tags, joining keys, replacing and moving, inviting people |
| [Updating the programs of devices](updating-devices.ja.md) | Updates that can go back, spreading little by little |
| [Making it hard to break](reliable.ja.md) | Cut off, no answer, a wrong clock, a restart, refused. Breaking it on purpose |
| [Money and the free allowance](costs.ja.md) | What uses the allowance, how many devices fit, what happens when it runs out |
| [Taking it out, stopping, moving](leaving.ja.md) | Export and restore, going back in time, moving house |
| [Operating it](operate.ja.md) | Who does what, what to look at, versions, copies, people coming and going |
| [Workflow recipes](recipes.ja.md) | Settings for 28 common cases, to copy and change |
| [When things go wrong](pitfalls.ja.md) | From symptom to cause |
| [Reading runs and Events](trace.ja.md) | Where to look first, and in which order |
| [Words](words.ja.md) | The words of the guides and the screen, and what other services call them |
| [Libraries](library.ja.md) | Arduino, JavaScript, Python: who does what, and the same names in each |
| [Running on a battery](battery.ja.md) | How many days it lasts. Reaching a device that sleeps |
| [Relays](relay.ja.md) | Connecting devices without Wi-Fi (BLE, LoRa, wires) |
| [From your own programs](app.ja.md) | Reading and moving with a key for apps. Being called by a Workflow. Letting an AI use it |
| [Testing devices automatically](test.ja.md) | Ask, wait, compare. Write it with a pretend device, run it on a real one |
| [What it cannot do, and its limits](limits.ja.md) | Limits that are set, the free allowance, what it leaves out on purpose |
| [A phone as the trigger](phone.ja.md) | Start a Workflow when you arrive or leave |
| [For people who were invited](invited.ja.md) | Getting in, what you can do, what to keep in mind |
| [Writing a client: the device](client-device.ja.md) | Everything a device has to promise, in stages, and how to test it |
| [Writing a client: the app](client-app.ja.md) | Everything an app has to know: keys, paths, answers, errors |
| [How it works behind the scenes](how-it-works.ja.md) | Starting from what Cloudflare is. The parts, and six scenes of what goes on |
| [Building a service like this](build-your-own.ja.md) | What to decide first, what to store where, and what to leave alone |
| [Adding parts of Cloudflare](cloudflare-parts.ja.md) | Every part, what it costs, what it makes possible, and when to choose which |
