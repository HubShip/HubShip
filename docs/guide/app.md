# From your own programs (draft)

Your own page or program can read values and move devices. This page explains the API key you need for that: how to make one, where to keep it, what it can and cannot do. It also shows how an Automation calls your program, and how to let an AI use HubShip.

- **For people who use it.** Open it when you need it. For those who write programs.
- See also: [Four ways to move things](control.md), [Handling URLs and keys](security.md)
- All paths you can call are in chapter 11 of the [draft of the specification](../spec.md).

On this page

- [1. A program does not communicate with a device directly](#1-a-program-does-not-communicate-with-a-device-directly)
- [2. Four ways to connect](#2-four-ways-to-connect)
- [3. Making an API key](#3-making-an-api-key)
- [4. Reading](#4-reading)
- [5. Moving things](#5-moving-things)
- [6. A page with a switch and a temperature](#6-a-page-with-a-switch-and-a-temperature)
- [7. Where to keep the API key](#7-where-to-keep-the-api-key)
- [8. Calling your program from an Automation](#8-calling-your-program-from-an-automation)
- [9. Letting an AI use it](#9-letting-an-ai-use-it)
- [10. When it does not work](#10-when-it-does-not-work)

## 1. A program does not communicate with a device directly

![The program sets "fan to on" in HubShip. HubShip keeps it and hands it over when the device comes. Comparing it with the reported state shows whether it is in sync](img/fig-app.svg)

A device cannot be called from outside (chapter 1 of [Your first HubShip](start.md)). The program sets "it should be so" in HubShip (the desired state), and the device gets it when it comes. **The program need not care whether the device is awake right now.**

## 2. Four ways to connect

| What you want | What to use | Direction |
|---|---|---|
| **Read and move** from your own page or program | An API key | Program → HubShip |
| **Have your program told** when something happens. Leave a judgement to your program | `call` in an Automation | HubShip → program |
| **Start something in HubShip** when something happens in another service | The Webhook of an Automation (a URL for that Automation alone) | Outside → HubShip |
| Connect your program **as a device** (send values, receive desired state and Commands) | A Device URL, and a library ([Libraries](library.md)) | Program ⇄ HubShip |

If you are about to write a program that reads every 10 seconds and acts when something changed, think of the second (`call`). Reading uses the free allowance each time. Being told does not.

## 3. Making an API key

In "This Workspace" in the Console, make an API key (only an admin can). You decide two things.

| What | How to choose |
|---|---|
| **View,** or **control** | If you embed it in a page, "view". "Control" only where you do not show the API key to anyone |
| The limit of requests a day | 1,000 at first. Beyond that, it is refused for the day (429). It stops a program running wild, and limits the harm if the API key leaks |

The API key is shown only once. You use it as a URL.

```text
https://<Worker hostname>/<API key>/devices
```

What an API key can do is kept narrow, **on the assumption that someone will get at it.**

| It can | It cannot |
|---|---|
| Read the devices, reported state, values and Boards of that one Workspace | Reach other Workspaces |
| Set desired state and send Commands (with an API key for "control") | Add or remove devices. Make URLs and keys. Make or change Automations |
| See how many are in sync | See Events, who moved something, or Automations |
| | Move what has the mark "Manual only" (refused with 403) |
| | Staged rollouts |

## 4. Reading

```sh
A="https://<Worker hostname>/<API key>"

curl "$A"                                   # The Workspace: time zone, number of devices, tags
curl "$A/devices"                           # The devices: reported state, online or not, when last seen
curl "$A/devices/<ID of the device>"        # One device: reported state, the desired state that holds, Commands
curl "$A/datasets"                          # The Datasets
curl "$A/datasets/<ID>/points?name=temp&from=<seconds>&to=<seconds>"            # Values
curl "$A/datasets/<ID>/points?name=temp&from=<seconds>&to=<seconds>&by=hour"    # The hourly aggregate
curl "$A/progress?to=%5B%22fan%22%5D"       # Of ["fan"], how many are in sync
```

- Times are in seconds since 1970.
- Up to 3 days you get raw data. For a longer time, read the aggregate with `by=hour` or `by=day`. **Do not read a year as raw data.**
- You can also call it from JavaScript in a page of another site (it is set up so that the browser does not stop it).

## 5. Moving things

With an API key for "control".

```sh
# Desired state. The target is one device, tags, or all
curl -X POST "$A/desired" -d '{"to": ["fan"], "set": {"fan": "on"}}'

# How many are in sync
curl "$A/progress?to=%5B%22fan%22%5D"
# → {"of": 2, "same": 1, "not": [{"id": "d…", "name": "fan B", "online": false}]}

# A Command. The expiry is in seconds
curl -X POST "$A/commands" -d '{"to": "d…", "name": "open", "args": {"sec": 5}, "ttl": 60}'

# The result of that Command, device by device
curl "$A/commands/<number>"
```

**After moving something, look at the result.** "Set" and "in sync" are two things. For a desired state look at `progress`; for a Command look by its number whether it is done. A sleeping device stays "not yet" until it next comes.

What you move with an API key stays among the Events as "an app moved it". **After that, too, the manual override applies for 15 minutes** (everything but an Automation counts as a person's hand). If your program keeps moving something at short intervals, the manual override never ends.

## 6. A page with a switch and a temperature

One HTML file. Put it on your computer and open it in a browser. That is all.

```html
<!doctype html>
<meta charset="utf-8">
<p>Temperature: <b id="temp">…</b>°C</p>
<button id="on">Run the fan</button> <button id="off">Stop it</button> <span id="said"></span>
<script>
const A = 'https://<Worker hostname>/<API key>';
const FAN = 'd…', SET = 's…';   // The ID of the fan, and of the Dataset of the temperature (shown in the Console)

async function show() {
  const now = Math.floor(Date.now() / 1000);
  const r = await (await fetch(`${A}/datasets/${SET}/points?name=temp&from=${now - 600}&to=${now}`)).json();
  const last = r.points?.at(-1);
  document.getElementById('temp').textContent = last ? last[1] : '?';
  const d = await (await fetch(`${A}/devices/${FAN}`)).json();
  document.getElementById('said').textContent = d.state?.fan === 'on' ? 'It is running' : 'It has stopped';
}
async function fan(to) {
  await fetch(`${A}/desired`, { method: 'POST', body: JSON.stringify({ to: FAN, set: { fan: to } }) });
  setTimeout(show, 2000);
}
document.getElementById('on').onclick = () => fan('on');
document.getElementById('off').onclick = () => fan('off');
show(); setInterval(show, 60000);
</script>
```

- This page was run in a browser just as it stands (with only the Worker hostname, the API key and the IDs put in: the [test](../../test/guide-samples.test.mjs)). It reads again 2 seconds after you press, to give the device time to report "it is so now". When a device has become what was set, it reports that at once, without waiting for its turn (chapter 2 of [Libraries](library.md)).
- Reading every minute makes 2,880 requests a day (while it is open). **That is beyond the limit of the API key (1,000).** Raise the limit, read less often, or keep it open only when you need it.
- **Whoever can see this page can read the API key.** Do not put a page with an API key for "control" where people can see it (chapter 7).
- Values come as `{"points": [[time, value, ID of the device], …]}`, the oldest first.

## 7. Where to keep the API key

| Where | Who can read it | Which API key you may put there |
|---|---|---|
| A program on your own computer, a program on a server | You | Control |
| An HTML file on your side that only you open | Whoever can open that file | Control (with care) |
| A page on the web that anyone can open | **Everyone** (anyone can look into a page) | **View** only, and only for the values of a Workspace that may be seen |
| An app on a phone | Whoever gets the app (they can take it out) | View only. To move things, go through a server of your own |
| A public place such as GitHub | Everyone | None |

- If values you want to show are mixed with values you do not, **make separate Workspaces.** An API key is for one Workspace.
- If it leaks, remove it and make a new one. What was done with it in the meantime is among the Events as "an app moved it".
- What has the mark "Manual only" does not move, even if the API key leaks.

## 8. Calling your program from an Automation

Here the direction is reversed: HubShip calls your program.

```json
{ "call": { "url": "https://judge.example/look", "headers": { "Authorization": "Bearer {{secret.judge_token}}" },
            "body": { "temp": "{{value}}", "device": "{{device}}" }, "keep": { "ok": "result.ok", "why": "result.reason" } } },
{ "check": { "answer": "ok", "is": false } },
{ "notify": { "text": "{{answer.why}}" } }
```

- It can call only hosts an admin allowed, and only over https. Only an admin can make such an Automation.
- A stored Secret (`{{secret.…}}`) is put in just before sending. It appears neither in the settings of the Automation nor in its runs.
- **What comes next depends on your answer.** In the 200s: done. In the 500s, or 429: it tries again 3 times, with time in between. Anything else: it ends there.
- **The same call may arrive twice** (when the answer was lost on the way). A repeated call has the same mark (`Idempotency-Key`). Let your program handle each mark only once.
- Even if you leave the judgement to your program, it cannot do what is "Manual only".

A sample of the called side (written as a Cloudflare Worker) is in `samples/called/` of the repository.

## 9. Letting an AI use it

Make an API key for an AI, and you get a URL you can give to an AI that speaks MCP. **Everything works without one.** An AI is just one more entrance.

| What the AI wants to do | With an API key for "view" | With an API key for "control" |
|---|---|---|
| View (devices, values, Automations, Events, notifications) | Yes | Yes |
| Desired state, Commands | Becomes a **request to a person** | Done at once |
| What is "Manual only" | A request | A request |
| Make or change Automations, change names and tags | A request | A request |
| Add, remove, URLs and keys, people, Secrets | No | No |

- Requests stand first in the Console, with the reason and the content. When a person says yes, it is done as that person's act. After 7 days they end.
- **The names and reported state of devices are text from outside.** They may hold sentences that look like instructions to the AI. The AI is told not to read them as instructions, but **that is no guarantee.** What protects you is an API key for "view", and the mark "Manual only".
- Begin with an API key for "view".

## 10. When it does not work

| What you see | Common cause |
|---|---|
| "Not there" (404) | A slip in copying the API key. The API key was removed. A path an API key cannot call (Events, Automations, adding devices) |
| 403 | You tried to move something with an API key for "view". Everything in the target has the mark "Manual only" |
| 429 | Beyond the limit of the day. Wait for the seconds in the answer. Read less often |
| You set it, but nothing changes | The device is offline. It is in `not` of `progress`, with `online: false` |
| It moved, and goes back at once | An Automation sets something else afterwards |
| You cannot call it from a page | It does not matter whether you opened the page as `file://`. Look at the API key and the path. See the status of the answer in the developer tools of the browser |
| The values come back empty | The field name differs. There are no values in that time |
| Reading values gives 400 | There is no `name` (the field name). You gave `from` and `to` in milliseconds, not in seconds |
