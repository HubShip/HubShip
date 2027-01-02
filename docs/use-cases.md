# Use cases and range

The document right below the [concept](concept.md). It chooses the uses and separates what can be done from what is not covered. **Only what is settled is written here.** Ideas and material are in the documents below (chapter 1).

| What is settled | Where |
|---|---|
| There are five typical ways to use it. None of them is required | Chapter 2 (as in the concept) |
| One device, a tag and all of them can be pointed at in the same form | Chapter 2, "How many devices is a matter of the target" |
| The screen for looking at collected values comes from the Worker of HubShip. It is the first page of the Console. Opening it costs almost nothing | Chapter 2, "The screen for looking at values" |
| Sending to the outside at set times (regular reports) is not "collect". It is a way to use what was collected | Chapter 2, "Using what was collected outside" |
| First see how far the standard (only the Worker of HubShip placed) goes; extensions come after that. Cost is looked at in five kinds | Chapter 2, "The standard, and extensions" |
| HubShip is installed and updated by deploying from the repository | Chapter 2, "The standard, and extensions" |
| Which uses are taken and which are not | Chapter 3 |
| Values are stored in channels, one for each kind. Devices narrow down inside them | 4.1 |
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

The five "typical ways to use it" of the [concept](concept.md), in more detail so that they can be brought down to the specification. **None of them is required.** Collecting alone works, and so does a combination.

| Way to use it | What is in it | What corresponds to it in Sandbox |
|---|---|---|
| **Collect** | Stores values, states and events. The time is when they arrived. What happened out of reach comes later, together, with the time it was measured | Channels, events |
| **Use** | In a browser, you choose a place and a day and look at what is stored in a graph, and compare (see "The screen for looking at values" below). Sums it up. Takes it out as a file. Programs and devices read the results | Summaries, shared variables |
| **Automate** | Started by a value, an Event, a summed-up result, the time, or a call from an outside service, notifies people and moves devices and outside services. Also notices that a device is silent. Also waits, and takes back | Rules, schedules, notices of a break, messages |
| **Operate** | Moves devices from a screen in a browser or from your own program. One device, or many together | States, commands |
| **Manage** | What is where, and does it run? Add, replace and remove devices. Send out settings, programs and files together | Automatic registration, profiles, tags, OTA, diagnosis, configuration, files |

### The screen for looking at values (settled 2026-12-25)

You choose a place and look at the collected values: "How was it yesterday?" This belongs to "Use".

- **It comes from the Worker of HubShip.** It is not left to an outside tool. The screen for deciding what to show comes from the same Worker, too.
- **It is the first page of the Console (the Dashboard).** Settled on 2027-01-02. The earlier form, separate from the screen for managing, was given up.
- **Opening it costs almost nothing.** "Almost" does not mean 0 but a cost close to the smallest possible with the standard. With only the Worker of HubShip placed, opening the screen, looking at the same thing again and narrowing it down do not count; each day or time span looked at for the first time uses the entrance once ([check 25](research/check-25-standard.ja.md), Japanese). That is within "almost nothing".
- When values are renewed (arriving while it is open, fetched when you press, once an hour or once a day) is not settled. All of them are possible.
- A page shown to many people without a key, which does not count when opened, is an extension ("The standard, and extensions" below).

### Using what was collected outside (settled 2026-12-25)

It is a combination of "Use" and "Automate" (started by the time, a summed-up result is sent outside).

- **Sending to the outside at set times (regular reports).** It wakes at a time and sends a summary to a store or a service outside. It will probably be an extension. Where to and in what form is not considered yet.
- A person taking things out from the screen (CSV and so on) is something else. It belongs to "takes it out as a file" of "Use" and to "It is yours: they can take them out at any time" of the concept, and works with the standard.

### The standard, and extensions (settled 2026-12-25)

- **The standard:** what can be used with only the Worker of HubShip placed in a free account at Cloudflare. No additional API key, no additional step, no outside service and no registered way to pay is needed.
- **Extensions:** what the standard cannot do. The people who use it add it, at a cost.
- First see how far the standard goes. Extensions come after that. All five ways take shape with the standard alone ([research note](research/standard-and-beyond.ja.md), Japanese).

