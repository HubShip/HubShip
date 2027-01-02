# Send once, and look

Before connecting a board, you send one value from your computer. That way you already know where it goes and how it looks. It takes five minutes.

## 1. The whole shape

![Devices and people do not connect to each other directly. Both connect to HubShip in between](img/fig-whole.svg)

Devices and screens do not connect directly. **It is always the device or the screen that speaks first.** HubShip keeps the values and holds what is to be handed over.

This way you never have to touch the settings of your router. A device in your house usually cannot be called from outside. If you opened a hole so that it could be, strangers could reach it too.

![From outside, nobody can call a device in the house. When the device connects to HubShip first, the answer carries the instruction](img/fig-mailbox.svg)

## 2. Copy the URL to send to

"Connections" in the console shows the **shared sending URL**.

```text
https://<address>/<shared sending>
```

It contains a long random part, and only those who know it can send. Do not show it to others or write it in a program you publish.

## 3. Send

Put the name `climate` after the URL and send.

**In a terminal on Mac or Linux**

```sh
curl -H 'Content-Type: application/json' -d '{"temp": 23.5, "humidity": 41}' \
  'https://<address>/<shared sending>/climate'
```

**In PowerShell on Windows**

```powershell
Invoke-RestMethod -Method Post -ContentType 'application/json' -Body '{"temp": 23.5, "humidity": 41}' `
  -Uri 'https://<address>/<shared sending>/climate'
```

If there is no error, it arrived.

## 4. Look

Open "Data" in the console: `climate` is there. You did not have to make it first. Open it, and you see the one you just sent.

Change the value and send once more. With `temp` at `24.1`, the points on the graph are joined by a line.

## 5. What happened

Your one sending was kept like this.

![climate at the end of the URL is the channel. One sending is a record, one row. temp and humidity are fields](img/fig-record.svg)

| Name | Here | Meaning |
|---|---|---|
| **Channel** | `climate` | The kind. The name you put after the URL |
| **Record** | One sending | What you sent once is one item |
| **Field** | `temp`, `humidity` | The items in a record |
| Time | When you sent it | If you write nothing, the time it reached HubShip |

- **No name is fixed.** Call channels and fields what you like.
- **Send temperature and humidity together, in one go.** They were measured at the same moment, and being in one record makes them easier to compare later.
- **Something of quite another kind** (a door opening, a log) goes into a channel of its own.

## 6. When something is wrong

| What you see | Where to look |
|---|---|
| `404` or `405` comes back | The URL was not copied correctly. With `405`, the mistake is near the beginning |
| It was sent, but is not on the graph | The period at the top of the page. Is it "Today"? |
| There are two `climate` | A typing mistake. Capital and small letters make different names. Delete the wrong one on the screen |

---

Next: [Connect a board](board.md)
