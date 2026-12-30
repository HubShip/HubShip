# From your own programs (draft)

Your own page or program can read values and move devices. This page explains the "key of an app" you need for that: how to make one, where to keep it, what it can and cannot do. It also shows how a Workflow calls your program, and how to let an AI use HubShip.

- **For people who use it.** Open it when you need it. For those who write programs.
- See also: [Four ways to move things](control.md), [Keeping it safe](security.md)
- All paths you can call are in chapter 11 of the [draft of the specification](../spec.md).

On this page

- [1. A program does not talk with a device directly](#1-a-program-does-not-talk-with-a-device-directly)
- [2. Four ways to connect](#2-four-ways-to-connect)
- [3. Making a key for an app](#3-making-a-key-for-an-app)
- [4. Reading](#4-reading)
- [5. Moving things](#5-moving-things)
- [6. A page with a switch and a temperature](#6-a-page-with-a-switch-and-a-temperature)
- [7. Where to keep the key](#7-where-to-keep-the-key)
- [8. Calling your program from a Workflow](#8-calling-your-program-from-a-workflow)
- [9. Letting an AI use it](#9-letting-an-ai-use-it)
- [10. When it does not work](#10-when-it-does-not-work)

## 1. A program does not talk with a device directly

![The program tells HubShip "fan to on". HubShip keeps it and hands it over when the device comes. Comparing it with the State shows whether it is as it should be](img/fig-app.svg)

A device cannot be called from outside (chapter 1 of [Your first HubShip](start.md)). The program tells HubShip "it should be so", and the device gets it when it comes. **The program need not care whether the device is awake right now.**

## 2. Four ways to connect

| What you want | What to use | Direction |
|---|---|---|
| **Read and move** from your own page or program | A key for an app | Program → HubShip |
| **Have your program told** when something happens. Leave a judgement to your program | `call` in a Workflow | HubShip → program |
| **Start something in HubShip** when something happens in another service | A Workflow started "from outside" (an address for that Workflow alone) | Outside → HubShip |
| Connect your program **as a device** (send values, receive instructions) | The key of a device, and a library ([Libraries](library.md)) | Program ⇄ HubShip |

If you are about to write a program that reads every 10 seconds and acts when something changed, think of the second (`call`). Reading uses the free allowance each time. Being told does not.

## 3. Making a key for an app

In "This place" on the screen, make a key for your own program (only the owner can). You decide two things.

| What | How to choose |
|---|---|
| **Look,** or **use** | If you embed it in a page, "look". "Use" only where you do not show the key to anyone |
| The limit of requests a day | 1,000 at first. Beyond that, it is refused for the day (429). It stops a program running wild, and limits the harm if the key leaks |

The key is shown only once. You use it as an address.

```text
https://<address>/<key of the app>/devices
```

What the key of an app can do is kept narrow, **on the assumption that someone will get at it.**

| It can | It cannot |
|---|---|
| Read the devices, State, values and Boards of that one place | Reach other places |
| Say desired state and Commands (with a key for "use") | Add or remove devices. Make keys. Make or change Workflows |
| See how many are as they should be | See Events, who moved something, or Workflows |
| | Move what has the mark "Only by hand" (refused with 403) |
| | Spread something little by little |

## 4. Reading

```sh
A="https://<address>/<key of the app>"

curl "$A"                                   # The place: time zone, number of devices, tags
curl "$A/devices"                           # The devices: State, connected or not, when last heard
curl "$A/devices/<ID of the device>"        # One device: State, the desired state that holds, Commands
curl "$A/datasets"                          # The Datasets
curl "$A/datasets/<ID>/points?name=temp&from=<seconds>&to=<seconds>"            # Values
curl "$A/datasets/<ID>/points?name=temp&from=<seconds>&to=<seconds>&by=hour"    # The summary of each hour
curl "$A/progress?to=%5B%22fan%22%5D"       # Of ["fan"], how many are as they should be
```

- Times are in seconds since 1970.
- Up to 3 days you get single values. For a longer time, read the summary with `by=hour` or `by=day`. **Do not read a year as single values.**
- You can also call it from JavaScript in a page of another site (it is set up so that the browser does not stop it).

## 5. Moving things

With a key for "use".

```sh
# Desired state. The target is one device, tags, or all
curl -X POST "$A/desired" -d '{"to": ["fan"], "set": {"fan": "on"}}'

# How many are as they should be
curl "$A/progress?to=%5B%22fan%22%5D"
# → {"of": 2, "same": 1, "not": [{"id": "d…", "name": "fan B", "online": false}]}

# A Command. The time limit is in seconds
curl -X POST "$A/commands" -d '{"to": "d…", "name": "open", "args": {"sec": 5}, "ttl": 60}'

# The result of that Command, device by device
curl "$A/commands/<number>"
```

**After moving something, look at the result.** "Said" and "done" are two things. For a desired state look at `progress`; for a Command look by its number whether it is done. A sleeping device stays "not yet" until it next comes.

What you move with the key of an app stays among the Events as "an app moved it". **After that, too, Workflows give way for 15 minutes** (everything but a Workflow counts as a person's hand). If your program keeps moving something at short intervals, the Workflow keeps giving way.

## 6. A page with a switch and a temperature

One HTML file. Put it on your computer and open it in a browser. That is all.

```html
<!doctype html>
<meta charset="utf-8">
<p>Temperature: <b id="temp">…</b>°C</p>
<button id="on">Run the fan</button> <button id="off">Stop it</button> <span id="said"></span>
<script>
const A = 'https://<address>/<key of the app>';
const FAN = 'd…', SET = 's…';   // The ID of the fan, and of the Dataset of the temperature (shown on the screen)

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

- This page was run in a browser just as it stands (with only the address and the IDs put in: the [test](../../test/guide-samples.test.mjs)). It reads again 2 seconds after you press, to give the device time to say "it is so now". When a device has become what was said, it says so at once, without waiting for its turn (chapter 2 of [Libraries](library.md)).
- Reading every minute makes 2,880 requests a day (while it is open). **That is beyond the limit of the key (1,000).** Raise the limit, read less often, or keep it open only when you need it.
- **Whoever can see this page can read the key.** Do not put a page with a key for "use" where people can see it (chapter 7).
- Values come as `{"points": [[time, value, ID of the device], …]}`, the oldest first.

## 7. Where to keep the key

| Where | Who can read it | Which key you may put there |
|---|---|---|
| A program on your own computer, a program on a server | You | Use |
| An HTML file on your side that only you open | Whoever can open that file | Use (with care) |
| A page on the web that anyone can open | **Everyone** (anyone can look into a page) | **Look** only, and only for the values of a place that may be seen |
| An app on a phone | Whoever gets the app (they can take it out) | Look only. To move things, go through a server of your own |
| A public place such as GitHub | Everyone | None |

- If values you want to show are mixed with values you do not, **make separate places.** The key of an app is for one place.
- If it leaks, remove it and make a new one. What was done with it in the meantime is among the Events as "an app moved it".
- What has the mark "Only by hand" does not move, even if the key leaks.

## 8. Calling your program from a Workflow

Here the direction is reversed: HubShip calls your program.

```json
{ "call": { "url": "https://judge.example/look", "headers": { "Authorization": "Bearer {{secret.judge_token}}" },
            "body": { "temp": "{{value}}", "device": "{{device}}" }, "keep": { "ok": "result.ok", "why": "result.reason" } } },
{ "check": { "answer": "ok", "is": false } },
{ "notify": { "text": "{{answer.why}}" } }
```

- It can call only hosts the owner allowed, and only over https. Only the owner can make such a Workflow.
- A stored Secret (`{{secret.…}}`) is put in just before sending. It appears neither in the settings of the Workflow nor in its runs.
- **What comes next depends on your answer.** In the 200s: done. In the 500s, or 429: it tries again 3 times, with time in between. Anything else: it ends there.
- **The same call may arrive twice** (when the answer was lost on the way). A repeated call has the same mark (`Idempotency-Key`). Let your program handle each mark only once.
- Even if you leave the judgement to your program, it cannot do what is "Only by hand".

A sample of the called side (written as a Cloudflare Worker) is in `samples/called/` of the repository.

## 9. Letting an AI use it

Make the key of an app for an AI, and you get an address you can give to an AI that speaks MCP. **Everything works without one.** An AI is just one more entrance.

| What the AI wants to do | With a key for "look" | With a key for "use" |
|---|---|---|
| Look (devices, values, Workflows, Events, notices) | Yes | Yes |
| Desired state, Commands | Becomes a **request to a person** | Done at once |
| What is "Only by hand" | A request | A request |
| Make or change Workflows, change names and tags | A request | A request |
| Add, remove, keys, people, Secrets | No | No |

- Requests stand first on the screen, with the reason and the content. When a person says yes, it is done as that person's act. After 7 days they end.
- **The names and State of devices are text from outside.** They may hold sentences that look like instructions to the AI. The AI is told not to read them as instructions, but **that is no guarantee.** What protects you is a key for "look", and the mark "Only by hand".
- Begin with a key for "look".

## 10. When it does not work

| What you see | Common cause |
|---|---|
| "Not there" (404) | A slip in copying the key. The key was removed. A path the key of an app cannot call (Events, Workflows, adding devices) |
| 403 | You tried to move something with a key for "look". Everything you meant has the mark "Only by hand" |
| 429 | Beyond the limit of the day. Wait for the seconds in the answer. Read less often |
| You said it, but nothing changes | The device has not come. It is in `not` of `progress`, with `online: false` |
| It moved, and goes back at once | A Workflow says something else afterwards |
| You cannot call it from a page | It does not matter whether you opened the page as `file://`. Look at the key and the path. See the status of the answer in the developer tools of the browser |
| The values come back empty | The name differs. There are no values in that time |
| Reading values gives 400 | There is no `name`. You gave `from` and `to` in milliseconds, not in seconds |
