# Gateways: connecting devices without Wi-Fi (draft)

One device can forward the messages of small devices that do not reach the internet themselves (BLE, LoRa, over a cable). The one that forwards is the gateway, and the ones behind it are child devices. What arrives, what can be sent back, and how far can you trust it?

- **For people who use it.** Open it when you need it.
- See also: [More devices](fleet.md), [Running on a battery](battery.md)

On this page

- [1. When you need one](#1-when-you-need-one)
- [2. How it carries](#2-how-it-carries)
- [3. A child device looks like any other](#3-a-child-device-looks-like-any-other)
- [4. Controlling a child device](#4-controlling-a-child-device)
- [5. How far you can trust it](#5-how-far-you-can-trust-it)
- [6. What to decide when you build a gateway](#6-what-to-decide-when-you-build-a-gateway)
- [7. When it does not work](#7-when-it-does-not-work)

## 1. When you need one

| When | Reason |
|---|---|
| You want to run for years on a coin cell | Wi-Fi uses too much power. BLE and LoRa use far less |
| The Wi-Fi does not reach (the end of a field, a warehouse, a mountain) | LoRa reaches several hundred metres to several kilometres |
| You want to connect equipment you already have | It communicates only over a cable (serial, RS-485) |
| The microcontroller is too small for encryption | The gateway does the encrypted communication in its place |

A gateway is an ordinary device with mains power and Wi-Fi. It can be an ESP32, a Raspberry Pi or a computer at home.

## 2. How it carries

![The gateway puts the messages of the child devices shed and gate into one message and sends it to HubShip. The answer comes back divided by name, for each of them](img/fig-relay.svg)

- In its own message, the gateway puts the part of each child device under that device's name. The answer comes back divided by name, too.
- How the child devices and the gateway communicate with each other is **up to you.** HubShip has no part in it.
- Up to 50 child devices behind one gateway. What does not fit into one message follows in the next.

In the libraries, you handle the child devices with the same calls.

```cpp
HubShipSide shed;
device.behind("shed", shed);        // From now on, shed reports through the gateway
shed.measured("temp", 5.2);         // Send a value received by radio as a value of shed
```

## 3. A child device looks like any other

- When the gateway brings something under an **unknown name,** it appears in the list. **No values go in until a person approves it.**
- After that, it is like any other device: name, tags, Dataset, reported state, Events, the trigger of an Automation.
- Values can say how many seconds ago they were measured. The child device needs no clock; the gateway counts the seconds since it received the value.
- The gateway itself is a device, too. It can send its signal strength or how many devices are behind it as values of its own.

You notice for each child device **when it goes offline.** If the gateway goes offline, all of them do. Make an Automation that notifies you when a device goes offline, for the gateway and for the child devices.

## 4. Controlling a child device

You can also set a desired state for a child device, and send Commands to it. They reach the gateway. **From there on, it is the job of the gateway.**

| The child device | How they get there |
|---|---|
| Can always receive (a cable, radio with mains power) | The gateway sends them on as soon as they arrive |
| Sleeps (a BLE sensor) | The gateway keeps them and hands them over when the child device next reports |
| Only sends and cannot receive | They do not get there. Do not use desired state or Commands |

- Radio may not get through. **The gateway can send the desired state again as often as it likes** (the result is the same however often it arrives).
- When the child device answers that a Command is done, the gateway passes that on. If it does not answer, the Command ends at its expiry.
- Bringing files (pictures, programs) to a child device works with the JavaScript and Python libraries. It does not yet work with the Arduino library.

## 5. How far you can trust it

**Whoever has the Device URL of the gateway can pretend to be any child device behind it.** HubShip checks only as far as the gateway. It cannot see what is between the gateway and the child devices.

| Worry | What protects you |
|---|---|
| The Device URL of the gateway leaked | It can only pretend to be the child devices behind that gateway. Unknown names wait for a person's approval. Regenerate the Device URL of the gateway |
| Someone else sends on the same radio | **Check who it is in the gateway** (receive only from the radio addresses you chose. Add a mark made from a shared secret to the values). HubShip cannot protect you here |
| It picked up the same kind of sensor from next door | It appears in the list as an unknown name. If you do not approve it, it does not go in |

If you put something that must not move by itself (a door lock, a valve) behind a radio, give it the mark "Manual only" and protect the radio side, too.

## 6. What to decide when you build a gateway

| What | How to think about it |
|---|---|
| The names of the child devices | Something that does not change (the radio address, the number burned in). In the list of HubShip you can give them a name people can read |
| How many | The memory of the gateway decides. With the Arduino library, about 3 KB for each |
| How long to hold their values | The gateway holds them while the Wi-Fi is down: devices × values a minute × how long it may be cut off |
| If the gateway stops | All of them stop. For what matters, use two gateways, or be notified at once when the gateway goes offline |
| Moving a child device to another gateway | A gateway and its child devices cannot be moved to another Workspace. Behind a new gateway, a device with the same name appears as an unknown name |

## 7. When it does not work

| What you see | Common cause |
|---|---|
| The child device is not in the list | It does not reach the gateway. Look at the output of the gateway to see whether it receives it |
| It is in the list, but no values go in | Nobody has approved it yet |
| The child device goes offline now and then | The radio does not get through: distance, direction, what is in between. Let the gateway send the signal strength as a value |
| A desired state or a Command does not arrive | It is sent while the child device does not receive. Let the gateway keep it and hand it over |
| All went offline at once | The gateway stopped |
| The 51st does not appear | One gateway takes up to 50. Add a gateway |
