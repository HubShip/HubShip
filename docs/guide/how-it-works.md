# What happens behind the scenes

What goes on inside HubShip, told with pictures. **You do not need to know it to use HubShip.** It is for those who wonder why there is no server, and why it can be free.

## 1. What Cloudflare is

A company with computers of its own in hundreds of cities around the world. Its first job was to stand in front of websites, to make them faster and stop attacks. Today **you can run your own programs** on those computers, too. That is where HubShip goes.

It is not like renting a server. A rented server runs all the time, even with nothing to do. A program placed at Cloudflare **runs only when there is something to do.**

![A rented server runs all the time, even with nothing to do. A program placed at Cloudflare runs only when it is needed](img/fig-on-demand.svg)

A thermometer sends once a minute. It runs for that one moment and stands still the rest of the time. That is why the size of a home or a shop fits within what is free.

## 2. The reception and the room

Two parts are used.

**The reception** (a Worker) looks at the URL of whoever comes, and lets them through to the room if it is right. It remembers nothing.

**The room** (a Durable Object) exists only once in the world. Everything to be remembered is kept here.

![Devices, browsers and outside services come to the reception. It looks at the URL and lets them through to the room. The files of the screens are handed out from the shelf](img/fig-parts.svg)

There are three things in the room.

![A room has a notebook of its own, an alarm clock, and lines that stay open. With nothing to do it sleeps, with the lines still open](img/fig-room-inside.svg)

| Thing | What it does |
|---|---|
| A notebook (a database called SQLite) | Holds the records, devices, settings and Automations |
| Telephone lines (WebSocket) | Reach devices and screens that stay connected, at once |
| An alarm clock (an alarm) | Wakes it at a set time, or "in ten minutes" |

Devices and Automations are in the same room, so everything from "a temperature arrived" to "turn on the light" happens inside it.

## 3. Until a temperature arrives

1. The board sends the temperature to its own URL.
2. The reception checks the URL and lets it through to the room.
3. The room wakes up and writes one row in the notebook.
4. It looks whether this is the trigger of an Automation. If so, it checks and acts.
5. It answers with the present settings and the Commands that are waiting.
6. The room goes back to sleep.

All of this takes only a moment.

**Putting instructions into the answer** is the basic shape of HubShip. A board in your house cannot be called from outside. Handing things over when the board comes by itself means you never have to change your router.

## 4. While it waits, it does not run

An Automation "if it has been hot for 15 minutes" does not sit and watch for 15 minutes.

![Above 32 degrees the room sets its alarm clock to 15 minutes later and sleeps. If it is still above after 15 minutes, it runs the fan and notifies](img/fig-alarm.svg)

It sets the alarm clock and sleeps. However many hours it waits, it uses almost nothing more.

Even with devices connected over a WebSocket, the room can sleep. Cloudflare holds the line, and wakes the room only when something arrives.

## 5. When it refuses

There are two places where it refuses.

- **The gate:** URLs begin with a random part that differs for each HubShip. If that is wrong, Cloudflare answers "not found" before the reception. Neither the reception nor the room runs. However many come, they are not counted.
- **The reception:** if the beginning is right but the rest is wrong, the reception refuses. **It does not reach the room.** The data inside is neither read nor written. What comes this far counts as a visit to the reception.

## 6. Why an update does not cut it off

Place a new program, and the room runs it from the next time it wakes. The notebook stays. So values and settings go on.

If it does not work well, you can go back to the program before. The notebook is kept in a form both can read.

## 7. What it cannot do

- **Run while the Internet is down.** What the board can do by itself, write on the board.
- **Call a device.** It is always the device that speaks first.
- **Heavy calculation.** It is not for things like processing video.
- **Connect tens of thousands.** There is one room, and there is a limit to what it can handle in a second.

## 8. The real names

For when you read the documents.

| On this page | At Cloudflare |
|---|---|
| The reception | [Workers](https://developers.cloudflare.com/workers/) |
| The room | [Durable Objects](https://developers.cloudflare.com/durable-objects/) |
| The notebook | SQLite in Durable Objects |
| The alarm clock | Alarms |
| Sleeping with the lines open | WebSocket Hibernation |
| The shelf | Static assets |

---

If you want to make something like it yourself, go to [Building a service like this](build-your-own.md).
