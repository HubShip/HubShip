# Money and the free allowance (draft)

You pay nothing for HubShip. It runs in your own Cloudflare account, so **if anything costs money, you pay it to Cloudflare.** How far does the free allowance take you? What uses it up? What happens then? And what changes if you pay?

- **For people who use it.** The steps are in chapter 10 "What to do with the records" of [From beginning to end](tour.md).
- The page before: [Making it hard to break](reliable.md)
- What is counted inside Cloudflare, and how, is in chapter 7 of [How it works behind the scenes](how-it-works.md).
- The numbers were checked in Cloudflare's own documents on December 25, 2026. They may change.

On this page

- [1. What costs money](#1-what-costs-money)
- [2. The free allowance has four parts](#2-the-free-allowance-has-four-parts)
- [3. What uses which part](#3-what-uses-which-part)
- [4. About how many devices](#4-about-how-many-devices)
- [5. When it goes down faster than you think](#5-when-it-goes-down-faster-than-you-think)
- [6. Looking at it in the Console](#6-looking-at-it-in-the-console)
- [7. When it is used up](#7-when-it-is-used-up)
- [8. What to cut first](#8-what-to-cut-first)
- [9. What changes if you pay](#9-what-changes-if-you-pay)
- [10. Registering and effort are costs, too](#10-registering-and-effort-are-costs-too)
- [11. What to decide](#11-what-to-decide)

## 1. What costs money

| What | Money |
|---|---|
| HubShip itself | None |
| A Cloudflare account | Free to make. **On the free plan there are no bills.** If you go beyond the allowance, nothing is charged; it just stops |
| Cloudflare's paid plan | From 5 dollars a month. Only if you choose it |
| Devices, electricity, your internet line | You provide them |
| What you add (a domain of your own, outside services) | It depends (chapter 10) |

With many services, the monthly price depends on the number of devices or messages. With HubShip, **within the daily allowance it is 0, for any number of devices and for as long as you like.** In return, you watch the allowance yourself.

## 2. The free allowance has four parts

The daily allowance comes back at **00:00 UTC.**

| Part | A day | What uses it |
|---|---|---|
| **Requests at the entrance** | 100,000 | Working in the Console. Each message of a device that reports periodically (now and then). Making a connection. Calls from outside. **Floods with a wrong URL or key count, too** |
| **Requests to the Workspace** | 100,000 | For messages over a persistent connection (one that stays open), **1 for 20 messages.** Each message of a device that reports periodically. The clock of Automations |
| **Rows written** | 100,000 | Values written together (every hour). Events. The runs of Automations. Changes to settings. **Usually this one runs out first** |
| **Rows read** | 5,000,000 | Opening a graph. Opening a list. Exporting |

Besides these there is storage (5 GB in total). It is not per day; it fills up over time.

There are also limits on how long one computation may take (10 milliseconds on the free plan) and on the time a Workspace is awake (13,000 GB-seconds a day on the free plan). A Workspace sleeps while it waits, so by our estimate ordinary use does not reach these before the four above.

## 3. What uses which part

| What happens | Entrance | Workspace | Rows written |
|---|---|---|---|
| A device that stays connected reports once | 0 | 1/20 | Almost 0 (together, every hour: for one device, 4 rows an hour with one field, 6 with two; the row of a new hour counts as 2) |
| A device that reports periodically sends once | 1 | 1 | About the number of fields plus 1 |
| A device sends one Event | (as above) | (as above) | 1–2 |
| A device changes its reported state | (as above) | (as above) | 1 |
| An Automation starts once | 0 | If it waits, 1 or more for the clock | About the number of actions (the run) |
| Opening the Console | A few | A few | 0 |
| Leaving the Console open | 0 (it listens over a line) | A little | 0 |
| Changing the time span on the Dashboard | 0 (it listens over a line) | A little | 0 (it uses rows read) |
| A request with a wrong URL or key | 1 | **0** (refused without waking the Workspace) | 0 |

What this tells you:

- **A device that stays connected is cheap.** Even if it reports more often, the rows written hardly grow.
- **With a device that reports periodically, each message counts in full.**
- Leaving the Console open uses almost nothing.

## 4. About how many devices

For devices that send two values. (The numbers for one device were measured: 300 devices that stayed connected and 30 that reported periodically ran for a little over an hour on a free account. The guides are worked out from them.)

| Kind | One device uses, a day | About how many fit |
|---|---|---|
| Persistent connection (stays connected) | 72 requests to the Workspace, 144 rows written | About 600 (rows written run out first). One Workspace takes up to 500 devices |
| Periodic reporting, every 10 minutes, sending together | 144 at the entrance, 144 to the Workspace, about 430 rows written | About 200 (rows written) |
| Periodic reporting, every minute | 1,440 at the entrance, 1,440 to the Workspace, about 4,300 rows written | About 20 (rows written) |

Events, Automations and work in the Console come on top. **Use half of these numbers,** and you will not be in trouble.

![About how many devices with two values fit in the free allowance: about 600 that stay connected, about 200 that send together every 10 minutes, about 20 that send every minute](img/fig-free-count.svg)

One value a minute from 30 devices takes about 95 MB of storage a year (an estimate). 5 GB does not fill up soon. If you keep raw data "for good" and have many devices, you reach it after a few years.

## 5. When it goes down faster than you think

| What | What happens | How to prevent it |
|---|---|---|
| **A device that tries again at once when it fails** | While it is refused, it sends many times a second. The allowance at the entrance is gone in a few hours | Wait longer each time. Wait for the seconds it is told ([Making it hard to break](reliable.md)) |
| A device that reports periodically, every few seconds | Tens of thousands a day from one device | Let it stay connected. Send together |
| A value that is "sent when it changes" wavers | Many messages a second | On the device, do not send small changes. Send a mean |
| Events are used instead of values | Each one writes rows | Send numbers that keep changing as values |
| The same Device URL is in two devices | They cut each other off and keep connecting again | One Device URL for one device |
| Automations form a circle | It stops after 5, but it is 5 for each trigger | Chapter 9 of [Building Automations](workflow.md) |
| The Device URL of a device got out | A stranger floods it | Regenerate the Device URL. A wrong URL counts only at the entrance |
| Your own program reads again and again | It stops at the daily limit of the API key (1,000 at first) | Listen over a line. Ask less often |

## 6. Looking at it in the Console

"Settings" in the Console (only for admins, when authentication is on) shows three things.

| What | Meaning |
|---|---|
| **The estimate** | If the settings stay as they are (devices, reporting interval, Automations), what percentage of the allowance a day uses |
| **Used today and yesterday** | What HubShip counted itself, for each Workspace |
| **The devices that use the most** | Finds a device that sends too much |

Notifications come as well (only to admins, each said once).

- The estimate went above 80%.
- One Workspace alone has already used 80% of today's allowance.
- The storage is 80% full.

What HubShip counts does not match Cloudflare's numbers exactly (other things in the same account are not included). The correct numbers are on Cloudflare's own pages.

## 7. When it is used up

**It stops until the allowance comes back (00:00 UTC).** You are not charged.

![When the allowance is used up, values are not received and Automations stop. The device holds on to its values and sends them again when the allowance comes back at 00:00 UTC](img/fig-limits.svg)

| Used up | What happens |
|---|---|
| The entrance | Cloudflare refuses without running HubShip. The Console does not open either |
| Requests to the Workspace, rows written, rows read | The Workspace cannot wake up. It receives no values, and no Automation runs |

- When refused, a device waits and tries again. **The device holds on to its values.** When the allowance is back, what is still in its store fills the gap. What did not fit into the store is lost.
- Automations do not run in that time. **No notifications come either.** Do not leave what is dangerous unless it stops to an Automation alone.
- When it is used up, Cloudflare sends an e-mail to the Cloudflare account owner.
- Other Workers in the same account use the same allowance.

## 8. What to cut first

What helps most comes first.

1. **Correct the devices that send too much** ("the devices that use the most" in the Console). Usually one or two use most of it.
2. **Let devices with mains power stay connected.**
3. **Let devices that report periodically send together.** Measure every minute, send every 10.
4. **Make the reporting interval longer.** You can change it for a whole tag in the Console.
5. **Send fewer Events.** Stop sending an Event with every measurement.
6. **Shorten the retention** (when storage is what runs out).
7. If that is still not enough, pay (chapter 9) or use another Cloudflare account.

## 9. What changes if you pay

With Cloudflare's paid plan (from 5 dollars a month), **the daily allowance becomes a monthly one, and larger.** HubShip stays the same. **After you upgrade, deploy it again once.** The limit on how long one computation may take is set by the plan you had when the version was uploaded. A version from before the upgrade keeps the free limit of 10 milliseconds ([Cloudflare's documentation](https://developers.cloudflare.com/workers/platform/limits/)).

| Part | Free | Paid (included in 5 dollars a month) | Beyond that |
|---|---|---|---|
| Entrance | 100,000 a day | 10 million a month | 0.30 dollars per million |
| Requests to the Workspace | 100,000 a day | 1 million a month | 0.15 dollars per million |
| Rows written | 100,000 a day | 50 million a month | 1.00 dollar per million |
| Rows read | 5 million a day | 25 billion a month | 0.001 dollars per million |
| Storage | 5 GB | 5 GB | 0.20 dollars per GB a month |
| Time computing | 10 milliseconds at a time | 30 million milliseconds a month | 0.02 dollars per million milliseconds |
| Time a Workspace is awake | 13,000 GB-seconds a day | 400,000 GB-seconds a month | 12.50 dollars per million GB-seconds |

An example (an estimate): 300 devices stay connected and report every minute.

- Requests to the Workspace: 21,600 a day, 650,000 a month. Included.
- Rows written: about 43,000 a day, 1.3 million a month. Included.
- **It stays at 5 dollars a month.**

Once you pay, **you are billed for what you use.** A device running wild or a flood can make the bill larger.

### If you pay, "it stops" turns into "it is billed"

On the free plan, it stops when the allowance is used up. **It goes no further, and there is no bill.** The free allowance is also a ceiling. If you pay, that ceiling is gone.

| | Free | Paid |
|---|---|---|
| When you are flooded | The allowance at the entrance (100,000 a day) runs out, and it stops until 00:00 UTC (that is the documented rule. It takes a while to stop: on [the day it was tried](../research/check-35-headed-on-account.ja.md) (Japanese), sending twice as many did not stop it for 30 minutes. In that time there is no bill either) | It does not stop. Every request that arrives is billed |
| **Requests refused with "not there"** | Use the allowance | **Are billed.** For a wrong URL or key and for an unknown path alike, the Worker runs once to refuse. Each run counts |
| The worst case | You cannot use it that day | A large bill |

This really happened (written by the owner of a site built on Cloudflare Workers, in December 2026. It was not HubShip).

- In 5 minutes, about 700 million requests came from about 1.9 million different addresses. Almost all asked for **random paths that did not exist.**
- Each address sent about one a second. **A rule that limits the number for each address does not stop that.**
- Cloudflare stopped about half of it earlier. The remaining 369 million or so reached the Worker. The Worker answered "not there" to all of them.
- **The bill was about 110 dollars,** just as 0.30 dollars per million works out.
- **A spending limit of 5 dollars had been set.** It took effect and stopped the Worker about 12 minutes after the wave began (7 minutes after it ended). By then it was already 110 dollars, **22 times the limit.**
- The owner estimated that at the same strength and without a limit, it would have been about 1,250 dollars for an hour and about 30,000 dollars for a day.
- The data inside was safe. Only 134 requests in the 15 minutes around it tried to write. The aim was not to steal but to make it run.
- The owner asked Cloudflare to cancel the bill. What came of it is not written.

Cloudflare's spending limit (a trial feature since November 2026) **does not take effect at once.** Cloudflare's documents say so, too.

- It takes time to collect the usage and to stop. What happens in between is billed. **It is "not a guarantee of a maximum bill".**
- It is still worth having. In the case above it stopped after 12 minutes. If the wave had gone on for an hour, it would have been about 1,250 dollars without the limit, and with it only what came in the 12 minutes until it stopped (about 260 dollars at the same strength). **Think of it as cutting off how long it lasts, not how much it costs.**
- There is one limit for the account (set separately for Workers and Durable Objects). When it takes effect, all Workers in the account stop.
- You can also set it to only tell you, without stopping.
- While the limit holds things stopped, the answer is error 1103. Requests refused by the limit are not billed.

So if you pay, decide beforehand.

| What you can do | What it helps against | What it does not help against |
|---|---|---|
| Stay on the free plan | There is no bill | It stops on the day you are flooded. The number of devices and the reporting interval are limited |
| Set a spending limit | Growth that goes on for long (a device running wild, a flood for hours) | A large wave of a few minutes. What comes until it stops is billed |
| Do not spread the URL of the Worker | You are rarely a target at all. The URL of the HubShip Worker is not a page to show to people | After it has leaked |
| Use a domain of your own and stop it earlier | What is refused before it reaches the Worker does not run the Worker | You need a domain (a yearly price, and effort). You write the rules yourself. 【Not yet run】 |
| Refuse random paths without running the Worker | Possible with the free URL. As a mechanism of Cloudflare, it was checked and works | 【In HubShip it was run on trial, on an account and from a repository connected to Cloudflare ([check 39](../research/check-39-base-path-at-deploy.ja.md), Japanese). It is not yet in what is handed out】. It changes the form of the URL. It does not help against someone who knows the random beginning of the URL |

- **Limiting the number inside HubShip does not make the bill smaller,** because the Worker runs to do the limiting. The owner in the case above also limited inside the Worker.
- HubShip refuses requests with a wrong URL or key without waking the Workspace inside. So a flood raises only the number at the entrance (not the requests to the Workspace, not the rows written). Still, the number at the entrance is billed.
- Set up the billing e-mails and the spending limit, **knowing that they take time to work.**
- The owner in the case above later rebuilt the site to answer for unknown paths without running the Worker. Whether that also works at the free URL was checked with a small Worker. It does ([check 31](../research/check-31-assets-in-front.ja.md), Japanese). It was run on trial in HubShip, too ([check 39](../research/check-39-base-path-at-deploy.ja.md), Japanese). Whether it goes in is not decided.

## 10. Registering and effort are costs, too

The core of HubShip works with "make an account and deploy it". What you add costs effort besides money.

| What you want to add | What it takes |
|---|---|
| Notifications by e-mail | A domain of your own (a yearly price), placed at Cloudflare |
| Notifications to Slack or LINE | Registering with that service. Often free |
| A URL with your own name, rules that stop requests earlier | A domain of your own |
| Large files | Cloudflare's R2 (free up to 10 GB a month. You must register a way to pay) |
| Sending something outside at a set time | Registering with the receiving service |

Even with a free service, one more registration is one more thing to look after.

## 11. What to decide

- [ ] Devices with mains power stay connected
- [ ] You chose the number of devices and the reporting interval at half of the guides
- [ ] You look at "Settings" in the Console before you add devices
- [ ] What is dangerous unless it stops, stops inside the device, even when the allowance is used up
- [ ] You decided for how many days to keep raw data
- [ ] If you pay: you set Cloudflare's billing e-mails and a spending limit, and you know that **the limit does not work at once**
- [ ] If you pay: you decided beforehand how much you could pay if you are flooded. If you cannot decide, stay on the free plan

Next: [Taking it out, stopping, moving](leaving.md)
