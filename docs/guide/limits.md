# What it cannot do, and its limits (draft)

HubShip has three kinds of limits: fixed upper limits, Cloudflare's free allowance, and what it does not do on purpose. This page shows how you notice each one, and what to do instead.

- **For people who use it.** Open it when you need it.
- See also: [Money and the free allowance](costs.md), [When things go wrong](pitfalls.md)
- The numbers are those of the [draft of the specification](../spec.md). They are provisional and may change.

On this page

- [1. Three kinds of limits](#1-three-kinds-of-limits)
- [2. Fixed upper limits](#2-fixed-upper-limits)
- [3. How long things stay](#3-how-long-things-stay)
- [4. Cloudflare's free allowance](#4-cloudflares-free-allowance)
- [5. Limits that come from how it is built](#5-limits-that-come-from-how-it-is-built)
- [6. What it does not do on purpose](#6-what-it-does-not-do-on-purpose)
- [7. How you notice a limit](#7-how-you-notice-a-limit)
- [8. What it suits, and what it does not](#8-what-it-suits-and-what-it-does-not)

## 1. Three kinds of limits

| Kind | For example | Can it be changed? |
|---|---|---|
| **Fixed upper limits** | 500 devices in one place | Not by the user. If you need more, make another place |
| **Cloudflare's free allowance** | 100,000 a day | It grows with the paid plan |
| **Not done on purpose** | Workflows across places | No. There is a reason |

## 2. Fixed upper limits

### Places and devices

| What | Limit | If you need more |
|---|---|---|
| Places | 50 | Use another Cloudflare account |
| Devices in one place | 500 | Make another place |
| Tags of a device | 20 | — |
| Tags in a target | 5 | — |
| Datasets in one place | 1,000 | Put several devices into one |
| Time limit of a joining key | 30 days | Make a new one |
| Devices behind one relay | 50 | Add a relay |

### Messages

| What | Limit | What happens |
|---|---|---|
| One message of a device | 16,000 characters | It is cut off (code 1009). Split it |
| Value names in one message | 16 | The 17th and later do not go in |
| The name of a value | 24 characters, beginning with a small letter | It does not go in |
| Events in one message | 20 | Send the rest in the next |
| All of State | 4,000 characters | It does not go in. Do not put long texts into State |
| How fast it may talk | 100 messages in 10 seconds | It is cut off (code 4008). With POST, 429 |
| The time it may be silent | 30 seconds to 30 days | — |
| How exact values are | 7 digits (12 【on trial】; with the Arduino library only if you choose the store for long numbers) | The last digits are rounded |

### Moving things

| What | Limit |
|---|---|
| Time limit of a Command | 60 seconds at first. Up to 7 days |
| Files you can put there | 50 in one place, 4 MB each |
| Files a device hands in | 300 KB. For each name, the last 10 |
| Boards, keys of apps | 50 of each in one place |
| Requests a day with the key of an app | 1,000 at first (can be changed) |

### Workflows

| What | Limit |
|---|---|
| Workflows in one place | 200 |
| Steps | 30. Branches inside branches, 3 levels |
| Waiting (`wait`) | Up to 7 days. It always needs a time limit |
| Calls from outside | 500 a day. 64,000 characters each |
| Workflows starting Workflows | 5 deep |
| Trying another service again | 3 times |
| Trying it on the past | The last week |
| Requests from an AI | 20 waiting for an answer. They end after 7 days |

## 3. How long things stay

| What | How long | Can it be changed? |
|---|---|---|
| Single values | 90 days | For each Dataset. Also "for good" |
| The summary of each hour | For good | — |
| Events | 90 days | — |
| Notices | The last 200 | — |
| Runs of a Workflow | The last 50 | — |
| Commands and results | 30 days after the time limit | — |
| Going back to an earlier moment | Up to 30 days | — |
| A registration URL (when a person is added) | Once, with a time limit | Make a new one |

## 4. Cloudflare's free allowance

| Part | A day | What happens |
|---|---|---|
| Requests at the entrance | 100,000 | Cloudflare refuses them earlier. The screen does not open either (it may take a while to stop: on a day when twice as many were sent, it had not stopped after 30 minutes) |
| Requests to the place | 100,000 | The place cannot wake up |
| Rows written | 100,000 | The same |
| Rows read | 5,000,000 | The same |
| Storage (not per day) | 5 GB in total | Nothing more can be written |

It comes back at 00:00 UTC. More in [Money and the free allowance](costs.md).

## 5. Limits that come from how it is built

| What it cannot do | Reason | Instead |
|---|---|---|
| **Call a device from HubShip** | A device cannot be called from outside. It is always the device that begins to talk | Let it stay connected. Instructions arrive at once over that line |
| **Talk MQTT** | A Cloudflare Worker has no way to accept MQTT | WebSocket or HTTPS. For equipment that talks only MQTT, use a relay |
| **HTTP without encryption** | The key is in the address | Put microcontrollers that cannot encrypt behind a relay |
| **Keep storing values finer than one second** | The limit on how fast it may talk, and the free allowance | Summarise on the device (mean, highest). Hand in fine waveforms as a file |
| **Large files** (videos, programs of tens of MB) | The storage is meant for small files | Keep them elsewhere, and tell the address by State |
| **Notices by e-mail** | The free standard has no way to send e-mail | Notices in the browser. For e-mail, add a domain of your own. For Slack and others, `call` in a Workflow |
| **Keep running after the allowance is used up** | The free plan stops | What is dangerous unless it stops is judged inside the device |
| **Look at a record of every message** | That alone would use up the rows written | Events and runs. "Send in its place" |
| **Watch video live** | It is made for values and instructions, not for video | Use another system, and put its address into State |

## 6. What it does not do on purpose

| What | Why |
|---|---|
| **Workflows or summaries across places** | People are invited to a place, and it is removed as a whole. Reaching across would tell people about places they were not shown |
| **Passwords, sign-in by e-mail** | It keeps nothing that can leak or be forgotten. Passkeys only |
| **Showing a key again** | It has only a mark to check it by. There is nothing to show |
| **Waiting without a time limit** | Runs that wait for what never comes would pile up |
| **Commands without a time limit** | Days later, a valve would suddenly open |
| **A new key for a device that already has one (with a joining key)** | Saying a name would be enough to become that device |
| **A Worker that rewrites itself** | If someone took it over, they could rewrite everything. Whoever installed it puts in new versions |
| **Pages that load files from elsewhere** | If that other place is broken into, the screen can be changed |
| **An operated service** | It should not be possible that everybody stops because one party does |

## 7. How you notice a limit

| What you see | Which limit |
|---|---|
| The answer to a device is 429, or the line is cut with 4008 | How fast it may talk |
| The line is cut with 1009 | The size of one message |
| The answer to a device is 503, or an error page of Cloudflare | Today's free allowance |
| The answer to the key of an app is 429 | The requests a day of that key |
| You cannot save on the screen | The number of Steps, a `wait` without a time limit, a Workflow that moves only what has the mark |
| Values do not go in | The rules for names, something that is not a number, the 17th name and later |
| Old graphs are coarse | The days for single values are over. Only the summary is left |
| Admins get a notice | The estimate, one place, or the storage is at 80% |

## 8. What it suits, and what it does not

| Suits | Does not suit |
|---|---|
| A few to several hundred devices at home, in a field, a shop, a small factory | Tens of thousands |
| Values every few minutes to hours | Values every millisecond, waveforms, video |
| "Run the fan when it is hot", "tell me when it is silent" | Leaving control to HubShip alone where people or things would be harmed if it stopped |
| Use by yourself, your family, your friends | Thousands of customers signing in |
| Looking after it yourself | Wanting someone to guarantee that it runs |
