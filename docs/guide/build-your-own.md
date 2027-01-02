# Building a service like this

This page holds the criteria and the fine points for people who want to build a new service like HubShip: **one that users deploy to their own Cloudflare account and go on using by themselves.** It is written for people who have built web services before.

- How it works is explained in [How it works behind the scenes](how-it-works.md), with comparisons for the parts and the flow of what happens.
- **It is written from Cloudflare's rules, and from how it ought to be built on them.**
- The numbers were checked in the official documents on December 25, 2026. "(measured)" was measured in the checks of this project. "(estimated)" was calculated.
- The example is a system that connects devices. The same criteria work for anything that is "for myself, and mostly waiting", such as notes, records, notifications or appointments.

## 1. First, see whether it suits

What sets Cloudflare apart is that it **can wait without using money or computing while it is not used.** The free allowance is generous with waiting and reading, and strict with writing and computing.

| Question | Suits | Does not suit |
|---|---|---|
| What does it do most of the time? | It waits (for the next value, the next time, a person) | It keeps computing |
| How does the other side communicate? | HTTP or WebSocket | Anything else (MQTT, raw TCP, UDP) |
| How often does it write a day? | Up to some tens of thousands | Many times a second, all the time |
| How heavy is one piece of work? | A few milliseconds | Working on pictures or videos, large statistics |
| Does it keep a connection open towards the outside? | No | Yes (a bot that is always on, a subscriber of an outside broker) |
| What if it stops? | A nuisance, but not dangerous | Dangerous |
| Who uses it? | One person, a family, a small organisation | Large numbers of unknown people |

**Criterion: if two or more in "does not suit" apply, do not put the core at Cloudflare.** If it is one, move just that part to a device at the user's side or to an outside service.

## 2. Decide on the "standard" first

For users, money is not the only cost. **One more registration is a cost. So is one thing to do in the Cloudflare dashboard.**

| Kind | What it takes from the user | For example |
|---|---|---|
| Standard | Make a free account and deploy once | Workers, Durable Objects (SQLite), static assets, the workers.dev URL, HTTP to the outside |
| Added inside Cloudflare | Effort once (no money, no new registration) | KV, D1, Queues, Workflows, another Worker, building (Workers Builds) |
| At Cloudflare, with registration or money | Registering a way to pay, or money | R2, a domain of your own, the paid plan, Access |
| Outside services | Registering with that service | Where notifications go, a place for Git, maps |
| Devices at the user's side | Putting something onto a device | A command line on a computer, an automation on a phone |

- **Criterion: everything at the core works with the standard alone.** Whatever is added benefits only those who add it, and does not change how it works for the others.
- The kinds are not in order of weight. With a service the user already has, there is no new registration. It may be lighter than a domain that costs money.
- The more parts are in the "standard", the more steps deploying takes. Durable Objects are written in the configuration and come into being when you deploy. KV, D1 and R2 are separate stores made in the account besides the Worker (some tools make them for you). **If you want "just deploy it", remember things in Durable Objects.**

## 3. Choosing where to remember

