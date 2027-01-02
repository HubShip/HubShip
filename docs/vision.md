# What it should be

The document that brings the [concept](concept.md) down to how it is made. **Only what is settled about how it is made is written here.** What is not written here is not settled.

- Above it are the [concept](concept.md) and [Use cases and range](use-cases.md). If they disagree, fit this one to them. If the ones above seem wrong, begin the correction there.
- Below it are [Ideas for how to make it](vision-options.ja.md) (Japanese), [Material for the design](design-options.ja.md) (Japanese) and the [draft of the specification](spec.md). Ideas and records of trying things are there.
- On December 25, 2026, what was not settled was moved from the earlier version to "Ideas for how to make it".

## 1. What it is for

1. **Something that can be used.** A hub that connects things to things, handed out as a finished product that works at a practical level.
2. **Learning material.** For people who build something like it themselves, it says why it came to have this form, down to what is behind it.

The concept that meets the eye is kept small. On top of it there is learning material at a practical level.

## 2. The form

- **A finished product, used without changing the source.** What is changed is the connections and the settings (as in the concept). It is not made a base to modify and use. For people who want something different, there is the learning material.
- **It runs only inside the Cloudflare account of whoever uses it.** What is placed is the Worker of HubShip. What can be used with only that placed in a free account is called "the standard" (chapter 2 of [Use cases and range](use-cases.md)).
- **One HubShip has one store.** One Durable Object holds all the devices, values, files, automations and records. Differences of place or role are told apart with tags. For a wholly separate environment, put one more HubShip in place. The numbers that were compared are in the [Material for the design](design-options.ja.md) (Japanese).
- **HubShip sets no limits of its own.** The only limits are those of Cloudflare. Whoever wants to cap a count or a rate sets a limit of their own.
- **Values are stored in channels, one for each kind.** Devices are used to narrow down inside a channel. One device can send to several channels, and many devices can send to one. When a device is replaced, its past and new records can be looked at together by rewriting its identifier, or by giving both the same tag (4.1 of [Use cases and range](use-cases.md)).
- **There are two ways to connect.** To only send, one HTTP request to the shared URL is enough. To tell devices apart, or to receive operations, a device first calls "connect" and is given a URL of its own. The same identifier is always treated as the same device.
- **There are two kinds of operation.** An instruction for one time (a command), and the state something should be in (sync). Sync keeps only the last state, and always sends the whole of it.
- **Everything that runs by itself has one form.** A trigger, a check (may be left out), then actions. Summaries at a set time and removing old records have this form too.
- **What is moved is not limited to one device.** One device, a tag and all of them are pointed at in the same form.
- **There are two screens:** the screen for managing (devices, settings, moving things) and the screen for looking at values (graphs). Both come from the Worker of HubShip.
- **What is dangerous when it stops is protected on the side of the device** ("What it does not provide" of the concept).
- **How it is installed and updated** (settled on December 31, 2026). It is deployed straight from the repository: fork it and connect it to Cloudflare, or clone it and deploy from the command line. Updating is the same operation as deploying. The main branch of the repository is always the stable version. HubShip does not rewrite itself. It only says that a newer version exists.

## 3. Who uses it

| Who | What they are |
|---|---|
| Owner of the Cloudflare account | The person who installs and updates HubShip. Does only the work at Cloudflare. Can return it to the first state when nobody can get into the console any more |
| People who use the console | People who were given the console URL. While there is no authentication, all of them can do everything. Once authentication is on, each of them has a role (admin, viewer and so on; which roles there are is not decided yet) |
| Devices | What the people who use it provide. Any kind |

The owner of the Cloudflare account and the people who use the console may be the same person or different people.

The people on the far side of a device (customers of a shop, people looking at a screen, people playing) are not in this table. HubShip neither tells them apart nor manages them ("Managing people" of the concept).

## 4. Cost

