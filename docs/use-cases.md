# Use cases and range

The document right below the [concept](concept.md). It chooses the uses and separates what can be done from what is not covered. **Only what is settled is written here.** Ideas and material are in the documents below (chapter 1).

| What is settled | Where |
|---|---|
| There are six typical ways to use it. None of them is required | Chapter 2 (as in the concept) |
| One device, a group and all of them can be pointed at in the same form | Chapter 2, "How many devices is a matter of the target" |
| The screen for looking at collected values comes from the Worker of HubShip. It is separate from the screen for managing. Opening it costs almost nothing | Chapter 2, "The screen for looking at values" |
| Sending to the outside at set times (regular reports) is not "collect". It is a way to use what was collected | Chapter 2, "Using what was collected outside" |
| First see how far the standard (only the Worker of HubShip placed) goes; extensions come after that. Cost is looked at in five kinds | Chapter 2, "The standard, and extensions" |
| How to install and how to update are left for later | Chapter 2, "The standard, and extensions" |
| Which uses are taken and which are not | Chapter 3 |
| Values belong not to a device but to "where they are stored" | 4.1 |
| Who uses HubShip | 4.2 |

## 1. This document, and the ones below

The higher a document, the more it holds only core decisions. When a doubt comes up, compare with the document above. If they do not fit, begin the correction from the document above.

| Document | What it says |
|---|---|
| [Concept](concept.md) | The ideas everything else follows |
| This document | What is settled about uses and range |
| [Material for the use cases](use-case-options.ja.md) (Japanese) | The material used to settle this document, and ideas not settled yet |
| [What it should be](vision.md) | What is settled about how it is made |
| [Ideas for how to make it](vision-options.ja.md) (Japanese) | Ideas about how it is made that are not settled yet, and records of what was checked beforehand |
| [Material for the design](design-options.ja.md) (Japanese), [draft of the specification](spec.md) | Results of trying things, and a detailed draft of how it is made |

## 2. What can be done

The six "typical ways to use it" of the [concept](concept.md), in more detail so that they can be brought down to the specification. **None of them is required.** One alone works, and so does a combination.

| Way to use it | What is in it | What corresponds to it in Sandbox |
|---|---|---|
| **Collect** | Stores values and Events together with the time they were measured. What happened out of reach comes later, together. Values of many devices are brought to one place and compared. In a browser, you choose a place and a day and look at a graph (see "The screen for looking at values" below) | Channels, events, summaries |
| **Tell** | Notices that the value of a sensor is wrong or that a device is silent, and tells a phone or the like. Also that it is over | Rules, notices of a break |
| **Move by itself** | Moves devices and outside services, started by the time, a value, an Event, or a word from an outside service. Also waits, and takes back | Rules, schedules, messages |
| **Move by hand** | Moves things from a phone, a button or a screen. One device, or many together | States, commands |
| **Show** | Puts collected values, rankings and information on the screens of devices. Hands out what to show | Shared variables, configuration, files |
| **Manage** | What is where, and does it run? Add, replace, find the one that stopped. Renew settings and programs together | Automatic registration, profiles, tags, OTA, diagnosis |

### The screen for looking at values (settled 2026-12-25)

You choose a place and look at the collected values: "How was it yesterday?" This is the "look at them and compare them later" of "Collect". It is something other than "Show" (putting things on the screens of devices).

- **It comes from the Worker of HubShip.** It is not left to an outside tool. The screen for deciding what to show comes from the same Worker, too.
- **It is separate from the screen for managing.** The screen for managing deals with devices and settings. Graphs are not looked at there.
- **Opening it costs almost nothing.** "Almost" does not mean 0 but a cost close to the smallest possible with the standard. With only the Worker of HubShip placed, opening the screen, looking at the same thing again and narrowing it down do not count; each day or time span looked at for the first time uses the entrance once ([check 25](research/check-25-standard.ja.md), Japanese). That is within "almost nothing".
- When values are renewed (arriving while it is open, fetched when you press, once an hour or once a day) is not settled. All of them are possible.
- A page shown to many people without a key, which does not count when opened, is an extension ("The standard, and extensions" below).

### Using what was collected outside (settled 2026-12-25)

It is not one of the six ways. It is about how to use things after collecting them.

- **Sending to the outside at set times (regular reports).** It wakes at a time and sends a summary to a store or a service outside. It will probably be an extension. Where to and in what form is not considered yet.
- A person taking things out from the screen (CSV and so on) is something else. It belongs to "It is yours: they can take them out at any time" of the concept and works with the standard.

### The standard, and extensions (settled 2026-12-25)

- **The standard:** what can be used with only the Worker of HubShip placed in a free account at Cloudflare. No additional API key, no additional step, no outside service and no registered way to pay is needed.
- **Extensions:** what the standard cannot do. The people who use it add it, at a cost.
- First see how far the standard goes. Extensions come after that. All six ways take shape with the standard alone ([research note](research/standard-and-beyond.ja.md), Japanese).

Cost is not only money. Registering, and the effort of making something additional, count as cost, too. There are five kinds. They are not in order of weight.