| Part | Choose it when | Do not when | Free allowance |
|---|---|---|---|
| **SQLite in Durable Objects** | You read and write one group in order. You deliver over open lines. You wake at set times | You add up across groups | 100,000 rows written and 5 million read a day, 5 GB in total |
| **[D1](https://developers.cloudflare.com/d1/platform/limits/)** | Tables that are mostly read. You want to look at them with SQL from outside. You want tools for exporting and restoring | You want the processing and the data in the same spot | 100,000 rows written and 5 million read a day. 500 MB each, up to 10 |
| **[KV](https://developers.cloudflare.com/kv/platform/limits/)** | Reading fast, worldwide, what hardly ever changes | It is rewritten often (1,000 a day; the same key once a second) | 100,000 reads and 1,000 writes a day, 1 GB |
| **[R2](https://developers.cloudflare.com/r2/pricing/)** | Many large files | You want "just deploy it" (you have to sign up for it) | 10 GB a month. Reading out is free |
| **[Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/)** | Many small numbers for a short time | You keep them for long (gone after 3 months). None may be lost (it samples when they come fast) | 100,000 points a day |
| **[Queues](https://developers.cloudflare.com/queues/platform/pricing/)** | Putting heavy work off | You need the order, and exactly once | 10,000 operations a day (about 3 for one message) |
| **[Workflows](https://developers.cloudflare.com/workflows/reference/limits/)** | Going on with a long procedure written as a program, even after a stop | It has to start at once. Users change the procedure in settings | 3,000 steps a day |

**There are three criteria.**

1. **Does whoever wrote it read it right away?** If so, Durable Objects. With KV, it takes a while until what was written is everywhere.
2. **Is what changes together in the same spot?** Devices, values and rules keep working with each other. In separate stores, each exchange is counted, and the order breaks, too.
3. **Does it add steps for the user?** (Chapter 2)

**Every part one by one, including those not used** (what it is, money and effort, what it makes possible, how it differs from the core parts, when to use which) is on a page of its own: [Adding parts of Cloudflare](cloudflare-parts.md). Besides stores, it covers parts that run (Cron Triggers, Queues, Workflows, Containers, Workers AI), entrance and protection (static assets, a domain of your own, Access, client certificates, Tunnel) and parts that notify people (e-mail).

The official [table for choosing](https://developers.cloudflare.com/workers/platform/storage-options/) describes Durable Objects as for connected, immediate use, and as ordered storage for each group, and D1 as for light use that is mostly reading.

## 4. Where to cut the Objects

There is one Durable Object for each name. **What you give one name to** almost decides both cost and speed.

| How to cut | Good | Bad |
|---|---|---|
| One Object for each thing (each device) | If one breaks, the others run. It does not reach the size limit | Each exchange between things is counted. Doing something to a group means one call for each device |
| **One Object for each group** (each home, shop, field) | Exchanges inside it are just calculation. A setting for the group is one row | A defect inside stops the whole group. It may reach the limits of one Object |
| One for everything | The simplest | The official pages [say to avoid it](https://developers.cloudflare.com/durable-objects/best-practices/rules-of-durable-objects/). Everyone together reaches the guide of about 1,000 a second and the size limit |

(measured) For a factory with 30 devices, the requests to Objects a day were 58,176 when cut by device and 3,965 when cut by group. From pressing a button until 100 lights had it took 221 ms and 35 ms (chapter 2 of the [material for the design](../design-options.ja.md), Japanese).

**Criteria.**

- **Put what keeps working with each other into the same Object.** Their exchanges must not cross Objects.
- **Match the cut to what is shown to people, removed and exported as a whole.** "Show this shop only to its manager" and "we give up this field, remove it" then concern one Object.
- **The one Object for everything holds only the list, the people and the settings.** It does not hold values or the lines to devices.
- **Calculate back from the limits of one Object.** [The size is 10 GB](https://developers.cloudflare.com/durable-objects/platform/limits/). On the free plan, the 5 GB of the whole account comes first (the questions and answers of the same page say "1 GB on the free plan", but on the [pricing page](https://developers.cloudflare.com/durable-objects/platform/pricing/) 1 GB is the figure of the key-value store. On a free account, one Object took 1.3 GB without refusing: January 1, 2027). About 1,000 a second is the guide. If you may reach it, make it possible to divide a group.
- **An Object does not move from where it was made.** It comes into being near where it was first called from. So that it is not made far from the user, make the first call from something the user does in their browser. You can also [choose the region](https://developers.cloudflare.com/durable-objects/reference/data-location/) (only within the EU, for example).
  - There are two ways. **A request, "near this region"** (`locationHint`), is only added to the very first call; later calls stay as they are. **A rule, "only within this area"** (`jurisdiction`), has to be named with every call (without it, the same name is a different Object). So make it visible from the name or the token which Objects have the rule.
  - Both worked on a free account ([check 32](../research/check-32-where-a-place-lives.ja.md), Japanese). The request is not always followed (South America, Africa and the Middle East were made on another continent). The name of an unknown region is refused on an account but accepted on your computer. **Check the name yourself first, where you receive it.**
  - On your computer (`wrangler dev`) neither can be checked. The rule is refused there.

## 5. Calculating back from the free allowance

### 5-1. What counts as one

| What | How it is counted | Allowance (free) |
|---|---|---|
| Requests at the entrance | How often the Worker ran. **Static files do not count.** A WebSocket counts once, when it connects | 100,000 a day |
| Requests to Objects | HTTP, calls, alarms, **and 1 for every 20 WebSocket messages received.** Messages sent do not count | 100,000 a day |
| Time an Object was awake | While awake, as 128 MB. **Waiting in a state in which it can sleep does not count** | 13,000 GB-seconds a day (about enough for one to be awake all day) |
| Rows written | Rows written by SQL. **Rows of an index count one by one, too. Setting an alarm is 1 row** | 100,000 a day |
| Rows read | Rows read by SQL. Without an index, the whole table | 5 million a day |
| One calculation | A Worker up to 10 ms each time. Waiting is not included | — |
| Calls to the outside | Up to 50 within one request | — |

The allowance comes back at 00:00 UTC. [When that of the entrance is used up, Cloudflare refuses without running the Worker (error 1027)](https://developers.cloudflare.com/workers/platform/limits/). [When the rows written or read are used up, Objects can no longer wake](https://developers.cloudflare.com/durable-objects/platform/pricing/).

### 5-2. Writing it so that it uses little

| Aim | What to do | Effect |
|---|---|---|
| Do not pass the entrance | Devices and pages connect once and then communicate over WebSocket | A device every minute: from 1,440 a day at the entrance to 0, and at the Object from 1,440 to 72 |
| Fewer rows written | Collect values in the attachment of the line and write them as one row at a break (an hour, a number collected, when it is cut) | From 1,440 a day to 24 (as the allowance counts, about 4 rows each) |
| Many records in one row | Rows are counted by number, not by size. Keep adding the records of one kind, in order of time, to one row (up to about 64 KB). Put what comes late in between, and when the row grows too big, cut only that row in two. **Whether each device gets rows of its own or all devices share one sequence depends on what your pages usually read.** If they read everything and narrow down in the browser, one sequence reads fewer rows the more devices there are | Rows read for all records of 30 days (5 devices, every minute: 216,000): from 216,108 to 146. Rows written stay at 1 for each arrival (measured on a computer) |
| No more indexes | Make it readable by the primary key alone. Each index adds a row to every write | 1 row for every write and index |
| No hidden indexes either | **A table whose primary key is not an integer gets a second index for the primary key behind the scenes.** Make the table one that is held by its primary key alone (`WITHOUT ROWID`), and there is only one. A column that must be unique (`UNIQUE`) gets an index, too. This form does not suit tables with large content (rows beyond a few KB) | (measured with the tool on a computer) One insert into a table with a text primary key: 2 rows. Held by its primary key alone: 1 row. An `UPDATE` of a value only: 1 row |
| Do not set the alarm again | An Object has one alarm. Set it anew only when the next time is earlier than the present one | Saves 1 row each time |
| Write no rows for counting | Do not count the usage. Lead to the Cloudflare dashboard (5-3) | Counting uses none of the allowance |
| Do not read the same value twice | Keep the values of past days in the browser. Mark only the days that changed later, and have those read again. Add what arrives to pages that are open | Opening a 30-day graph again (5 devices, every minute): from 218,542 rows read to 402 (measured on a computer) |
| Keep pages out of the count | Serve the files of the pages as static assets. Ask for values over the line | However often they are opened, nothing is used at the entrance |
| Fewer rows read | For a long time, read summaries (by hour, by day) | A year is 8,760 rows |
| Do not run the Worker either | Begin URLs with a random part that differs for each installation, and have static assets answer every request that does not begin with it (chapter 10) | Random requests use nothing |
| Refuse before waking | Put a mark (HMAC) into the token and check it in the Worker alone. If it is wrong, do not call the Object | Even requests from people who know the beginning use only the entrance |
| Do not disturb its sleep | Leave no `setTimeout`. Keep no connection open towards the outside. Leave no `waitUntil` that does not end | Time awake is almost 0 |

**Criterion: what runs out first is rows written or rows read.** With one row for each record, every look at a long period reads as many rows as there are records, and rows read can run out first. With many records in a row, only the rows written matter. Before you build it, count on paper how many rows one device makes it write a day. Then the requests to Objects, then the entrance.

- Use that keeps writing finely (one value a second, all kept) does not fit the free allowance. Summarise on the device before sending, or assume the paid plan.
- Devices that sleep (on a battery, sending only when awake) cannot keep a line. Each message is 1 at the entrance, 1 at the Object and a few rows. Build it so that they **send less often, with much in one message.**
- Once it is used up, nothing can connect or write. First build it **so that it does not get used up** (rows read: "do not read the same value twice" in the table above; rows written: how often devices send).

### 5-3. Do not show a count of your own

**A number you count yourself is always off.** The allowance is one amount for the whole account, and what other Workers used, and what was refused at the entrance, cannot be seen from inside. Rather than reassuring people with a wrong number, lead them to where the right one is: the Cloudflare dashboard.

- To measure, while you build, how many rows one action reads and writes, use [the numbers the result of each SQL call has](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) (`rowsWritten`, `rowsRead`). They are what billing uses. **Narrowing down with a condition still counts every row that was looked at:** an answer of 0 records can read 40,000 rows.
- The size of the storage can be read from SQL as it is. That one may be shown.
- A device that sends too much is found by the number of records that came from it.

## 6. Write it assuming that it sleeps and is started anew

An Object [sleeps about 10 seconds after it has nothing to do](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/) (if the conditions for sleeping are met). When it sleeps, what is in its memory is gone. Now and then it is started anew without any warning.

| Where | What to put there | When it is lost |
|---|---|---|
| Memory | Only what can be made again from the two below | With each sleep, with each new start |
| The attachment of a line | What concerns the other end of that line. Values not yet written as rows. [Up to 16,384 bytes](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) | When the line breaks |
| Rows (SQLite) | Everything that changed | Not lost. [You can go back to any moment of the last 30 days](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/). **It is surest to name where to go back to not by time but by a "bookmark" you got beforehand.** Asked for **a moment ago** by time, it returned what was there 1–2 minutes before that time (chapter 6 of [check 33](../research/check-33-core-back-on-account.ja.md), Japanese. Ask for a time at least 2 minutes after the write you want to keep). A little over an hour back, it was not off ([check 35](../research/check-35-headed-on-account.ja.md), Japanese). **Only that Object goes back.** If it has "moved" or "handed" things to other Objects, the same thing may then exist in both, or in neither. You need a step that sets them right afterwards. When it goes back, the Object also forgets that it was asked to, so keep the bookmark of "just before" in another Object. It does not work on your computer |

**Criteria.**

- **Do not remember in memory what to do later.** Work out the next time to wake from the rows, each time.
- **On waking (in the constructor), make the memory again from the rows and the attachments.** Let other requests wait until that is done (`blockConcurrencyWhile`).
- **The attachment has a limit.** Decide how much to collect, and write it into rows before that.
- **If you write several rows for one event, put no `await` in between.** SQL calls end at once. Without waiting in between, no other request can come in.
- **Do not let one failed message stop everything.** One Object holds it all, so an exception that gets out reaches far.
- **When testing, evict it and break it suddenly, many times.** The tool on your computer can evict an Object from memory. Make this a rule (chapter 15). (measured) In this project, that found three defects.

## 7. Lines that stay connected

- **Connect in the form that can sleep.** Accept with `ctx.acceptWebSocket()` and receive messages in `webSocketMessage()`. With an ordinary `addEventListener`, [it cannot sleep](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).
- **Give each line tags:** a device, a page, whose page. After sleeping, you can find it by them.
- **Check whether it is alive without waking the Object.** There is a setting that answers a fixed text with a fixed text (`setWebSocketAutoResponse`). Even if devices check every 30 seconds, the Object sleeps on, and it does not count as time awake.
- **If too much comes over one line, cut it.** Keep the count in the attachment of the line. Throw away unread what arrives after cutting. Leave a record only once an hour (so that a device running wild does not use up the rows written).
- **Give the closing codes a meaning.** The token was replaced (connecting again is useless), it sends too much (wait), another connected with the same token, and so on. The device decides by the code what to do next.
- **Deploying a new version does not cut lines in the form that can sleep.** The Object changes to the new version after it slept. But an Object that stays awake is started anew after a while, and its lines are cut. Build the device so that it can connect again whenever it is cut.
- **A WebSocket you open towards the outside cannot sleep.** Do not keep a connection open to an outside broker. Let the outside call you by HTTP.

## 8. Times and waiting

[An Object has one alarm. It rings at least once. If it fails, it is tried again up to 6 times, with time in between](https://developers.cloudflare.com/durable-objects/api/alarms/).

- **Set the alarm to "the earliest thing to do next".** Keep the list of things to do in rows (runs that wait, watches for how long something lasts, set times). When it rings, do everything whose time has come, and set the next.
- **Write it so that ringing twice gives the same result.** Write "done" into a row before sending anything outside.
- **Let no exception get out of the alarm.** When the 6 tries are used up, it does not ring again. Catch it, and set the next one yourself.
- **While waiting, run nothing.** For "above for 15 minutes", set the alarm 15 minutes ahead and sleep.

| | Built with the alarm of the Object | With Workflows |
|---|---|---|
| Until it starts | At once | (measured) 2–3 seconds |
| How the procedure is held | As settings (rows). Users can change it on the screen | Written as a program. To change it, deploy again |
| How it is counted | Requests to the Object, and rows written | 3,000 steps a day. Waiting is a step, too |
| What it suits | Many short procedures. Acting at once, close to the things | A few long ones. Waiting for days, or for an answer from outside |

**Criterion: if the users decide the procedure, build it with the alarm. If you decide it and it waits for long, use Workflows.**

[Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), which wake a Worker at set times, are limited to 5 for an account on the free plan. Their times are in UTC. They do not suit a system in which users choose the times. The alarm is enough.

## 9. The agreement with the other side (devices)

Devices have a weak signal, run out of battery, and their clock is wrong. Make the agreement on that assumption.

| Trouble | Agreement |
|---|---|
| The clock of the device is wrong | Send not a time but **"how many seconds ago it was measured".** The receiving side turns it into a time by its own clock |
| The answer does not arrive, and it sends the same again | Give each one **a sequence number.** The same number does not go in twice |
| The receiving side is started anew in between | Make "acknowledged" and "persisted" (written into rows) **two answers.** The device throws nothing away until "persisted" comes |
| The device can no longer hold it all | It throws away the oldest and says from where on it still has them |
| It is refused | However it is refused, **it waits and tries again** (see the table below) |
| You want to change a setting | The receiving side decides the reporting interval and so on, and puts it into the answer. The device need not be rewritten |

Not every refusal a device meets comes from your own program.

| Refusal | From whom | What the device does |
|---|---|---|
| A code you chose (sends too much, wrong token) | Your program | As agreed |
| Error 1027 | Cloudflare. The allowance at the entrance is used up | It waits (for long) until the allowance comes back, and holds on to its values |
| Error 1010 | Cloudflare. [The workers.dev URL always has a check for "looks like a browser", which you cannot turn off](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/). A User-Agent with the bare name of a tool may be refused | The device sends a User-Agent with a name of its own. (measured) An ESP32 that sends none got through. Only the bare names `Python-urllib` and `libwww-perl` were refused; `curl` and `ESP32HTTPClient` got through ([check 35](../research/check-35-headed-on-account.ja.md), Japanese. A 403 with the one line `error code: 1010`). But Cloudflare may change this rule |
| The certificate does not match | The side of the device | Root certificates change. The device holds several, or can replace them |

**Criterion: keep the program of the device small and unchanging.** Move decisions to the receiving side. Fetching a device to rewrite it is the highest cost of all on a mountain or in a factory.

## 10. The entrance, and protecting it

**Assume that the URL of the Worker can be reached from all over the world. Tools that stop requests earlier cannot be added to the free URL.**

- **Make no fixed paths.** If there are paths people can guess, such as `/login` or `/api`, they will be searched for. Begin every path with a long random text. For anything else, return the same "not there".
- **Do not hand requests to the Worker that do not begin with that text.** Two settings of static assets do it ([the part explained](cloudflare-parts.md#6-parts-for-the-entrance-and-its-protection)). The Worker does not run, and nothing is counted. Written into the repository it would be the same for everybody, so make it at random when deploying, and from then on read it back from what is deployed. If it cannot be read, stop: a new one would change every URL in use.
- **Have a beginning for each use:** devices, pages, programs, outside services. If one becomes known, only that one has to change.
- **Make the name of the Worker random, too.** With workers.dev, public records (certificates) hold only the name of the account (measured), not that of the Worker.
- **Put a mark into the token:** one made (HMAC) with a secret only whoever deployed it has. The Worker can check it alone and refuse without waking the Object. After that, the Object compares it with the hash of the present token (with the mark alone, removed tokens would pass, too).
- **Keep what each kind of token can do narrow.** The token of a device is for that device only. The token of an entrance called from outside only starts that one thing. For what will be taken out, limit the number as well.
- **Store only hashes.** Show the token itself once, when it is made, and do not keep it.
- **Encrypt secrets entrusted to you.** Keep the encryption key that decrypts them elsewhere (in a Secret of the Worker). Whoever reads only the rows, or only the settings, cannot open them.
- **You cannot stop a flood to a URL that became known.** What you can do is let it use up only the number at the entrance. If it goes on, change the beginning.

| | Staying on workers.dev | Adding a domain of your own |
|---|---|---|
| Hard to find | Very. The name is not in public records | Less. The name may be in public records |
| Rules that stop requests earlier | Not possible | Possible. [One on the free plan, only "how many in 10 seconds from the same IP address"](https://developers.cloudflare.com/waf/rate-limiting-rules/) |
| Cost for the user | None | Buying the domain and placing it at Cloudflare |
| What the official pages say it is for | Personal and hobby use | Production |

**Criterion: the standard stays on workers.dev.** Whoever wants a domain adds it. Once added, close the workers.dev side (if it stays open, the flood comes that way).

## 11. How people sign in

| How | Good | Bad |
|---|---|---|
| **Passkeys** | No passwords. Nothing worth stealing is in the rows. Neither e-mail nor an outside service is needed | They belong to the URL (the host name). **If the URL changes, they stop working** |
| Cloudflare Access | You can leave signing in to Cloudflare | You must register a way to pay before using it. It needs e-mail |
| An outside sign-in (Google and so on) | People are used to it | Registering with an outside service. It tells your URL to the outside |

**Criterion: the standard is passkeys.** Then decide these.

- **How the first person gets in.** When deploying, give out a link that works once. Whoever opens it makes the first passkey.
- **When all are lost.** The only way back is the Cloudflare account (whoever can get into it makes a new link). Have no recovery by e-mail. It would be the weak spot.
- **Have a second one made right away.** With only one, they cannot get in when they lose that phone or computer.
- **The mark after signing in (cookie)** is sent only over encrypted connections, cannot be read by programs, and is not sent from other sites. Limit its path to the path of your own screen, too.
- **Refuse actions from other sites.** Look at where they come from (Origin).
- **If people can be added, use a URL that works once and has a time limit.** The person who was added makes a passkey of their own.

## 12. The screen

- **Serve the files as static assets.** [They do not count, however often](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). But paths set to pass the Worker first do count. If you want them behind a random path, that is the trade: hide the path, or do not count.
- **Load no file from outside:** no fonts, no programs, no maps. If you do, your URL becomes known outside, and when the outside stops, so does the screen. Begin with the strictest rule that limits where files may come from (Content-Security-Policy). Loosen it one by one, only when something needs it.
- **Ask for values over the open line.** Once a page is open, it does not pass the entrance. Send an open page only what changed.
- **Show text sent by devices only as text,** in a form that cannot run as a program. In a table (CSV), in a form that does not become a formula.
- **When you hand out stored files, return them so that they are saved, not opened.** Even if there is a program inside, it does not run as a page of your URL.
- **Let browsers keep files for long if a mark of the content is in their name.** With a new version, the name changes.

## 13. Calling the outside, being called from outside

- **An admin first allows whom it may call.** Someone who can change settings must not be able to send entrusted secrets elsewhere.
- **Put secrets in just before sending.** If text sent by a device contains the way of writing that brings out a secret, treat it as plain text.
- **Add a mark that shows a repeat.** Then the other side can count it once even if it gets it twice.
- **Send outside after you have answered.** Do not let a device wait for a slow outside service.
- **An entrance called from outside only answers "it arrived".** Do not show the outside what happened inside. Limit the number.
- **If there is a signature, check it.** If the time is signed, too, refuse old ones. Even if the same arrives twice, it runs once.
- **Notifications in the browser (Web Push) arrive with the standard.** They need neither an outside service nor a domain. On an iPhone, the page has to be added to the Home Screen first. E-mail needs a domain of your own.

## 14. Updating, and handing it out

### 14-1. Changing to a new version

- **Only add to the form of the data.** Do not remove or rename what the version before reads. Then rolling back to it works.
- **Number the steps that change the form, and apply them in order.** When an Object wakes, begin with the first number not yet applied.
- **If you change which classes of Objects there are, [you cannot roll back to the version before](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/).** Decide on the classes at the beginning and do not add any.
- **After deploying, check the answer, and roll back if it is wrong.** Versions stay for 30 days.
- **The program itself holds no Cloudflare API token to rewrite itself.** If it did, a defect in it would be a defect of the whole account. All it does is say that there is a new version.

### 14-2. How it gets into the user's account

| Way | What the user needs | Updating | Mind |
|---|---|---|---|
| The command line on a computer (wrangler) | A computer with Node.js. Signing in | The same command line | Heavy. The Cloudflare token it was deployed with stays on the user's side |
| [A deploy button](https://developers.cloudflare.com/workers/platform/deploy-buttons/) | An account at GitHub or GitLab | The user updates their own copy | Registering with an outside service. There is a copy in the user's Git |
| [Deploying to a temporary account and claiming it](https://developers.cloudflare.com/workers/platform/claim-deployments/) | Only a browser | After claiming it, another way is needed | It has to be claimed within 60 minutes. Whoever has the link can claim it |
| A place for Git inside Cloudflare, and building there | One thing to do in the dashboard, once | It can be deployed by itself | The token for deploying is at Cloudflare |
| Deploying with OAuth from a page of the makers | Allowing it in the browser | From the same page | The makers touch the user's account. If their page is broken into, the damage is large |

**Criterion: think of "deploying the first time" and "updating later" separately.** The first time, light matters. Later, safe matters. They need not be the same way.

- **Sign what you hand out.** The user's side checks the signature before deploying. Keep the signing key with whoever hands it out, not on the machine that builds it.
- **Security updates are needed less than on an ordinary server.** Cloudflare repairs the layers below. If you take in no outside libraries, all you repair is your own defects. **So take in no outside libraries.** Checking passkeys, encrypting notifications and signing can all be written with the cryptography that is already there.

## 15. How to test it

- **Run the same mechanism on your computer** (Miniflare). You need no account.
- **Make it possible to move the clock on.** Test "above for 15 minutes" without waiting 15 minutes. If the clock of the Object is in one spot, you can replace it.
- **Evict it many times. Break it suddenly.** Can it go on after being evicted? If it breaks halfway, is no value missing, and does none go in twice?
- **Run it with real devices, too:** with a wrong clock, in deep sleep, where the signal is weak.
- **Set apart what has to be checked on an account:** how usage is counted, the cost of sleeping, how long it takes after deploying until it is everywhere (for about a minute it sometimes connects and sometimes does not), rolling back to a version. You cannot learn these on your computer.
- **What you try on an account: deploy it under a random name, with a token, and remove it at the end.** Write the cleaning up first, so that it is removed even if it stops halfway.
- **Tests that use up the free allowance on purpose: just before it comes back.** Otherwise you can do nothing for a day.
- **Look at the logs.** [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) stay for 7 days; free, up to 500 MB a day. Do not log what devices sent, or tokens. **If the token is in the path of the URL, the URL may stay in Cloudflare's logs.** Only people who can get into the account see them, but do not set the logs to be sent outside.

## 16. Estimating the cost

1. Write down **what one device makes it do, and how often, a day** (messages, rows written, alarms).
2. **Multiply by the number of devices and compare with the table in chapter 5.**
3. **Add what people do, and the pages.** An open page is one line.
4. **If it goes beyond 80%,** make the reporting interval longer, send together, or assume the paid plan.

With [the paid plan](https://developers.cloudflare.com/workers/platform/pricing/) (from 5 dollars a month), the allowance is monthly.

| What | Included in a month | Beyond that |
|---|---|---|
| Requests at the entrance | 10 million | 0.30 dollars per million |
| Computing at the entrance | 30 million ms | 0.02 dollars per million ms |
| Requests to Objects | 1 million | 0.15 dollars per million |
| Time Objects were awake | 400,000 GB-seconds | 12.50 dollars per million GB-seconds |
| Rows written | 50 million | 1.00 dollar per million |
| Rows read | 25 billion | 0.001 dollars per million |
| Storage | 5 GB | 0.20 dollars per GB a month |

- **What gets expensive is time awake and rows written.** Building it to sleep and to write together helps on the paid plan, too.
- (estimated) 1,000 devices with one message a minute: a little over 8 dollars a month ([check 08](../research/check-08-free-limits.ja.md), Japanese).
- **Criterion: what you do to fit into the free allowance also lowers the cost on the paid plan.** Do not build something separate just for free. Keep the same thing, and let only the allowance grow.

## 17. What not to do

| What | Why |
|---|---|
| Put everything into one Object | Everyone together reaches the limits of one |
| One Object for each thing, and let the things work with each other | Each exchange is counted |
| Add a new row for each value that arrives | Looking and deleting both count as many rows as there are records |
| Use a table with a text primary key in its ordinary form | Each write counts as 2 rows |
| Let the page fetch every few seconds | The entrance is used up just by leaving it open |
| Watch with `setInterval` | The Object cannot sleep |
| Keep a connection open to an outside broker | It cannot sleep, and uses up the time awake |
| Fixed paths such as `/login` | They are searched for |
| Give the program an API token to deploy itself again | A defect spreads to the whole account |
| Take in many outside libraries | Reasons to repair it come from outside |
| Build something separate just for free | You build it again when you move to the paid plan |
| Trust the clock of the device | It can be off by more than a day |
| Recovering a password by e-mail | It becomes the weakest spot. It also needs a domain |

## 18. At a glance

| What to decide | Choose first | Change it when |
|---|---|---|
| Where to remember | SQLite in Durable Objects | You want to add up across groups → an Object for the list, or D1 |
| How to cut the Objects | One for each group | One gets close to the limits → divide the group |
| How to communicate with devices | WebSocket. Devices that sleep: POST, together | The other side cannot speak HTTP → something in between at the user's side |
| How to write | Collect in the attachment of the line, write at a break | A record that must not be late → write just that at once |
| Times | One alarm. Work out the next each time | A long procedure you decide → Workflows |
| Signing in | Passkeys | You want the sign-in of an organisation → Access (needs registering) |
| URL | workers.dev with a random name | You want to stop requests earlier, or use e-mail → a domain of your own |
| Screen | Static assets and a line | — |
| Large files | Divided into rows of the Object (small ones) | Large, or many → R2, or a store the user already has |
| Notifications | Notifications in the browser | You want notifications to go outside → call hosts an admin allowed |
| Deploying | Light the first time, safe afterwards | — |
| Cost | Calculated back from the free allowance. Never read the same value twice | It does not fit → the same thing, on the paid plan |

## 19. The research behind it

In Japanese.

- [What suits Cloudflare and what does not](../research/cloudflare.ja.md) (with a list of parts whose names do not tell you what they are)
- [What the standard can do, and what more takes](../research/standard-and-beyond.ja.md)
- [Material for the design](../design-options.ja.md) (ways of cutting, measured and compared)
- Records of the checks: [docs/research/](../research/)
