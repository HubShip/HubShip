# Uses, and the devices they need

Home, farm, shop, factory. What you can do with each, and **which devices (small computers with a sensor or the like joined to them) to place, and how many**.

- **For people who have not started yet.** What HubShip is: [What you can do with HubShip](before.md).
- **Every use also takes:** GitHub and Cloudflare accounts, HubShip, and a phone or a computer to look with ([From what you want to what you need](needs.md)). This page is about what you add to those: the devices of each use.
- This page does not say how to build them. For how to read each part, see [Reading sensors, moving things](sensors.md). To build one from start to finish, begin with the [tutorials](README.md#build-something).
- The names of parts are **examples** that are often used. Anything that measures the same will do. **What has been checked is in [chapter 8](#8-what-has-been-checked).**

On this page

- [1. What a device is](#1-what-a-device-is)
- [2. Home](#2-home)
- [3. Fields, greenhouses, barns](#3-fields-greenhouses-barns)
- [4. Shops and inns](#4-shops-and-inns)
- [5. Factories, warehouses, machine rooms](#5-factories-warehouses-machine-rooms)
- [6. Hills, rivers, empty houses, schools, hobbies](#6-hills-rivers-empty-houses-schools-hobbies)
- [7. Look up by part](#7-look-up-by-part)
- [8. What has been checked](#8-what-has-been-checked)

## 1. What a device is

A small computer with a sensor or the like joined to it, one for each spot. It has four parts inside.

![Inside a device: a part that measures, a small computer, a way to connect, and power. It connects to HubShip](img/fig-node.svg)

Put in a part that switches a light or a fan, and it becomes a **device that moves something**. One device can do both.

The spot decides the type. "Type" in the tables below means this.

![Where you place it decides how it connects. With a socket and Wi-Fi, A. With Wi-Fi only, B. With neither, C, which needs one gateway where there is Wi-Fi](img/fig-node-types.svg)

| Type | What is inside | Suits | Good to know |
|---|---|---|---|
| **A Power and Wi-Fi** | An ESP32 and power from USB or the like | Home, shop, factory. Almost everything that moves something | It stays connected, so it acts at once |
| **B Battery and Wi-Fi** | An ESP32 and a battery. It sleeps, wakes now and then, and sends | No socket, but Wi-Fi reaches it | By [calculation](battery.md), a 2,000 mAh battery lasts about 52 days sending every 10 minutes, about 200 days sending every hour. It moves things only when it next wakes |
| **C Battery and a long-range radio** | A small microcontroller with LoRa or the like, and **one gateway (a device that forwards what it receives by radio to HubShip) where there is Wi-Fi** | The far end of a field, a hill, the corner of a warehouse | Up to 50 devices behind one gateway. Choose a radio that is certified for your country |
| **D Screen** | A tablet or computer with a browser | Where numbers or signs are shown | It needs no part that measures |
| **E A computer you already have** | A small program on a computer or Raspberry Pi | Servers, 3D printers | Sometimes there is nothing to add |

Where neither Wi-Fi, nor a mobile network, nor a gateway reaches, the device keeps what it measured and sends it all when it is connected again.

## 2. Home

| What you can do | What the device has | Type | How many | Take care |
|---|---|---|---|---|
| See the temperature and humidity of a room. Be told when it is hot or cold | Temperature and humidity sensor (such as SHT40) | A or B | 1 per room | Keep it out of the sun, the air conditioner's breeze, and the heat of machines |
| Switch the air conditioner by the temperature of the room | Temperature and humidity sensor, infrared LED (acts as the remote) | A | 1 in sight of the air conditioner | You cannot tell whether it really came on. Watch how the temperature changes |
| Be told that a window or the front door is open | Magnetic switch | B | 1 per window or door | If it opens and closes between two wake-ups, the device must be built so that the switch wakes it |
| Turn off all the lights with one button | Push button. On the lights, low-voltage LEDs or a part that can switch | A | 1 button, 1 per light | Do not do your own wiring of mains power (see the box) |
| Know when to air the room | CO2 sensor (such as SCD41) | A | 1 per room | It uses a lot of power (about 200 mA for a moment when it measures). Not for batteries |
| Be told when the washing is done | Vibration sensor (accelerometer), or clamp-on current sensor | A | 1 on the machine | Wait a few minutes after it stops before you call it done |
| Notice a water leak | Leak sensor that conducts when wet | A or B | 1 at each low spot | Wet it now and then to check it |
| Look after an aquarium | Waterproof temperature sensor (such as DS18B20), a part that switches the light | A | 1 per tank | Protection against an overheating heater belongs in the heater |
| Know that the mailbox or the medicine box was opened | Magnetic switch | B | 1 | Radio is weak inside a metal box |

> **Leave mains power alone**
> It can shock you or start a fire, and in many countries work on the wiring in the wall is reserved for a licensed electrician. To switch something on mains power, choose a product with an infrared remote and let the device act as the remote. Start with low voltage, such as USB or 12 V.

## 3. Fields, greenhouses, barns

| What you can do | What the device has | Type | How many | Take care |
|---|---|---|---|---|
| See the temperature and humidity of a greenhouse. Be told about heat and frost | Temperature and humidity sensor (such as SHT40) | A, B or C | 1 or 2 per greenhouse | Put it in a case that gives shade and lets air through. In direct sun it reads too high |
| Run the fan when it is hot, stop it when it is cool | Temperature and humidity sensor, a part that switches the fan | B to measure, A to move | 1 for temperature, 1 per fan | Leave the wiring of the fan to an electrician. The device only gives the signal |
| See how dry the soil is. Water it | Soil moisture sensor (capacitive), water valve or pump | A or C | 1 per row or pot | The numbers differ with the soil. Look at them dry and wet first. Give the device a time limit, so the water cannot run on |
| Be told that a trap has closed | Magnetic switch, or a switch pulled by a string | C | 1 per trap | Let it report at least once a day. Do not take an offline device for "nothing happened" |
| Temperature, humidity and air in a barn | Temperature and humidity sensor, a part that switches the fan | A | 1 per section | Dust and ammonia wear it out. Expect to replace it |
| Oxygen and temperature of a fish pen | Dissolved oxygen sensor, waterproof temperature sensor | A or C | 1 per pen | An oxygen sensor needs care and calibration (for one product, [care about once a month, and new membranes and solution](https://wiki.dfrobot.com/sen0237-a/)). **Have separate equipment that prevents suffocation** |
| Keep a record of the weight of a beehive | Weight sensor (load cell and HX711) | B or C | 1 per hive | The number drifts with temperature. Measure that as well |
| Be told when the voltage of an electric fence drops | A part connected to the output of an electric fence tester | C | 1 per fence | Do not connect the high voltage of the fence directly |

## 4. Shops and inns

| What you can do | What the device has | Type | How many | Take care |
|---|---|---|---|---|
| Keep the temperature of fridges and freezers. Be told when they get warm | Waterproof temperature sensor (such as DS18B20, −55 to 125°C) | A | 1 per fridge. One device can take several | Keep the device outside and only the wire inside. Let it tell you after 10 minutes, so opening the door does not set it off |
| Notice a fridge door left open | Magnetic switch | A or B | 1 per door | It can share a device with the temperature |
| Compare visitors between shops | Infrared motion sensor, or a counting button | A | 1 per entrance | A motion sensor gives a rough number. People side by side count as one |
| Show the numbers of each shop, largest first | None | D | 1 per screen | The devices that send the numbers are the ones that count visitors |
| Change the signs morning and evening | None | D | 1 per screen | |
| Buttons for how satisfied people are | 3 or 4 push buttons | A or B | 1 at the exit | Count quick repeated presses as one |
| Notice a door left open after closing | Magnetic switch | A or B | 1 per door | |
| See which seats or toilets are free | Magnetic switch, or motion sensor | A or B | 1 per seat or door | An infrared motion sensor loses people who sit still |

## 5. Factories, warehouses, machine rooms

| What you can do | What the device has | Type | How many | Take care |
|---|---|---|---|---|
| See whether a machine runs or has stopped | Clamp-on current sensor, vibration sensor, or a light sensor that watches the signal lamp | A | 1 per machine | Watching the lamp leaves the machine untouched |
| Count what was made | A light sensor that sees things pass, or a contact output of the machine | A | 1 per line | Machine outputs are often 24 V. Put a part in between that separates them (an optocoupler) |
| Press a call button and light a lamp far away | Push button, low-voltage lamp | A | 1 where people call, 1 where they look | Not a replacement for an emergency stop |
| Temperature and humidity of a warehouse | Temperature and humidity sensor | B or C | 2 or more, by size and shelf height | High and low spots differ |
| Show the target and the number so far | None | D | 1 per work area | |
| Heat and leaks in a machine or server room | Temperature and humidity sensor, leak sensor | A | 1 per room | If the power there fails, the device goes offline, too. Be told when it goes offline |
| Know that a server or a scheduled job is running | None (a program reports once a day) | E | 1 | |
| Ultra-low freezers (−80°C) | Platinum temperature sensor (such as Pt100) or thermocouple, and a part that reads it | A | 1 per freezer | A DS18B20 goes down to −55°C only and cannot be used |

## 6. Hills, rivers, empty houses, schools, hobbies

| What you can do | What the device has | Type | How many | Take care |
|---|---|---|---|---|
| See the water level of a river or a tank | Waterproof ultrasonic sensor (such as JSN-SR04T), or a water pressure sensor | B or C | 1 per spot | Ultrasound cannot measure too close, up to about 25 cm. Mount it further than that above the highest level |
| Keep a record of rainfall | Tipping-bucket rain gauge (a switch closes for each fixed amount) | B or C | 1 | Leaves clog it. Build the device so that it counts while asleep |
| See temperatures from places out of reach, later | Temperature and humidity sensor, and room to keep the record | B | 1 per spot | It arrives all at once when you pass by, or when it is connected |
| Damp, freezing or movement in an empty house | Temperature and humidity sensor, motion sensor, magnetic switch | B | 1 to 3 per building | Without Wi-Fi you have to supply a connection |
| The air of a classroom | CO2 sensor, temperature and humidity sensor | A | 1 per room | Keep it away from windows and from people's breath |
| An exhibit that changes when a visitor presses | Push button. On the exhibit, LEDs or a small motor | A | 1 button, 1 per exhibit | Do not rely on the Wi-Fi of the venue. Bring your own access point |
| Be told when the 3D printer is done | None (a program on the computer connected to it) | E | 1 | Not a way to watch for fire |
| Change the temperature of brewing step by step | Waterproof temperature sensor, a part that switches heating or cooling | A | 1 per vessel | Protection against overheating belongs in the heater |
| Your own weather station | Sensors for temperature, humidity, air pressure, rain and wind | A or C | 1 | Wind and rain are parts that count turns and tips |

## 7. Look up by part

### Parts that measure

| What it measures | Common part | Wires | On a battery | Good to know |
|---|---|---|---|---|
| Temperature and humidity | SHT31, [SHT40](https://sensirion.com/products/catalog/SHT40) | I2C (2) | Good | SHT40 covers −40 to 125°C |
| Temperature of water or a fridge | [DS18B20](https://www.analog.com/en/products/ds18b20.html) (on a waterproof cable) | Many can share one wire | Good | ±0.5°C from −10 to 85°C |
| CO2 | [SCD41](https://sensirion.com/products/catalog/SCD41) | I2C | Poor | 400 to 5,000 ppm |
| Doors, windows, lids | Magnetic switch (reed switch) | 1 and GND | Very good | The cheapest and simplest, and hard to get wrong |
| People moving | Infrared motion sensor (such as HC-SR501) | 1 | Depends | Only people who move. It loses those who sit still. The HC-SR501 needs 5 V and is unreliable for about a minute after power-on |
| Brightness | BH1750 and others | I2C | Good | |
| Soil moisture | Capacitive moisture sensor | A pin that reads voltage | Good | Each differs, so measure [the numbers when dry and when wet](https://wiki.dfrobot.com/sen0193/docs/18037) first. The resistive kind with bare metal corrodes |
| Weight | Load cell and [HX711](https://www.sparkfun.com/products/13879) | 2 | Good | Calibrate it with a known weight. It measures 10 or 80 times a second |
| Distance to the water | JSN-SR04T and others | 2 | Good | Needs 5 V. There are [two versions](https://ardupilot.org/copter/docs/common-jsn-sr04t.html) with different ranges |
| Electric current | Clamp-on current sensor | A pin that reads voltage | Poor | [Around both wires it reads 0, because they cancel out](https://docs.openenergymonitor.org/electricity-monitoring/ct-sensors/installation.html). Clamp one wire only. Leave the inside of the distribution board to an electrician |
| Rain | Tipping-bucket rain gauge | 1 | Very good | |
| Vibration | Accelerometer | I2C | Good | Good for "moving or not". Sum up fine waveforms inside the device |

- On an ESP32 **only certain pins can read voltage.** While Wi-Fi is in use, take [32 to 39](https://docs.espressif.com/projects/esp-faq/en/latest/software-framework/peripherals/adc.html).
- Do not connect the signal of a 5 V part directly to an ESP32, which is 3.3 V.

### Parts that move things

| What it moves | Common part | Good to know |
|---|---|---|
| Air conditioner, television, room lights | Infrared LED, and a receiver to learn the signal first | If it has a remote, nothing has to be rebuilt |
| Lamps, small fans, pumps | Relay or MOSFET (an electric switch) | Low voltage only |
| Locks, valves, lids | Servo, motorised valve | Decide first whether it opens or closes when the power fails |
| Sound, text | Buzzer, small display | |

### How to choose the type

1. **Does the device move something?** Yes → A.
2. **Is there a socket?** Yes → A. It is the least trouble.
3. **Does Wi-Fi reach it?** Yes → B.
4. No → C and one gateway. The ESP32 that acts as the gateway goes where there is power and Wi-Fi.

Outdoors, think of a waterproof case, sealing the holes for wires, and condensation, too. **Before you buy a radio part, check that it is certified for the country where you use it.** Using one that is not may break the law.

## 8. What has been checked

| What | How far |
|---|---|
| Whether these uses fit into the shape of HubShip | Chosen from [240 uses we looked at](../research/use-case-catalog.ja.md) (Japanese), those that fit or fit with some thought. Some were run with pretend devices |
| Connecting an ESP32, sending values, moving an LED | Run on real hardware |
| The sensor parts | **None has been run on real hardware yet.** The program for SHT30 / SHT31 was run on a real ESP32 with imitated answers. The programs for other parts were only compiled. The numbers come from the makers' documents |
| Days on a battery | Calculated only |
| How many to place | A first estimate. It depends on the size and on how much detail you want |

Next: money and effort are in [From what you want to what you need](needs.md)
