# How it works behind the scenes

This page explains how something like HubShip, deployed to your own Cloudflare account and connected with devices, works behind the scenes. **It explains how it runs, not how to build it.** It is written for people who have never used Cloudflare, and begins with what Cloudflare is.

- If you only want the steps for using it, see [From beginning to end](tour.md). If you want to build something like it, see [Building a service like this](build-your-own.md).
- Technical words are replaced by comparisons. The real names are in the table in chapter 10.
- The numbers were checked in the official documents on December 25, 2026. The links lead to them.

## 1. What kind of service is Cloudflare?

Cloudflare is a company with computers of its own in hundreds of cities around the world.

- **Its original job is to stand in front of websites.** The computer in the city nearest to a visitor answers in place of the site. Pages come faster, and attacks stop there.
- **Today, you can run your own programs on the computers in those cities.** That is the part this page is about.

The idea differs from the usual way, renting a server. A rented computer runs all the time, even with nothing to do. A program handed to Cloudflare runs **only when there is something to do.**

![A rented server runs all the time even with nothing to do. A program at Cloudflare runs only when there is something to do](img/fig-on-demand.svg)

You pay by how often it runs, and how much. If that is little, it is free. Cloudflare looks after the computers.

**"It runs only when there is something to do" is where everything begins.** A device sends its temperature once a minute. The program runs for that instant and is stopped the rest of the time. That is why a small system for one person fits in the free allowance.

## 2. From making an account until it runs