- That free is enough as long as it is used in a small way is **an aim.** It is not something that is protected.
- How it is made is not complicated in order to fit into the free allowance.
- When the allowance is used up, it cannot be used. That is all that is written. How it behaves then is not promised.
- To use it beyond the allowance, the paid plan of Cloudflare widens the same thing as it is.
- What costs something is chosen by the people who use it.
- Cost includes, besides money, registering and the effort of making something additional (chapter 2 of [Use cases and range](use-cases.md), "The standard, and extensions").
- Paid options are not considered for now.

## 5. Safety

- Because the source is public, the URL in real use is one that cannot be guessed.

Ideas for how to protect it are in chapter 8 of [Ideas for how to make it](vision-options.ja.md) (Japanese).

## 6. What is kept

**What is promised goes as far as "What it protects" in the [concept](concept.md).** Nothing more detailed is added as a promise. Adding it would make the concept narrower.

### Conditions for checking what it protects

Only the words of the concept, said in a form that can be checked.

| What it protects | The condition to check |
|---|---|
| Before everything: it is safe | Whoever does not have a right URL gets no answer but "not there", and their requests cost nothing. Opening the address alone shows a page that says where to go, the same for every HubShip. How far one leaked URL reaches is set by the kind of URL, and it goes no further (the shared sending URL: sending values. The own URL of a device: that one device. A connection URL: adding devices, and posing as a device whose identifier is also known. The console URL: everything, while there is no authentication). A leaked URL can be made anew, which stops it |
| 1. It is yours | It runs only inside the account of whoever uses it. Neither values nor operations pass through a server of the people who hand it out. Everything can be written out, and removed without leaving anything |
| 2. You can go on using it | Connected devices are not cut off by an update. Nothing breaks when a device is not connected, and it can go on when it next comes |
| 3. You can see inside | What moved stays on record, and so does why something did not |

### What the people who use it decide

How to run it is theirs. HubShip does not decide it.

- **How long records are kept.** Nothing is removed unless they set it to be. What goes beyond the free allowance can go on being stored if they pay.
- **Whether to stay within the free allowance or to pay and widen it.**
- **Whether to use things that cost something.**

## 7. Words

- Terms follow the English wording that is widely used in IoT and cloud services. Japanese is its translation, or katakana. For things that belong to Cloudflare, the wording of Cloudflare is used (Worker, Durable Object, Secret, deploy).
- The table of terms is [Terms](guide/words.md).
- What is connected is called a **device.** The word "equipment" is used only for what a device moves (lights, valves, home appliances and so on).
- One deployed instance is called **a HubShip.** "Worker" is used only inside the steps that operate the Cloudflare dashboard. "App" is used only for your own program that connects to HubShip.
- People are the **owner of the Cloudflare account** and the **people who use the console.** The roles given when authentication is on are **admin,** **viewer** and so on.
- A kind of data that is collected is called a **channel**. One send is a **record**, and each item in it is a **field**. Places that notifications go to, such as Slack, are called "notification destinations", not channels.
- "Hub" is a word of the concept, and so is 「端末」 in the Japanese concept (a wider word than "device" in the other documents). Other documents say concretely what they point at (HubShip, the Worker of HubShip, a device).

## 8. The learning material

- Its readers are people who want to build something like it themselves.
- It is written at a practical level.
- For each function of Cloudflare it says what can be done with it, how it differs from similar ones, and why it was chosen.
- The source is public, too (MIT).

## 9. How the work goes on

- The finished form is settled first, and it is approached in stages. The way of releasing something small and adding to it is not taken. There is no "next version".
- It may overlap with other products, as long as it is better.
- It is not compatible with Sandbox Kit. Ideas that fit are carried over.
- No guarantee of running is written. No other cloud is singled out by name.
- **What it must be able to do (the requirements) is being decided now** (2026-12-25). The body that exists is a provisional one for checking whether this can be built; it is not even a prototype. That something runs is not made a reason to include it.

## 10. What is not settled

- **Everything about how to make it.** What is in [Ideas for how to make it](vision-options.ja.md) (Japanese) is all ideas. It will be settled along the concept when it is built.
- **Which roles there are, and what a viewer is shown.** This is about when authentication is on (chapter 3).
