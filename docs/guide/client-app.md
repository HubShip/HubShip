# Writing a client: the app (draft)

This guide is for people who write programs that talk with HubShip themselves: a page in a browser, an app on a phone, a script on a server, a program that connects an AI, a service called by a Workflow, a program that starts a Workflow from outside. It holds **all the paths and the forms of the answers,** how you are refused, how often to read, where to keep keys, and how to test it.

- **For people who write a client** (who have written programs that talk HTTP before). If you want to try it first, begin with [From your own programs](app.md).
- The answers here were copied from what the present provisional build answered on a computer (2026-12-25). The [draft of the specification](../spec.md) does not have all of the forms yet. They may change.
- The device side is in [Writing a client: the device](client-device.md).

On this page

- [1. Four directions](#1-four-directions)
- [2. The agreement for the key of an app](#2-the-agreement-for-the-key-of-an-app)
- [3. Paths for reading, and the answers](#3-paths-for-reading-and-the-answers)
- [4. Paths for moving, and the answers](#4-paths-for-moving-and-the-answers)
- [5. Keep "said" and "done" apart](#5-keep-said-and-done-apart)
- [6. How often to read, and what it uses](#6-how-often-to-read-and-what-it-uses)
- [7. Where to keep the key](#7-where-to-keep-the-key)
- [8. Writing a program that connects an AI](#8-writing-a-program-that-connects-an-ai)
- [9. Writing the side that a Workflow calls](#9-writing-the-side-that-a-workflow-calls)
- [10. Writing the side that starts a Workflow](#10-writing-the-side-that-starts-a-workflow)
- [11. Writing it so that changes do not break it](#11-writing-it-so-that-changes-do-not-break-it)
- [12. How to test it](#12-how-to-test-it)
- [13. Checklist](#13-checklist)

---

## 1. Four directions

| Direction | Who begins | Key | For |
|---|---|---|---|
| **Read and move** | Your program | The key of an app | Pages, apps, statistics, joining it with other tools |
| **The entrance for an AI** (MCP) | The program that connects the AI | A key of an app made for an AI | Letting an AI look and ask |
| **Being called** | HubShip (`call` in a Workflow) | A shared secret you choose (stored as a Secret) | Judging, a bridge to other services |
| **Starting** | An outside program | The key of that Workflow | Starting a Workflow with what happens in another service |

None of them **talks with a device directly.** You talk with the user's Worker. Devices sleep or are out of reach. The Worker stands in between and remembers.

There are three ways to learn of a change: go and read (chapter 6), stay connected and hear only what changed (chapter 6, 【on trial】), have a Workflow call you (chapter 9).

## 2. The agreement for the key of an app

```text
https://<address>/<key of the app>/<path>
```

| What | |
|---|---|
| Key | In the path of the address. No headers and no cookies are needed |
| Reach | The one place where the key was made |
| Rights | "Look" or "use". Decided when it is made |
| Methods | Only `GET` and `POST` |
| Body | JSON. Up to 8,000 characters |
| Number a day | Decided for each key. 1,000 if you do not. Up to 50,000. It returns to 0 at 00:00 UTC |
| From a browser | Pages of other sites can call it, too (`Access-Control-Allow-Origin: *`) |
| Caching | Answers are cached nowhere (`Cache-Control: no-store`) |
| Times | Seconds since 1970. They may have decimals |

### How you are refused

| Answer | Body | Meaning | What to do |
|---|---|---|---|
| 200 | JSON | It worked | |
| 400 | `{"error": "…"}` | The form is wrong. Not JSON | Correct the program. Trying again changes nothing |
| 403 | `{"error": "…"}` | You tried to move something with a key for "look". It has the mark "Only by hand" | Do not try again. Have a person do it on the screen |
| 404 | `{"error": "no such thing"}` | The key is right. **A path the key of an app cannot call,** or an ID that does not exist | Look at the path |
| 404 | `not found` (not JSON) | Refused at the entrance: the key is wrong or was removed, neither `GET` nor `POST`, the body is too large | Look at the key and the size |
| 409 | `{"error": "…"}` | Not possible right now | Read how it is, then decide |
| 429 | `{"error": "…", "retry": 32345}` | The number a day of that key is used up | Wait `retry` seconds, until 00:00 UTC |
| Another answer that is not JSON | | Cloudflare refused it earlier (the free allowance, its protection) | Do not crash. Wait longer |

- **There are two kinds of 404.** Whether the body is JSON tells you whether the key or the path is wrong. With a wrong key, it gives no hint on purpose.
- The text in `error` is for people. **Do not tell cases apart by the text.** Use the status.
- Say your name (`User-Agent`). Under the bare name of a network tool, you may be refused before the free address.

## 3. Paths for reading, and the answers

A key for "look" is enough.

| Path | What comes back |
|---|---|
| (only the key; a `/` after it makes no difference) | The place: time zone, clock, number of devices, how many are silent, tags, size in use |
| `/devices` | The list of devices |
| `/devices/<ID>` | One device. What is in the list, plus its Commands and the desired state that holds |
| `/desired` | What has been said (desired state) |
| `/commands` | The newest Commands, up to 50 |
| `/commands/<number>` | The result of that Command, device by device |
| `/progress?to=<target>` | How many are as was said. `<target>` is `all`, the ID of a device (as it is, without quotation marks), or a list of tags (`["fan"]`, encoded for a URL). An ID in quotation marks gives 400 |
| `/datasets` | The Datasets. For each value name, the newest value |
| `/datasets/<ID>/points?name=…&from=…&to=…` | Values |
| `/boards` | The Boards and what is on them |

> For reading the place, `https://<address>/<key>` and `https://<address>/<key>/` give the same answer.

### The place

```json
{ "id": "n…", "zone": "Asia/Tokyo", "where": null, "time": 1798210855, "clock": "15:00",
  "devices": 2, "silent": 0, "tags": ["fan"], "bytes": 204800 }
```

`time` is the clock of the Worker. It tells you how far off your own is. `bytes` is the size the place uses.

### Devices

```json
{ "devices": [
  { "id": "d…", "name": "fan A", "tags": ["fan"],
    "online": true, "connected": false, "waiting": false, "seen": 1798210816.144,
    "state": {"fan": "off"}, "desired": {"fan": "on"}, "every": 60, "silence": 600,
    "dataset": "s…", "via": null, "routes": {}, "created": 1798210815.134, "hasKey": true } ] }
```

| Part | Meaning | Mind |
|---|---|---|
| `online` | Whether it counts as coming | A device that visits is `true` in between, too. After `silence` seconds without a word, `false` |
| `connected` | Whether there is an open line right now | `false` does not mean broken. For a device that visits, it is always `false` |
| `seen` | When it last talked | `null` if it never came |
| `state` | How the device last said it is | `null` if it never said. **It is not how it is now.** Read it together with `seen` |
| `desired` | The desired state that holds for that device now | Compare it with `state` to see whether it is as it should be |
| `waiting` | It joined, but waits for a person's yes | |
| `via` | If it is behind a relay, the ID of the relay | |

### Values

```text
/datasets/<ID>/points?name=temp&from=<seconds>&to=<seconds>             → {"points": [[t, v, "d…"], …]}
/datasets/<ID>/points?name=temp&from=<seconds>&to=<seconds>&by=hour     → {"hours": [{"t", "src", "n", "lo", "hi", "mean"}, …]}
/datasets/<ID>/points?name=temp&from=<seconds>&to=<seconds>&by=day&east=32400
                                                            → {"every": 86400, "hours": [ the same form ]}
```

- `from` and `to` are in seconds. If left out, the last 24 hours.
- **For more than 72 hours, the summary of each hour (`hours`) comes back even without `by`.** Look whether the answer has `points` or `hours`, and read it accordingly.
- `east` with `by=day` is how many seconds to move the beginning of the day to the east (32400 for Japan).
- Milliseconds give 400 (`{"error": "from and to are seconds, not milliseconds"}`). `Date.now()` in JavaScript is in milliseconds. Divide by 1000 first.
- Without `name`, 400.
- Single values are there only for recent times. For older ones, only the summary is left ([Designing values](data.md)).

### Paths you cannot call

Events, notices, Workflows, files, adding and removing devices, making keys: with the key of an app, all of these are 404. If you want to use Events, have a Workflow call you (chapter 9).

## 4. Paths for moving, and the answers

With a key for "use".

### Desired state

```text
POST /desired
{"to": ["fan"], "set": {"fan": "on"}}

200
{"of": 2, "now": 0, "left": [], "guarded": [], "changes": []}
```

| Part | Meaning |
|---|---|
| `to` | The target: `"all"`, a list of tags (devices that have all of them), the ID of a device |
| `set` | What to say. `null` takes that part back. `every` is the seconds between messages |
| `keep` | With `true`, what was said to a narrower target stays |
| `of` in the answer | The number of devices meant |
| `now` in the answer | Of these, **those with an open line right now, which it reached on the spot** |
| `guarded` in the answer | Names left out because of the mark "Only by hand" |

- `now` at 0 is not a failure. A device that visits gets it when it next comes.
- **It is 200 even if nobody is meant.** Then `of` is 0. This is where you find a mistyped tag.
- To take it back, `POST /desired/unsay` with `{"to": …, "key": "fan"}`.

### Commands

```text
POST /commands
{"to": "d…", "name": "open", "args": {"sec": 5}, "ttl": 60}

200
{"id": 1, "of": 1, "now": 0, "left": [], "guarded": []}
```

- `ttl` is the time limit in seconds. 60 if left out. **After it, the device does not do it.** Moving late can be worse than not moving.
- It is for **the devices that are there at that moment.** Devices that join later do not get it.
- Remember the `id`. You need it to read the result.

## 5. Keep "said" and "done" apart

200 means that the Worker has it. Whether the device became so, you read separately.

```text
 POST /desired  ──→ 200 (said)
        │
        ▼
 GET /progress?to=["fan"]         ←─ again and again, with time in between
   {"of": 2, "same": 1, "not": [{"id": "d…", "name": "fan B", "online": false}]}
        │
        ├─ same = of               → it is so
        ├─ in not, online: true    → it arrived, but is not so yet. Or the device refused
        └─ in not, online: false   → the device does not come. Waiting does not change it soon
```

A Command is read by its number.

```json
{ "id": 1, "name": "open", "expires": 1798210877.445,
  "devices": [ {"id": "d…", "name": "fan A", "done": 1798210817.539, "result": {"opened": 5}} ] }
```

If `done` is still `null` after `expires`, it was not done.

On a screen, show three things apart: **said** (at once), **arrived and so** (later), **does not come** (`online: false`). People should be able to tell "I pressed and nothing happened" from "it is waiting".

- When you give a list of tags to `to`, make it JSON and encode it for a URL (`encodeURIComponent('["fan"]')`).
- Look as often as `every` of the device says (it is in the list). Looking every second at a device that comes every 60 changes nothing.
- When you move something with the key of an app, Workflows leave that device alone for 15 minutes (as after a person). **If your program keeps moving it, the Workflow keeps giving way.** Write what goes by a rule as a Workflow.

## 6. How often to read, and what it uses

One call uses this much in the user's account.

| What | For each call |
|---|---|
| Requests at the entrance (Worker) | 1 |
| Requests to the place (Durable Object) | 1 |
| Rows written | 1 (to count the number a day of that key. Even reading writes) |
| Rows read | As many as you read |

Even a `GET` that only reads writes one row. **How often you read goes straight onto the allowance for rows written.**

| How often you read | A day | Against the limit if you set none (1,000) |
|---|---|---|
| Every 10 seconds | 8,640 | Beyond. 429 after 2 hours 47 minutes |
| Every minute | 1,440 | Beyond |
| Every 2 minutes | 720 | It fits |
| Every 5 minutes | 288 | It fits |
| Only when opened or pressed | A few dozen | It fits |

- **Let a page read only while it is visible.** Do not keep reading in a background tab (`document.visibilityState`).
- Read all a screen needs at once. One `/devices` returns the State of all devices. Do not call for each device.
- If 10 people open the same page, it is 10 times as much. With separate keys, it is still one allowance for the account.
- Before you raise the limit, look at how often you read. Values do not change more often than the device sends.
- After a 429, **that key can do nothing** for `retry` seconds (not even move things). Use separate keys for moving and for reading all the time.
- If you want to know of a change at once, do not read more often. Have `call` in a Workflow call you when it happens (chapter 9).
- 【On trial】 **A road that stays connected and says only what changed** has also been built and run. Open `wss://<address>/<key>/live`, and one message comes for each value that arrives (`{"device", "dataset", "name", "t", "v"}`) and for each change of State or connection (`{"device", "state"}`, `{"device", "online"}`).
  - It uses 1 request at the entrance and 1 at the place when connecting. While you listen, nothing more.
  - What happened before you connected, or while you were cut off, does not come. **Once connected, first read once.** Then correct it with what arrives.
  - Notices, requests, and who did what do not come. If the key is replaced, the line is cut with 4001. Up to 20 lines for one place.
  - A line can die without a word. Send the text `ping` every 50 seconds. If no `pong` comes back, connect again. Cloudflare answers it without waking the place, so it is not counted.
  - If the line is down when the key is replaced, the 4001 does not reach you. If the line does not open, read `https://<address>/<key>/devices` once. With 404, the key no longer works. Do not keep connecting.
  - A part that does all this was built for JavaScript (`clients/js/listen.js`) and Python (`Listener` in `hubship.py`). `onAll` gets everything when connected, `onChange` gets the changes after that.

```js
new Listener('wss://<address>/<key>')
  .onAll((devices) => { /* Replace everything. Comes after each new connection */ })
  .onChange((m) => { /* Correct one */ })
  .onEnd(() => { /* The key no longer works. It does not connect again */ })
  .start();
```


## 7. Where to keep the key

The key of an app is made on the assumption that **someone will take it out.** That is why it can do little (that place only, look or use, a number a day).

| What you write | Where the key goes | Which key |
|---|---|---|
| A page anyone can open | In the page (everyone who looks at it has it) | "Look". A small number a day |
| A page only you open | Typed in when you open it, and remembered by the browser (`localStorage`). Not in the file of the page | Whichever you need |
| An app on a phone | Where the device keeps keys (Keychain, Keystore). Not inside the app | Whichever you need |
| A script on a server | An environment variable, or where Secrets are kept | Whichever you need |
| A public repository | **Do not put it there** | |

- The key is in the URL. **Wherever a URL stays, the key stays** (logs, the history of the browser, screenshots, services that collect errors). Remove the URL before you hand errors to an outside tool.
- Links from your page to other sites need `rel="noreferrer"`.
- Use a separate key for each purpose. If one leaks, you remove only that.
- If it leaks, make that key anew on the screen. The old one stops working at once.

## 8. Writing a program that connects an AI

Only a key made for an AI speaks MCP. With an ordinary key of an app, it is 404.

```text
POST https://<address>/<key>/mcp
```

| What | |
|---|---|
| Form | JSON-RPC 2.0. **One question for each `POST`.** The answer is the answer to that `POST` |
| Continuing | None. It remembers nothing between two questions. `GET` gives 405 (it sends nothing by itself) |
| Body | Up to 64,000 characters |
| Dialects | It understands both: the new one (each question says its version) and the earlier one (begins with `initialize`) |
| Headers of the new one | `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`. If they contradict the body, 400 (`-32020`) |
| Number | Each question counts as one of the number a day of that key |

There are five tools.

| Tool | What it does | With a key for "look" | With a key for "use" |
|---|---|---|---|
| `look` | Reads. Give the path in `path` (it can also read Workflows, Events, notices and requests) | Yes | Yes |
| `set` | Desired state | Becomes a request | At once |
| `command` | Command | Becomes a request | At once |
| `try_workflow` | Tries the settings of a Workflow on past values. Changes nothing | Yes | Yes |
| `propose` | Puts changes to Workflows, Boards, names of devices and so on before a person | A request | A request |

- The answer is one text in `content` (JSON as text). Beyond 60,000 characters it comes back with `isError`, saying to ask for one device at a time or a shorter span.
- **When it became a request, the answer is `{"asked": 1, "note": "Not done yet. …"}`.** Do not let the AI say that it is done. In your program, too, show "waiting for a person's answer" when there is `asked`.
- `set`, `command` and `propose` need `why` (a reason in one sentence, shown to the person).
- Up to 20 requests can wait. They end after 7 days. Read the answer in `asks` of `look`.
- The names and State of devices are **text from outside.** They may hold what looks like instructions to an AI. Do not build it so that the answer of a tool is taken as the next instruction.

## 9. Writing the side that a Workflow calls

HubShip calls your service, with the Step `call` of a Workflow.

### What arrives

| Part | |
|---|---|
| Host | Only those the owner allowed on the screen. Only `https` |
| Method | `POST` (or `GET`, `PUT`, `DELETE`, `PATCH` if so written) |
| Headers | Those written in the Workflow (up to 10). `Content-Type: application/json`. **`Idempotency-Key`** |
| Body | The JSON written in the Workflow. Up to 4,000 characters. `{{value}}` and so on have been filled in |
| How long it waits | 10 seconds. Beyond that, it counts as failed |
| Redirects (300s) | Not followed. It ends there |

### What comes next depends on your answer

| Answer | What HubShip does |
|---|---|
| 200s | Done. With `keep`, it takes the parts named there (up to 10) out of the JSON of the answer. It reads only the first 200,000 bytes |
| 500s, 429, 408, no answer | Tries again later |
| Anything else (400, 401, 404, 300s and so on) | Ends there. It does not try again |

### What to keep to

1. **Let in only that Workflow.** Store a long random text as a Secret and receive it in a header (`Authorization: Bearer {{secret.…}}`). If it differs, 401. Do not let in someone who only knows the address.
2. **Handle the same `Idempotency-Key` only once.** If the answer is lost on the way, the call arrives again with the same mark. Remember the marks for a while, and answer the second time as you did the first.
3. **Answer within 10 seconds.** For long work, answer only that you received it, and do it afterwards. Write the result back with the key of an app, or start a Workflow from outside (chapter 10).
4. **Return a 500 only when you want it tried again.** If you return 500 for bad input, the same comes again.
5. Keep the answer small. A Workflow uses only the parts written in `keep`.

A sample is in `samples/called/` of the repository (written as a Cloudflare Worker. It keeps to the first three).

## 10. Writing the side that starts a Workflow

An outside program starts a Workflow. It talks to the address with the key of that Workflow.

```text
POST https://<address>/<key of the Workflow>
{"id": "order-1001", "sender": {"login": "mt"}}

200
{"ok": true}
```

| What | |
|---|---|
| Method | Only `POST` |
| Body | Up to 64,000 characters. It accepts what is not JSON, too (then the content cannot be used) |
| Parts taken out | Up to 10, written in `take` of the Workflow (`{"who": "sender.login"}`) |
| The same twice | If `id` in the body is the same, **it starts once** |
| Number a day | 500 for one Workflow |

> **If the key is right, `{"ok": true}` always comes back.** Even if the signature is wrong, the Workflow is switched off, or the number a day is used up, the answer is the same, so that nobody can find out from outside how things are. **The sender must not read 200 as "the Workflow ran".** Whether it ran is in the runs on the screen. That a signature was wrong, or the number was exceeded, stays among the Events, once a day.

### Signing it

So that nobody can start it even if the address leaks, sign the body with a Secret both sides know.

```js
// The sender (Node.js). Sign the body itself with HMAC-SHA256
import { createHmac } from 'node:crypto';
const body = JSON.stringify({ id: 'order-1001', sender: { login: 'mt' } });
const mark = createHmac('sha256', process.env.HOOK_SECRET).update(body).digest('hex');
await fetch(process.env.HOOK_URL, { method: 'POST', body, headers: { 'X-Signature': `sha256=${mark}` } });
```

```json
{ "when": { "hook": true, "take": {"who": "sender.login"},
            "signed": { "secret": "hook_secret", "header": "X-Signature", "prefix": "sha256=", "as": "hex" } } }
```

- **The body you sign and the body you send must be the same characters.** Do not build the JSON again after signing.
- Three fixed forms that also sign the time can be used (`"by": "stripe"`, `"slack"`, `"standard"`). If the time is more than 5 minutes off, it is not accepted. A message someone overheard has no effect when played back later.
- If you write your own, follow `"by": "standard"` (three headers: `webhook-id`, `webhook-timestamp`, `webhook-signature`). You get the time and the recognition of repeats along with it.

## 11. Writing it so that changes do not break it

| What to do | Why |
|---|---|
| Skip parts you do not know | Parts may be added to the answers |
| Take missing parts and `null` as normal | For a device that never came, `state` and `seen` are `null` |
| Read nothing out of an ID | Apart from the first letter, it is random |
| Do not tell cases apart by the text of `error` | The text changes. Use the status |
| Read times as seconds, and allow decimals | `seen` has decimals |
| Decide between `points` and `hours` by looking at the answer | It depends on the time span |
| Do not crash on an answer that is not JSON | When refused earlier, HTML or plain text comes back |
| Do not write the address into the program. Make it a setting | It differs for each user, and changes when they move |
| Put names and State into a page as text (not as HTML) | They hold what the device said, as it is |

## 12. How to test it

The repository has a tool that sets up something to talk to on your computer.

```sh
node test/stage.mjs local
# → {"ready":true,"http":"http://127.0.0.1:8895","ws":"ws://127.0.0.1:8895"}
```

It is signed in as the owner. Give it one JSON object for each line, and it does what the owner can do on the screen.

```text
← {"path":"namespaces","body":{"name":"Home"}}                         Make a place → {"id":"n…"}
← {"path":"namespaces/<place>/devices","body":{"name":"fan A","tags":["fan"]}}   Add a device → {"id","key"}
← {"path":"namespaces/<place>/apps","body":{"name":"trial","can":"use","perDay":50}}  A key for an app → {"id","key"}
```

`curl` is enough to play the device (`curl -X POST http://127.0.0.1:8895/<key of the device> -d '{"state":{"fan":"off"},"now":{"temp":21.5}}'`).

| Try this | Look at |
|---|---|
| `POST /desired` with a key for "look" | It passes the 403 on to a person and does not try again |
| Change one letter of the key | It does not crash on a 404 that is not JSON |
| Set `perDay` to 3 and call 4 times | It reads `retry` of the 429 and waits |
| Move a device that has not come | It shows "said" and "does not come" apart |
| The device sends `{"state":{"fan":"on"}}` | `same` in `progress` grows |
| The device answers a Command with `{"done":[{"id":1,"ok":true}]}` | `done` in `commands/1` has a time |
| Read values for more than 72 hours | It can draw them even though `hours` comes back |
| Say something to nobody (a mistyped tag) | It shows `of: 0` as a mistake |
| Put `<b>` into the name of a device | The page shows it as plain text |

The forms of the answers on this page were checked by running these with this tool. How often, and after how long, HubShip tries again when it calls you (chapter 9) was not checked by running it.

## 13. Checklist

- [ ] The address and the key are not written into the program
- [ ] The key has only the rights it needs ("look" first). There is a separate one for each purpose
- [ ] No key is in a public place. URLs do not go to logs or tools that collect errors
- [ ] It does not try again after 400 or 403. After 429, it waits `retry` seconds
- [ ] It does not crash on either kind of 404, or on an answer that is not JSON
- [ ] It shows "said" and "done" apart, and recognises a device that does not come
- [ ] It does not read more often than `every` of the device. A page that is not visible does not read
- [ ] You counted the calls a day. They fit into the limit of the key and the allowance of the account
- [ ] It skips parts it does not know. It does not crash on `null`
- [ ] It does not treat text from devices as HTML, or as instructions to an AI
- [ ] Being called: it checks the shared secret. The same `Idempotency-Key` counts once. It answers within 10 seconds
- [ ] Starting: it adds an `id`. It signs. It does not read 200 as "it ran"