1. **Make an account.** Enter [an e-mail address and a password](https://developers.cloudflare.com/fundamentals/account/create-account/). You get an e-mail to confirm it.
2. **Turn on two-factor authentication.** Whoever gets into this account can change everything you deployed. Protect the sign-in of this account most of all.
3. **When you deploy a program for the first time, you choose one name for the account:** the `○○` in `○○.workers.dev`. It is in the URL of every program you deploy. People may see it later, so do not use your own name or that of your company.
4. **Deploy the program** (put it at Cloudflare and set it running). Cloudflare calls a deployed program a **Worker.** It gets a URL like `name.○○.workers.dev`.
5. **Browsers and devices connect to that URL.** The computer in a nearby city runs your program and answers.

- Nothing so far asked you to pay. You can stay on the free plan. (The sign-up steps in [Cloudflare's documentation](https://developers.cloudflare.com/fundamentals/account/create-account/) are an e-mail address and a password; a way to pay does not appear. This was not checked by making a new account.)
- You need not buy a domain (a name of your own like `example.com`). The `workers.dev` URL comes free.

## 3. Only two tools are needed

Cloudflare has many tools (services). The core of a system that connects devices needs these two.

**The first is a reception desk** ([Workers](https://developers.cloudflare.com/workers/)). It looks at whoever comes and lets those with the right URL through to a room. **It remembers nothing.** When it is done, it has forgotten. What never changes (the pictures and words of the screen) is handed out from [a shelf](https://developers.cloudflare.com/workers/static-assets/) beside it. Handing things out from the shelf does not count, however often.

**The second is a room** ([Durable Objects](https://developers.cloudflare.com/durable-objects/)). There is only one in the world for each name. Everything that has to be remembered is kept here.

![A room has a notebook of its own, an alarm clock, and lines that stay open. With nothing to do it sleeps, with the lines still open](img/fig-room-inside.svg)

## 4. Why two are enough

A system that connects devices needs these three things, and one room has all of them.

| What is needed | What in the room does it |
|---|---|
| Remember the thermometer, the fan and the Automations together | The notebook |
| Stay connected and deliver at once | The lines |
| Act at a set time, or "after 10 minutes" | The alarm clock |

Add other tools when you want them. Some bring more registering and more effort with them (chapter 7). Which there are, and what they make possible, is in a page for builders: [Adding parts of Cloudflare](cloudflare-parts.md).

## 5. The parts of a system that connects devices

![Devices, browsers and outside services come to the reception desk. It looks at the URL and lets them through to the room of their Workspace. The files of the screen are handed out from the shelf](img/fig-parts.svg)

| What | Its job here |
|---|---|
| Reception desk | Looks at the URL of what comes and lets **only those with the right URL** through to the room. With a wrong URL, it refuses without waking the room |
| A room for each Workspace | Holds all devices, values, Automations and Events of that Workspace. The lines to the devices end here, too. It has one alarm clock |
| The room for everything | Who may come in, the list of Workspaces, stored Secrets |
| Files on the shelf | The Console itself |

**One room for one Workspace.** The thermometer, the fan and the Automations keep working with each other. In the same room, that is just a calculation inside it. In different rooms, each exchange counts as one request.

## 6. Following what happens

### A temperature arrives

![The thermometer sends a value every minute. The room wakes for an instant each time and sleeps again. It writes into the notebook once an hour](img/fig-hourly.svg)

1. The thermometer connects once, at the reception desk. It connects to its own Device URL.
2. The reception desk checks the mark of the URL and joins the line to the room of that Workspace. From here on, nothing passes the reception desk.
3. The thermometer sends a value over the line every minute. Each time, the room wakes for an instant, takes it and sleeps again.
4. The room does not write the value into its notebook at once. It keeps the values in a note attached to the line and **writes them together, once an hour,** because writing into the notebook is what runs out first in the free allowance.
5. The thermometer does not throw away a value until the answer says "persisted" (written into the notebook). Even if the room is started anew in between, no value is lost.

### Looking at a graph

1. You open the Console URL in a browser. The files of the screen are handed out from the shelf.
2. If authentication is on, you sign in with a passkey (fingerprint or face). The reception desk and the room for everything check it. While it is off, the URL alone lets you in.
3. The page opens one line to the room of the Workspace. It asks for yesterday's values over this line.
4. Leave it open, and new values come over the line and are added on the spot. **It does not keep fetching, so the allowance hardly goes down.**

### Run the fan when it is hot

![When it goes above 32 degrees, the room sets its alarm clock 15 minutes ahead and sleeps. If it is still above after 15 minutes, it runs the fan and notifies you](img/fig-alarm.svg)

1. When a temperature arrives, the room compares it with the Automations ("above 32°C for 15 minutes").
2. If it is above, the room sets its alarm clock 15 minutes ahead and sleeps.
3. After 15 minutes the alarm wakes it. If it is still above, it sends "run" to the fan, which is connected to the same room.
4. It sends a notification to the browsers of the people who use the Console.

**While waiting, the room does not run.** It has set its alarm clock and sleeps. However many hours it waits, it costs nothing.

### Switching on the light with a button in the Console

1. The browser sends "switch it on" to the reception desk.
2. The reception desk and the room for everything check that this person may move things, and pass it to the room of the Workspace.
3. The room writes into its notebook "the light should be on" (the desired state) and sends it to the light over the line.
4. If the light is not connected right now, it gets the same when it next connects.

### A night when nothing happens

- The lines of the devices stay connected. The room sleeps.
- **While it sleeps, no time is charged.** That it can sleep with the lines still connected is the greatest strength of a Durable Object.
- When it sleeps, what the room had in its head is gone. What must not be lost is in the notebook, or in the notes attached to the lines.

### Changing to a new version

- When you deploy a new program, a sleeping room becomes the new version the next time it wakes.
- The open lines are not cut. The devices do not notice.
- If it does not work, you can roll back to the version before.

## 7. Money

### The free allowance

The daily allowance comes back at **00:00 UTC.**

| What is counted | Free allowance | In a system for devices |
|---|---|---|
| [Requests to the reception desk](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 a day | Work in the Console, opening a line, messages from devices without a line (periodic reporting) |
| Handing out files from the shelf | **Not counted** | However often you open the Console, nothing goes down |
| [Requests to rooms](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 100,000 a day | Messages over a line: **1 for 20 messages.** An alarm: 1 |
| Time a room was awake | About enough for one room to be awake all day | Sleep does not count |
| Rows written into the notebook | 100,000 a day | **This runs out first.** That is why values are written together |
| Rows read from the notebook | 5 million a day | Read each time you open a graph |
| Size of the notebooks | 5 GB in total | One value a minute from 30 devices is about 95 MB a year (an estimate) |

### How much it uses (an estimate)

![Twenty thermometers sending over a line every minute use about 1.4 percent of the daily requests to rooms and about 2.9 percent of the daily rows written](img/fig-allowance.svg)

Thermometers that send two values over a line once a minute:

| Devices | Messages over lines (a day) | As requests to rooms | Rows written |
|---|---|---|---|
| 1 | 1,440 | 72 | About 140 |
| 20 | 28,800 | 1,440 | About 2,900 |
| 100 | 144,000 | 7,200 | About 14,000 |

- Comparing with Automations, alarms, recording Events and work in the Console come on top. Still, several hundred devices fit in the free allowance.
- **A device that sends each message without a line (periodic reporting) costs far more:** for each message, 1 at the reception desk, 1 at the room, and a few rows in the notebook. Devices that sleep on a battery are like this. If they send less often (every 10 minutes, together), they fit.

### When it is used up

- **It stops** until the allowance comes back. If it is the allowance of the reception desk, Cloudflare refuses without running the program. If it is that of the notebook, the room can no longer wake.
- You are not charged. On the free plan there is nothing to pay.
- When refused, a device waits and tries again. It holds on to its values.

### What changes if you pay

| What you pay for | How much | What changes |
|---|---|---|
| [The paid plan](https://developers.cloudflare.com/workers/platform/pricing/) | From 5 dollars a month | The daily allowance becomes a monthly one, and larger (10 million requests to the reception desk and 50 million rows written a month). Beyond that you pay for what you use. You can have more devices with the same program |
| A domain of your own | A yearly price (it depends on the name) | A URL with your own name. Notifications by e-mail. Rules that stop requests before the entrance |
| R2 | Free up to 10 GB. You must register a way to pay | You can keep many large files |

**Registering and effort are costs, too.** Even with a free service, one more registration is more work for the user. So the core should run with "make an account and deploy it", and whoever wants more adds it.

## 8. Safety

| What to protect | How |
|---|---|
| The Console URL | It contains a long random part. Strangers cannot find it. There are no fixed paths (such as `/login`) |
| People signing in | At first, the Console URL alone. With authentication on, a passkey is needed (fingerprint, face, a security key). There are no passwords, so there is nothing to steal |
| Devices | One Device URL for each. With a wrong URL, it is refused without waking the room. If one URL is stolen, the other devices are out of reach |
| Stored Secrets | Encrypted in the notebook. The encryption key that decrypts them is kept elsewhere |
| Data | All of it is in your own account. Nothing goes to a server of the makers |

**"Refused at the reception desk" and "does not reach the room" are different things.**

- What comes with a wrong URL is refused by the reception desk. The desk looks only at the URL and does not read what was sent. **It does not reach the room,** so no value or setting inside is read or written.
- Still, it came as far as the desk. It is counted among the requests to the desk (chapter 7). When someone floods it, the free allowance of the desk goes down. Rules that stop requests before the desk need a domain of your own.
- Even with a right URL, the room refuses some things, such as too many requests. These did reach the room, so they are counted among the requests to the room, too.

**What lies outside HubShip.**

- The Cloudflare account. Whoever can get into it can change everything. That is why you turn on two-factor authentication.

## 9. What it cannot do

- **Work while the internet is down.** That has to happen in the device.
- **Protect what is dangerous when it stops.** If Cloudflare stops, it stops.
- **Speak anything but HTTP and WebSocket.** A device with only MQTT needs something in between.
- **Heavy calculations,** such as working on videos and pictures.
- **Keep a connection open towards the outside.** The room could no longer sleep.

## 10. Words

| Word | Meaning |
|---|---|
| Worker | A program deployed to Cloudflare. The "reception desk" on this page |
| Durable Object | A small program that runs only once for each name. The "room" on this page |
| SQLite | A small database. The "notebook" on this page |
| Alarm | The alarm clock of a Durable Object. One for each room |
| WebSocket | A line that stays connected, over which both sides can send |
| Sleep (hibernation) | A Durable Object with nothing to do stops, with its lines still connected |
| Static assets | Files that do not change, deployed with the program |
| Deploy | Put a program at Cloudflare |
| Passkey | Signing in with a secret inside your phone or computer instead of a password |
| Free allowance | How much you can use without paying. It comes back every day |

## What to read next

- Try it: [From beginning to end](tour.md)
- Build it yourself: [Building a service like this](build-your-own.md)
- How far the present build gets towards this (Japanese): [Does the present form reach what the building guide says?](../research/guide-fit-build.ja.md)
- The research behind it (Japanese): [What suits Cloudflare and what does not](../research/cloudflare.ja.md), [What the standard can do, and what more takes](../research/standard-and-beyond.ja.md)
