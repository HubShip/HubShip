# Relays: connecting devices without Wi-Fi (draft)

One device can carry messages for small devices that do not reach the internet themselves (BLE, LoRa, over a cable). What arrives, what can be sent back, and how far can you trust it?

- **For people who use it.** Open it when you need it.
- See also: [More devices](fleet.md), [Running on a battery](battery.md)

On this page

- [1. When you need one](#1-when-you-need-one)
- [2. How it carries](#2-how-it-carries)
- [3. A device behind it looks like any other](#3-a-device-behind-it-looks-like-any-other)
- [4. Instructions to a device behind it](#4-instructions-to-a-device-behind-it)
- [5. How far you can trust it](#5-how-far-you-can-trust-it)
- [6. What to decide when you build a relay](#6-what-to-decide-when-you-build-a-relay)
- [7. When it does not work](#7-when-it-does-not-work)

## 1. When you need one

| When | Reason |
|---|---|
| You want to run for years on a coin cell | Wi-Fi uses too much power. BLE and LoRa use far less |
| The Wi-Fi does not reach (the end of a field, a warehouse, a mountain) | LoRa reaches several hundred metres to several kilometres |
| You want to connect equipment you already have | It talks only over a cable (serial, RS-485) |
| The microcontroller is too small for encryption | The relay talks encrypted in its place |

A relay is an ordinary device with mains power and Wi-Fi. It can be an ESP32, a Raspberry Pi or a computer at home.

## 2. How it carries

![The relay puts the news of the devices shed and gate behind it into one message and sends it to HubShip. The answer comes back divided by name, for each of them](img/fig-relay.svg)

- In its own message, the relay puts the part of each device behind it under that device's name. The answer comes back divided by name, too.
- How the devices behind it and the relay talk with each other is **up to you.** HubShip has no part in it.
- Up to 50 devices behind one relay. What does not fit into one message follows in the next.

In the libraries, you handle the devices behind it with the same calls.

```cpp
HubShipSide shed;
device.behind("shed", shed);        // From now on, shed talks through the relay
shed.measured("temp", 5.2);         // Say a value heard by radio as a value of shed
```

## 3. A device behind it looks like any other

- When the relay brings something under an **unknown name,** it appears in the list. **No values go in until a person says yes.**
- After that, it is like any other device: name, tags, Dataset, State, Events, what starts a Workflow.
- Values can say how many seconds ago they were measured. The device behind the relay needs no clock; the relay counts the seconds since it heard the value.
- The relay itself is a device, too. It can send its signal strength or how many devices are behind it as values of its own.

You notice for each device behind it **when it goes silent.** If the relay goes silent, all of them do. Make a Workflow for silence for the relay and for the devices behind it.

## 4. Instructions to a device behind it

You can also say desired state and Commands to a device behind a relay. They reach the relay. **From there on, it is the job of the relay.**

| The device behind it | How they get there |
|---|---|
| Always listens (a cable, radio with mains power) | The relay sends them on as soon as they arrive |
| Sleeps (a BLE sensor) | The relay keeps them and hands them over when the device comes to talk |
| Only sends and cannot listen | They do not get there. Do not use instructions |

- Radio may not get through. **The relay can say desired state again as often as it likes** (the result is the same however often it arrives).
- When the device behind it says that a Command is done, the relay passes that on. If it says nothing, the Command ends at its time limit.
- Bringing files (pictures, programs) to a device behind the relay works with the JavaScript and Python libraries. It does not yet work with the Arduino library.

## 5. How far you can trust it

**Whoever has the key of the relay can pretend to be any device behind it.** HubShip checks only as far as the relay. It cannot see what is between the relay and the devices behind it.

| Worry | What protects you |
|---|---|
| The key of the relay leaked | It can only pretend to be the devices behind that relay. Unknown names wait for a person's yes. Give the relay a new key |
| Someone else sends on the same radio | **Check who it is in the relay** (listen only to the addresses you chose. Add a mark made from a shared secret to the values). HubShip cannot protect you here |
| It picked up the same kind of sensor from next door | It appears in the list as an unknown name. If you do not say yes, it does not go in |

If you put something that must not move by itself (a lock, a valve) behind a radio, give it the mark "Only by hand" and protect the radio side, too.

## 6. What to decide when you build a relay

| What | How to think about it |
|---|---|
| The names of the devices behind it | Something that does not change (the radio address, the number burned in). In the list of HubShip you can give them a name people can read |
| How many | The memory of the relay decides. With the Arduino library, about 3 KB for each |
| How long to hold their values | The relay holds them while the Wi-Fi is down: devices × values a minute × how long it may be cut off |
| If the relay stops | All of them stop. For what matters, use two relays, or be told at once when the relay is silent |
| Moving a device to another relay | A relay and the devices behind it cannot be moved to another place. Behind a new relay, a device with the same name appears as an unknown name |

## 7. When it does not work

| What you see | Common cause |
|---|---|
| The device behind it is not in the list | It does not reach the relay. Look at the output of the relay to see whether it hears it |
| It is in the list, but no values go in | Nobody has said yes yet |
| The device behind it goes silent now and then | The radio does not get through: distance, direction, what is in between. Let the relay send the signal strength as a value |
| Instructions do not arrive | They are sent while the device does not listen. Let the relay keep them and hand them over |
| All went silent at once | The relay stopped |
| The 51st does not appear | One relay takes up to 50. Add a relay |