| Kind | What the people who use it need | For example |
|---|---|---|
| 0. Standard | A free account at Cloudflare, and placing the Worker of HubShip once | Collecting values, looking at them on a screen, notices in the browser, moving equipment |
| 1. Added inside Cloudflare | Neither money nor a new registration. Effort once | A place for Git inside Cloudflare, one more Worker |
| 2. At Cloudflare, with registration or money | Registering a way to pay, or money | A domain of your own, the paid plan, a store for large files (R2) |
| 3. Outside services | Registering with that service. If it is free, only registering | Slack, LINE, Google Drive, GitHub |
| Equipment at hand | Doing something to one's own equipment | Putting a tool or an app on a computer, an automation on a phone |

**How to install and how to update are left for later.** The "placed" in "a finished product you can use as soon as it is placed", and "no everyday care" (security corrections going in by themselves), cannot be reached with the standard alone. Which way to take will be settled after looking into it a little more (the material is in 3.9 of the [research note](research/standard-and-beyond.ja.md), Japanese).

### How many devices is a matter of the target

**In every way of using it, one device, a group and all of them can be pointed at in the same form** (settled). There are no separate functions for one device and for many at once.

## 3. Which use cases are taken

Home, mountain, farm, factory and shop were the scenes thought of from the beginning. The scenes in 3.2 to 3.4 are lines drawn from the concept, not something heard from people who use it. If something does not fit, they will be looked at again.

### 3.1 Typical ones (these decide the specification)

All five ask for something different. If it can be used without strain in these five, the ones under "included" can be expected to work, too. "Move" means both by itself and by hand.

| Typical case | Mainly | What this one alone asks for strongly |
|---|---|---|
| **Home** | Move, tell | No effort. It works even if it collects no values and only operates a remote control at set times |
| **Farm (greenhouses, fields)** | Collect, tell, move | Scattered devices on batteries. Comparing across seasons. When a device breaks and is replaced, the record of that spot goes on |
| **Mountain, observing nature** | Collect | Long times out of reach. Sending together. Relays. The time of measuring is right |
| **Shops (several)** | Tell, show, collect | Keeping shops apart, and comparing them side by side. Handing out to all screens at once. People change |
| **Factory, workshop** | Collect, show, move by itself | The number of devices. Running and counts in one spot. Showing them at once on the displays at work |

### 3.2 Included (the same mechanism is enough. No function is added for them)

- The air and the equipment of buildings and workplaces. Whether meeting rooms and toilets are free (as seen by sensors)
- Empty houses, holiday homes, warehouses, aquariums, keeping animals
- Observation for schools and research, devices at exhibitions and events
- The state and the faults of machines for unattended selling and vending
- Whether servers, PCs and regular processing are running (a program is one of the devices, too)

### 3.3 With conditions (included if the mechanism is not strained)

| Use | Condition |
|---|---|
| Rankings, votes and visitor numbers of devices in shops or built into something | Up to collecting the points and numbers the devices sent, ordering and showing them. No registering of the people who play and no measures against cheating |
| Display screens (signs) | Up to handing out what to show and noticing when one stopped. Pictures are small ones. No editing tools and no delivery of video |
| Calling people, waiting in line | What can be done with buttons and displays of devices. Telling the phones of customers is not covered |
| Still pictures from cameras | A small picture now and then. Recording and video are not covered |
| The position of cars and devices carried around | Up to keeping a position now and then as one of the values. No maps and no routes. Using it to follow people is not recommended |

### 3.4 Not covered

| Use | Why |
|---|---|
| Members, points, taking bookings, forms, chat, social networks | The other side is people |
| Behind the scenes of games (players, saved games, matching people) | The other side is people. The people in front of a device are not managed |
| Payment, billing, checking who somebody is, contracts | Money and identity. The responsibility cannot be carried |
| A general database for apps, a store of files, analysing visits | Not a mechanism for connecting devices. There are good ones already |
| The only means of alarm, emergency stop, medical care or watching over people in care | Dangerous when it stops |
| Controlling machines (talking faster than once a second), raw waveforms of vibration and sound | Done on the side of the device. Only the result is sent |
| Video, sound | Heavy. Another mechanism suits them |
| Thousands of devices, running across organisations | The size of an enterprise |

## 4. Forms that are settled

### 4.1 Whom values belong to (settled: B)

| Form | Good | Trouble |
|---|---|---|
| A. To the device | Easy to understand. Enough with one device | When the device is replaced, the record breaks off. Values of many devices cannot be brought into one |
| **B. To where they are stored (the form of Sandbox)** | Even when the device is replaced, "the temperature of greenhouse 3" goes on. Many devices can send into one. How long to keep, and whom to show, can be decided for each | One more thing to decide |

Of the five typical cases, the farm, the shops and the factory ask for B. The effort at home does not grow if one place to store is made by itself when a device is added. It is called a dataset ([Terms](guide/words.md)). "Channel" is not used (chapter 7 of [What it should be](vision.md)).

### 4.2 Who uses HubShip (settled 2026-12-31)

The owner of the Cloudflare account, and the people who use the console. They may be the same person or different people.

There is one console URL. While there is no authentication, everyone who was given the URL can do everything. When authentication is turned on, everyone authenticates and each person has a role. Only an admin can add a person. Which roles there are is not decided yet. Who moved something stays on record. If something does not fit or it has to be widened, it will be looked at again.

The people on the far side of a device (customers of a shop, people looking at a screen, people playing) are not among them. "Managing people" of the concept is not provided.