Cost is not only money. Registering, and the effort of making something additional, count as cost, too. There are five kinds. They are not in order of weight.

| Kind | What the people who use it need | For example |
|---|---|---|
| 0. Standard | A free account at Cloudflare, and placing the Worker of HubShip once | Collecting values, looking at them on a screen, notices in the browser, moving equipment |
| 1. Added inside Cloudflare | Neither money nor a new registration. Effort once | A place for Git inside Cloudflare, one more Worker |
| 2. At Cloudflare, with registration or money | Registering a way to pay, or money | A domain of your own, the paid plan, a store for large files (R2) |
| 3. Outside services | Registering with that service. If it is free, only registering | Slack, LINE, Google Drive, GitHub |
| Equipment at hand | Doing something to one's own equipment | Putting a tool or an app on a computer, an automation on a phone |

**How it is installed and updated** (settled on December 31, 2026). It is deployed straight from the repository. Updating is the same operation. For that, one of two things is needed: a GitHub account (to fork it), or tools on your own computer (to clone it and deploy from the command line).

### How many devices is a matter of the target

**In every way of using it, one device, a tag and all of them can be pointed at in the same form** (settled). There are no separate functions for one device and for many at once.

## 3. Which use cases are taken

Home, mountain, farm, factory and shop were the scenes thought of from the beginning. The scenes in 3.2 to 3.4 are lines drawn from the concept, not something heard from people who use it. If something does not fit, they will be looked at again.

### 3.1 Typical ones (these decide the specification)

All five ask for something different. If it can be used without strain in these five, the ones under "included" can be expected to work, too. "Move" means both "Automate" and "Operate". "Tell" is the notifying of people within "Automate".

| Typical case | Mainly | What this one alone asks for strongly |
|---|---|---|
| **Home** | Move, tell | No effort. It works even if it collects no values and only operates a remote control at set times |
| **Farm (greenhouses, fields)** | Collect, tell, move | Scattered devices on batteries. Comparing across seasons. When a device breaks and is replaced, the record of that spot goes on |
| **Mountain, observing nature** | Collect | Long times out of reach. Sending together. Relays. The time of measuring is right |
| **Shops (several)** | Tell, use, collect | Keeping shops apart, and comparing them side by side. Handing out to all screens at once. People change |
| **Factory, workshop** | Collect, use, automate | The number of devices. Running and counts in one spot. Showing them at once on the displays at work |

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
| Controlling machines (talking faster than once a second) | Done on the side of the device. Only the result is sent |
| Raw waveforms of vibration and sound that go on without an end | The device sends only what matters about them. One measurement with a beginning and an end can be kept as a log |
| Video, sound | Heavy. Another mechanism suits them |
| Thousands of devices, running across organisations | The size of an enterprise |

## 4. Forms that are settled

### 4.1 How values are stored (settled 2027-01-01)

Values are stored in **channels** (one for each kind: temperature, presence, logs). One sending is a **record**, and the items in it are **fields** ([Terms](guide/words.md)).

- To look at them, you choose a channel first, then narrow down by device, tag, value and period. The same kind of thing from many devices can be looked at together. Unrelated kinds of things from one device do not mix.
- A channel is made by itself when something arrives. There is nothing to decide before sending.
- A place is shown by a tag on the device. With the tag "greenhouse 3", the record of that place can be followed even when the device is replaced. Tags may be left out.
- Changing a tag also changes how the past is seen. If that is a problem, reset the ID of the device, and it goes on as a new device.

Of the five typical cases, the farm, the shops and the factory ask for looking at many devices together and for separating by place. At home, sending is all there is to do.

### 4.2 Who uses HubShip (settled 2026-12-31)

The owner of the Cloudflare account, and the people who use the console. They may be the same person or different people.

There is one console URL. While there is no authentication, everyone who was given the URL can do everything. When authentication is turned on, everyone authenticates and each person has a role. Only an admin can add a person. Which roles there are is not decided yet. Who moved something stays on record. If something does not fit or it has to be widened, it will be looked at again.

The people on the far side of a device (customers of a shop, people looking at a screen, people playing) are not among them. "Managing people" of the concept is not provided.
