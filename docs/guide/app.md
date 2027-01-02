# Use it from your own program

You can make programs and pages of your own that read what was collected and move devices. At the end of this page there is one file that shows the temperature and changes `light` with buttons.

## 1. A program does not talk to devices directly

A program always talks to HubShip. Whether the device is cut off or asleep on a battery, you write your program in the same way.

| What you want | What to use |
|---|---|
| Read values, move devices | **An API key** (this page) |
| Send values from your own program | Connect it as a device ([The library](library.md)) |
| Have your program called when something happens | The action "call outside" of an Automation (chapter 5) |
| Move HubShip from another service | The trigger "Webhook" of an Automation ([examples](recipes.md)) |

## 2. Make an API key

Make it in "API keys" of "Settings". You choose what it can do.

| What it can do | Where you may put it |
|---|---|
| **Look** | On a page others might see |
| **Look and move** | In a program only you can touch |

A URL is shown once. Whoever knows it can use it, too.

```text
https://<address>/<API key>
```

## 3. Read

```sh
A='https://<address>/<API key>'

curl "$A/devices"                                         # the devices, their settings and present state
curl "$A/channels"                                        # the channels and their fields
curl "$A/channels/climate?hours=24"                       # the last 24 hours
curl "$A/channels/climate?from=2027-01-01&to=2027-01-02"  # a period

# A table: last month by day and by device, the average and the lowest temperature
curl "$A/channels/climate/table?rows=day&across=device&field=temp&how=avg,min&period=lastMonth"
```

```json
{
  "records": [
    {"time": "2027-01-01T09:00:00.000+09:00", "device": "d1", "data": {"temp": 23.5, "humidity": 41}}
  ],
  "next": null
}
```

- There is always a period. A date alone means midnight in the time zone of HubShip.
- If there is a lot, it comes in parts, and `next` holds the URL of the next one.
- For a graph over months, do not read the records but a table (`/table`). Far less arrives.

It is the same table as [Table (report)](look.md) in the console.

| What to add | What it can be |
|---|---|
| `rows` | `hour`, `day`, `month` |
| `across` | `device`, `tag`, `field` |
| `field`, `tags` | Names, with `,` between them. Left out: all of them |
| `how` | `avg`, `max`, `min`, `sum`, `count`, with `,` between them |
| The period | `hours`, or `from` and `to`, as for records. Or `period` with `today`, `yesterday`, `week` (7 days until today), `lastWeek` (7 days until yesterday), `month` (30 days), `thisMonth`, `lastMonth`, `year` (12 months) |

## 4. Move

```sh
# Settings. One device (its ID or identifier), a tag, or all
curl -X POST "$A/settings" -d '{"to": "d1", "set": {"light": "on"}}'
curl -X POST "$A/settings" -d '{"to": {"tag": "upstairs"}, "set": {"interval": 600}}'

# Commands. timeout is in seconds
curl -X POST "$A/commands" -d '{"to": "d1", "name": "beep", "timeout": 60}'
```

`200` means that **HubShip received it**. Whether the device did it is another matter.

- For a setting, look whether `state` in `$A/devices/d1` (the present state, reported by the device) has become the same.
- What can be moved is in `controls` of `$A/devices/d1`: what the device said, and what a person wrote.
- For a Command, look at `$A/commands/<number>` with the number in the answer. It ends as succeeded, failed or timed out.

## 5. Have it call you

A program that reads every 10 seconds to see whether something changed soon uses up what is free. Being called when it happens is faster and lighter.

Choose "call outside" as the action of an Automation and enter the URL of your program. The record that arrived can go into the body.

- It can only call those an administrator has allowed. Put the key of the other side into "Secrets", and it appears neither on the screen nor in the history.
- When the answer is lost on the way, **the same call may arrive once more.** If the `Idempotency-Key` that comes with it is the same, do nothing the second time.

## 6. A page with the temperature and a switch

Save this as `room.html`, change the two lines at the top, and open it in a browser.

```html
<!doctype html>
<meta charset="utf-8">
<title>Living room</title>
<p style="font-size: 4em" id="temp">…</p>
<button id="on">On</button> <button id="off">Off</button>
<p id="said"></p>
<script>
const A = 'https://<address>/<API key>';
const DEVICE = 'd1';                                // the ID on the page of the device
const $ = (id) => document.getElementById(id);

async function show() {
  const r = await (await fetch(`${A}/channels/climate?hours=1`)).json();
  const last = r.records.filter((x) => x.device === DEVICE).at(-1);
  $('temp').textContent = last ? `${last.data.temp.toFixed(1)}°C` : 'No values';
}

async function light(to) {
  $('said').textContent = 'Asking';
  const r = await fetch(`${A}/settings`, {
    method: 'POST', body: JSON.stringify({ to: DEVICE, set: { light: to } }),
  });
  $('said').textContent = r.ok ? 'Asked' : `That did not work (${r.status})`;
}

$('on').onclick = () => light('on');
$('off').onclick = () => light('off');
show();
setInterval(show, 60_000);
</script>
```

It says "Asked" and not "It is on", because the board may be cut off.

> **Do not publish this file as it is.** Whoever sees the page can also read the API key in it. To show it to others, use an API key that can only look, and leave out the switch.

## 7. Where to put an API key

| Where | What may go there |
|---|---|
| A program on your own server or computer | Look and move |
| A file only you open | Look and move |
| A page anyone can open, an app you hand out | Look only |
| A public place such as GitHub | **Nothing.** Put it elsewhere, such as an environment variable |

An API key sees all data of that HubShip. If there is something you do not want seen, place a second HubShip and keep them apart.

## 8. From an AI

When making an API key, choose "For an AI", and you get a URL to give to an AI that speaks MCP. Ask it "When was it hottest last week?", or have it draft an Automation.

Begin with "look". What the AI wants to move then appears in the console as a **request**, and nothing moves until a person says yes.

## 9. When something is wrong

| What you see | Where to look |
|---|---|
| `404`, `405` | The API key was not copied correctly, or was deleted |
| `403` | You are trying to move something with a "look" key. Or it is marked "By hand only" |
| `429` | More than the limit of a day. Read less often, or have it call you |
| No values come back | The period. The names of the channel and the field |
| You asked, but it does not change | The device is cut off. Or an Automation puts it back |

---

See also: [The library](library.md) / [Keep URLs and keys safe](security.md)
