# What fits for free

HubShip itself has no fee. What runs it is your own Cloudflare account, so how much you can use is set by your Cloudflare plan. **HubShip sets no limit on the number of devices or the amount of data.**

The numbers were checked against the Cloudflare documents in December 2026, and can change. See [the pricing page of Workers](https://developers.cloudflare.com/workers/platform/pricing/) and [that of Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) for the latest.

## 1. What the free plan gives in a day

It starts again from 0 at midnight universal time (9 in the morning in Japan).

| What is counted | In a day | In HubShip |
|---|---|---|
| Visits to the entrance | 100,000 | A device sending, opening a page. Not those of people who do not know [the beginning of your URLs](security.md#1-strangers-see-nothing) |
| Times the inside ran | 100,000 | A device sending. Over an open line (WebSocket), 20 messages count as 1 |
| Rows written | 100,000 | **One sending is about one row** |
| Rows read | 5 million | Opening a graph of days you have not looked at yet, summing up. About 1,000 small records share a row |

How much can be kept has a limit of its own as well.

## 2. How many devices fit

A rough guide, simply calculated for devices that send one record at a time. Automations and looking at pages are not included.

| Sends every | One device writes in a day | Devices, roughly |
|---|---|---|
| 10 seconds | 8,640 rows | 11 |
| 1 minute | 1,440 rows | About 70 |
| 10 minutes | 144 rows | About 700 |

**Use about half of that**, and you are on the safe side. Send temperature and humidity in one record and it is one row. Send them separately and it doubles. The other way round, collect several records and [send them at once](protocol.md#3-add-the-time), and it is about one row however many there are.

## 3. When it is used up

**When the share of the day is gone, it stops until it starts again.** On the free plan, no bill comes afterwards.

- Values do not arrive, Automations do not run, and **notifications do not come either.**
- The library holds what it could not send in memory, with the time, and sends it when it can. What does not fit is lost.
- Make things that must not stop work on the board itself.

**How much was used is shown on the Cloudflare dashboard.** You can open it from "Settings", under "Space and usage". The free share is one amount for your whole account, other Workers included, so only Cloudflare knows the number. HubShip does not count.

## 4. When it suddenly rises

Usually one or two devices are the cause. Open the channel in "Data" and choose a device: you see how many records came from that one.

| What is happening | How to fix it |
|---|---|
| It sends again at once whenever it is refused | Make the pause longer and longer. With the library, it already is |
| It sends too often | Lengthen `interval` in the settings. No need to upload again |
| A value sent at every change trembles a little | Do not send small changes, or send an average |
| Two devices have the same identifier | They keep reconnecting. Give them different ones |
| Your own program reads again and again | Read less often, or [have it call you](app.md#5-have-it-call-you) |
| A lot comes from somewhere unknown | Renew the URL that leaked. If it goes on, [change the beginning of the URLs](install.md#8-2-change-the-beginning-of-the-urls) |

## 5. How to use less

What helps most comes first.

1. Send less often. From 1 minute to 5 minutes is a fifth.
2. Put what was measured together into one record.
3. Collect what nobody needs to see at once, and send it together, with its times. Ten at a time is a tenth.
4. Look at long periods through the summary by day.
5. Delete fine-grained values you no longer need, oldest first.

**How often you look does not matter.** The values of days you have looked at stay in the browser, so opening them again reads next to nothing. A page that is left open only gets the values that arrive. Values are read only for a period or a condition you use for the first time, and in another browser.

## 6. With a paid plan

The share of a day becomes a share of a month, and is much larger. HubShip stays the same. After upgrading, **deploy once more**: how long one calculation may take is fixed by the plan at the time you deployed.

**"It stops" turns into "it is billed".** This is the biggest difference.

- What people send who do not know a URL is not billed, because HubShip does not run. **What is sent to a URL that became known is billed.** Then [change the beginning of the URLs](install.md#8-2-change-the-beginning-of-the-urls).
- You can set a spending limit at Cloudflare, but **it takes a while to act.** When a lot comes in a short time, you can go over it.

If free is enough, staying free is the safest.

Besides the plan, only [a domain of your own](outside.md#2-have-a-domain-ready) costs money. It is needed for mail, and to open the console at your own domain.

## 7. What does not change with the plan

| What | Instead |
|---|---|
| Cloudflare limits how much one HubShip can keep and how many it can take in a second | Delete old ones. Place a second HubShip |
| It cannot be reached with MQTT | HTTP or WebSocket. For something that only speaks MQTT, put one device in between ([The protocol](protocol.md)) |
| It is not for video, or waveforms of hundreds of points a second | Sum them up on the board as an average or a maximum, then send |

---

See also: [Keep using it, or stop](operate.md) / [When something is wrong](pitfalls.md)
