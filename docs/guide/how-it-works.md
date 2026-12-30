# How it works behind the scenes

This page explains how something like HubShip, installed in your own Cloudflare account and connected with devices, works behind the scenes. **It explains how it runs, not how to build it.** It is written for people who have never used Cloudflare, and begins with what Cloudflare is.

- If you only want the steps for using it, see [From beginning to end](tour.md). If you want to build something like it, see [Building a service like this](build-your-own.md).
- **It is written from Cloudflare's rules, and from how it ought to be built on them.** How far the present provisional build gets is in [Does the present form reach what the building guide says?](../research/guide-fit-build.ja.md) (Japanese).
- The numbers were checked in the official documents on December 25, 2026. The links lead to them.

## 1. What kind of service is Cloudflare?

Cloudflare is a company with computers of its own in hundreds of cities around the world.

- **Its original job is to stand in front of websites.** The computer in the city nearest to a visitor answers in place of the site. Pages come faster, and attacks stop there.
- **Today, you can run your own programs on the computers in those cities.** That is the part this page is about.

The idea differs from renting a server.

| | Renting a server | Installing at Cloudflare |
|---|---|---|
| What you rent | A computer, by the month | Nothing. You only hand over a program |
| When it runs | Always | **Only when there is something to do.** Otherwise it is stopped |
| Money | It costs even when unused | **Counted by how often it runs, and how much.** Free if that is little |
| Looking after it | You repair and update it | Cloudflare looks after the layers below |
| Where | The one place you rented | The city near whoever comes |

**"It runs only when there is something to do" is where everything begins.** A device sends its temperature once a minute. The program runs for that instant and is stopped the rest of the time. That is why a small system for one person fits in the free allowance.

![A rented server runs all the time even with nothing to do. A program at Cloudflare runs only when there is something to do](img/fig-on-demand.svg)

## 2. From making an account until it runs

1. **Make an account.** Enter [an e-mail address and a password](https://developers.cloudflare.com/fundamentals/account/create-account/). You get an e-mail to confirm it.
2. **Turn on two-factor authentication.** Whoever gets into this account can change everything you installed. It is your most important key.
3. **When you install a program for the first time, you choose one name for the account:** the `○○` in `○○.workers.dev`. It is in the address of every program you install. People may see it later, so do not use your own name or that of your company.
4. **Install the program.** Cloudflare calls an installed program a **Worker.** It gets an address like `name.○○.workers.dev`.
5. **Browsers and devices connect to that address.** The computer in a nearby city runs your program and answers.

- Nothing so far asked you to pay. You can stay on the free plan. (The official pages do not say whether you are asked for a way to pay when you make the account. This project has not checked it either.)
- You need not buy a domain (a name of your own like `example.com`). The `workers.dev` address comes free.

## 3. The parts

Cloudflare has many parts (services). Their names do not tell you much. Here is each one with a comparison.

### Parts that run

| Part | Like | What it does |
|---|---|---|
| **[Workers](https://developers.cloudflare.com/workers/)** | A reception desk | A program that runs briefly for each request. **It remembers nothing.** When it is done, it has forgotten |
| **[Static assets](https://developers.cloudflare.com/workers/static-assets/)** | Papers on a shelf | Files that do not change, installed with the program (the HTML and pictures of the screen). They are only handed out, so **they do not count, however often** |
| **[Durable Objects](https://developers.cloudflare.com/durable-objects/)** | A small room with a name | A small program that runs only once in the world for each name. It has **a notebook of its own** (a database), **an alarm clock** and **phone lines that stay open** (WebSocket). With nothing to do, it **sleeps** |
| **[Workflows](https://developers.cloudflare.com/workflows/)** | Instructions you can take up again where they stopped | Goes through long procedures step by step. It can wait for days |
| **[Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)** | A time signal | Wakes the reception desk at set times |
| **[Queues](https://developers.cloudflare.com/queues/)** | A box of things waiting their turn | You put in what to do later and take it out in order |

### Parts that remember

| Part | Like | Suits | Does not suit |
|---|---|---|---|
| **SQLite inside a Durable Object** | A notebook in each room | Writing down what concerns that room, in order. Whoever wrote it can read it at once | Searching across rooms |
| **[D1](https://developers.cloudflare.com/d1/)** | A ledger everybody looks at | Reading data in tables from anywhere | What you want to keep apart, one by one |
| **[KV](https://developers.cloudflare.com/kv/)** | Copies handed out everywhere | Reading fast, all over the world, what hardly ever changes (settings and so on) | What is rewritten often (free: up to 1,000 writes a day) |
| **[R2](https://developers.cloudflare.com/r2/)** | A big warehouse | Large files (photos, long records) | Writing small numbers again and again |
| **[Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/)** | A record book for numbers only | Collecting many numbers cheaply | Keeping them for long (they are gone after 3 months) |

### Parts that protect, parts at the entrance

| Part | What it does | What to mind |
|---|---|---|
| **The workers.dev address** | An address that comes free. Encryption (HTTPS) is included | [The official pages say it is meant for personal and hobby use](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) |
| **A domain of your own** | An address with your own name | You buy it (every year). The name appears in public records |
| **[WAF, rate limiting rules](https://developers.cloudflare.com/waf/rate-limiting-rules/)** | Stops odd requests before the entrance | Only for a domain of your own |
| **[Access](https://developers.cloudflare.com/cloudflare-one/)** | Puts a doorkeeper with a sign-in at the entrance | You must register a way to pay before using it |
| **Secret** | A value given to the program and shown to nobody | Once put in, it cannot be read out |

### Tools for installing

| Tool | What it does |
|---|---|
| **The dashboard** | Cloudflare's own pages, opened in a browser. You also see there how much was used |
| **wrangler** | A command that installs programs from your computer |
| **[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)** | Builds and installs a program at Cloudflare |

There is more: receiving and sending e-mail (Email), running AI (Workers AI), running a browser (Browser Run) and so on. The core of a system for devices does not use them.

## 4. Which part to use depends on "what is remembered where"

The reception desk (Worker) remembers nothing. So **which part remembers** is the most important choice.

| Question | If so | Choose |
|---|---|---|
| Does what is read and written together form one group (one home, one shop)? | Yes | **A Durable Object.** One room for each group |
| Should things stay connected and arrive at once? | Yes | **A Durable Object.** It is the only one that can hold phone lines |
| Should it act at a set time, or "after 10 minutes"? | Yes | **The alarm clock of a Durable Object** |
| Do you only hand out files that do not change? | Yes | **Static assets** |
| Do you keep many large files? | Yes | **R2** (you must register a way to pay) |
| Do you want to search across many groups? | Yes | **D1,** or one more room that holds only the list |

For a system that connects devices, the first three are all "yes". **So the core needs only one reception desk (Worker) and rooms (Durable Objects).** Add other parts when you want them. Some bring more registering and more effort with them (chapter 7).

## 5. The parts of a system that connects devices

![Devices, browsers and outside services come to the reception desk. It looks at the key and lets them through to the room of their place. The files of the screen are handed out from the shelf](img/fig-parts.svg)

| Part | Its job here |
|---|---|
| Reception desk (Worker) | Looks at what comes to the address and lets **only those with the right key** through to the room. With a wrong key, it refuses without waking the room |
| A room for each place | Holds all devices, values, rules and Events of that place. The lines to the devices end here, too. It has one alarm clock |
| The room for everything | Who may come in, the list of places, stored secrets |
| Files on the shelf | The screen itself |

**One room for one place.** The thermometer, the fan and the rules keep talking with each other. In the same room, that is just a calculation inside it. In different rooms, each word counts as one request.

## 6. Following what happens

### A temperature arrives

![The thermometer sends a value every minute. The room wakes for an instant each time and sleeps again. It writes into the notebook once an hour](img/fig-hourly.svg)

1. The thermometer connects once, at the reception desk. The key is in the address.
2. The reception desk checks the mark of the key and joins the line to the room of that place. From here on, nothing passes the reception desk.
3. The thermometer sends a value over the line every minute. Each time, the room wakes for an instant, takes it and sleeps again.
4. The room does not write the value into its notebook at once. It keeps the values in a note attached to the line and **writes them together, once an hour,** because writing into the notebook is what runs out first in the free allowance.
5. The thermometer does not throw away a value until the answer says "written into the notebook". Even if the room is started anew in between, no value is lost.

### Looking at a graph

1. You open the address in a browser. The files of the screen are handed out from the shelf.
2. You sign in with a passkey (fingerprint or face). The reception desk and the room for everything check it.
3. The page opens one line to the room of the place. It asks for yesterday's values over this line.
4. Leave it open, and new values come over the line and are added on the spot. **It does not keep fetching, so the allowance hardly goes down.**

### Run the fan when it is hot

![When it goes above 32 degrees, the room sets its alarm clock 15 minutes ahead and sleeps. If it is still above after 15 minutes, it runs the fan and tells you](img/fig-alarm.svg)

1. When a temperature arrives, the room compares it with the rules ("above 32°C for 15 minutes").
2. If it is above, the room sets its alarm clock 15 minutes ahead and sleeps.
3. After 15 minutes the alarm wakes it. If it is still above, it sends "run" to the fan, which is connected to the same room.
4. It sends a notice to the owner's browser.

**While waiting, the room does not run.** It has set its alarm clock and sleeps. However many hours it waits, it costs nothing.

### Switching on the light with a button on the screen

1. The browser sends "switch it on" to the reception desk.
2. The reception desk and the room for everything check that this person may move things, and pass it to the room of the place.
3. The room writes into its notebook "the light should be on" and sends it to the light over the line.
4. If the light is not connected right now, it gets the same when it next connects.

### A night when nothing happens

- The lines of the devices stay connected. The room sleeps.
- **While it sleeps, no time is charged.** That it can sleep with the lines still connected is the greatest strength of a Durable Object.
- When it sleeps, what the room had in its head is gone. What must not be lost is in the notebook, or in the notes attached to the lines.

### Changing to a new version

- When you install a new program, a sleeping room becomes the new version the next time it wakes.
- The open lines are not cut. The devices do not notice.
- If it does not work, you can go back to the version before.

## 7. Money

### The free allowance

The daily allowance comes back at **00:00 UTC.**

| What is counted | Free allowance | In a system for devices |
|---|---|---|
| [Requests to the reception desk](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 a day | Work on the screen, opening a line, messages from devices without a line |
| One calculation at the reception desk | Up to 10 milliseconds | Checking a key fits into this |
| Handing out files from the shelf | **Not counted** | However often you open the screen, nothing goes down |
| [Requests to rooms](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 100,000 a day | Messages over a line: **1 for 20 messages.** An alarm: 1 |
| Time a room was awake | 13,000 GB-seconds a day | About enough for one room to be awake all day. Sleep does not count |
| Rows written into the notebook | 100,000 a day | **This runs out first.** That is why values are written together |
| Rows read from the notebook | 5 million a day | Read each time you open a graph |
| Size of the notebooks | 5 GB in total | One value a minute from 30 devices is about 95 MB a year (an estimate) |

### How much it uses (an estimate)

Thermometers that send two values over a line once a minute:

| Devices | Messages over lines (a day) | As requests to rooms | Rows written |
|---|---|---|---|
| 1 | 1,440 | 72 | About 140 |
| 20 | 28,800 | 1,440 | About 2,900 |
| 100 | 144,000 | 7,200 | About 14,000 |

- Comparing with rules, alarms, recording Events and work on the screen come on top. Still, several hundred devices fit in the free allowance.
- **A device that sends each message without a line costs far more:** for each message, 1 at the reception desk, 1 at the room, and a few rows in the notebook. Devices that sleep on a battery are like this. If they send less often (every 10 minutes, together), they fit.

### When it is used up

- **It stops** until the allowance comes back. If it is the allowance of the reception desk, Cloudflare refuses without running the program. If it is that of the notebook, the room can no longer wake.
- You are not charged. On the free plan there is nothing to pay.
- When refused, a device waits and tries again. It holds on to its values.

### What changes if you pay

| What you pay for | How much | What changes |
|---|---|---|
| [The paid plan](https://developers.cloudflare.com/workers/platform/pricing/) | From 5 dollars a month | The daily allowance becomes a monthly one, and larger (10 million requests to the reception desk and 50 million rows written a month). Beyond that you pay for what you use. You can have more devices with the same program |
| A domain of your own | A yearly price (it depends on the name) | An address with your own name. Notices by e-mail. Rules that stop requests before the entrance |
| R2 | Free up to 10 GB. You must register a way to pay | You can keep many large files |

**Registering and effort are costs, too.** Even with a free service, one more registration is more work for the user. So the core should run with "make an account and install it", and whoever wants more adds it.

## 8. Safety

| What to protect | How |
|---|---|
| The address | It has a long random name. Strangers cannot find it. There are no fixed paths (such as `/login`) |
| People signing in | Passkeys (fingerprint, face, a security key). There are no passwords, so there is nothing to steal |
| Devices | One key for each. With a wrong key, it is refused without waking the room. If one key is stolen, the other devices are out of reach |
| Stored secrets | Encrypted in the notebook. The key to decrypt them is kept elsewhere |
| Data | All of it is in your own account. Nothing goes to a server of the makers |

**Some things it cannot protect against.**

- Someone knowing the address and flooding it. The free allowance is used up. Rules that stop requests earlier need a domain of your own.
- Someone getting into the Cloudflare account itself. That is why you turn on two-factor authentication.

## 9. What it cannot do

- **Work while the internet is down.** That has to happen in the device.
- **Protect what is dangerous when it stops.** If Cloudflare stops, it stops.
- **Talk anything but HTTP and WebSocket.** Equipment with only MQTT needs something in between.
- **Heavy calculations,** such as working on videos and pictures.
- **Keep a connection open towards the outside.** The room could no longer sleep.

## 10. Words

| Word | Meaning |
|---|---|
| Worker | A program installed at Cloudflare. The "reception desk" on this page |
| Durable Object | A small program that runs only once for each name. The "room" on this page |
| SQLite | A small database. The "notebook" on this page |
| Alarm | The alarm clock of a Durable Object. One for each room |
| WebSocket | A line that stays connected, over which both sides can send |
| Sleep (hibernation) | A Durable Object with nothing to do stops, with its lines still connected |
| Static assets | Files that do not change, installed with the program |
| Deploy | Install a program at Cloudflare |
| Passkey | Signing in with a key inside your device instead of a password |
| Free allowance | How much you can use without paying. It comes back every day |

## What to read next

- Try it: [From beginning to end](tour.md)
- Build it yourself: [Building a service like this](build-your-own.md)
- The research behind it (Japanese): [What suits Cloudflare and what does not](../research/cloudflare.ja.md), [What the standard can do, and what more takes](../research/standard-and-beyond.ja.md)
