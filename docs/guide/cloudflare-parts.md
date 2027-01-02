# Adding parts of Cloudflare

This page goes on from [Building a service like this](build-your-own.md). **It is for people who have built things before.** It goes through the parts of Cloudflare one by one: what it is, money and effort, what it makes possible, how it differs from the parts used at the core, and when to use which. Parts not used at the core are described just as fully.

- The core runs on Workers, Durable Objects (SQLite) and the free URL alone (chapter 2 of [Building a service like this](build-your-own.md)). This page is for **when you want to add something on top of that.**
- The numbers were checked in Cloudflare's official documents on December 25, 2026. Prices and limits change; look at the linked pages again before you build. "Not written" means that the official pages do not say.
- What HubShip chose and did not choose is in chapter 17 of [the specification](../spec.md). This page is what you need before choosing.

On this page

- [1. How to read this: kinds of effort](#1-how-to-read-this-kinds-of-effort)
- [2. At a glance](#2-at-a-glance)
- [3. The parts of the core](#3-the-parts-of-the-core)
- [4. Parts that remember](#4-parts-that-remember)
- [5. Parts that run and wait](#5-parts-that-run-and-wait)
- [6. Parts for the entrance and its protection](#6-parts-for-the-entrance-and-its-protection)
- [7. Parts that notify people and connect](#7-parts-that-notify-people-and-connect)
- [8. Parts for watching and handing out](#8-parts-for-watching-and-handing-out)
- [9. Looking it up from "I want to"](#9-looking-it-up-from-i-want-to)
- [10. What to look at before adding](#10-what-to-look-at-before-adding)

## 1. How to read this: kinds of effort

Adding a part adds effort **for whoever builds** and **for whoever uses it.** When people deploy the thing to their own account, the effort of the users weighs more. Each part says which of these it is. They are kinds, not an order of weight.

| Kind | What it means for the user | For example |
|---|---|---|
| **0 Standard** | Nothing. Deploy the Worker, and it runs | Workers, Durable Objects, static assets, Cron Triggers, Service bindings |
| **1 Added inside Cloudflare** | More things are made when deploying. No money, no new registration | KV, D1, Queues, Workflows, Analytics Engine, Workers AI |
| **2 At Cloudflare, with registration or money** | Registering a way to pay, a paid plan, or a domain of your own | R2, a domain of your own, Access, e-mail, client certificates, Containers |
| **3 Outside services** | Registering outside Cloudflare | An outside database (what Hyperdrive connects to), an outside AI |

Even with kind 1, **the free allowance is counted separately for each part.** Where the allowance of the core (100,000 at the entrance, 100,000 requests to Objects, 100,000 rows written) runs out first, moving work to a part with an allowance of its own lets you connect more devices. But each call from a Worker to a part counts as a call of that Worker (free: within one request, up to 1,000 to parts of Cloudflare and 50 to the outside).

## 2. At a glance

| Part | Kind | Free? | In a few words |
|---|---|---|---|
| Workers | 0 | 100,000 a day | The entrance. Runs only when a request comes |
| Durable Objects (SQLite) | 0 | 100,000 requests and 100,000 rows written a day | Storage and processing with a name, one of each. Can hold open lines and a clock |
| Static assets | 0 | Not counted | Hands out files that do not change, without running the Worker |
| Cron Triggers | 0 | 5 for an account | Wakes a Worker at set times |
| Service bindings | 0 | Costs nothing more | Calls another Worker from a Worker |
| KV | 1 | 100,000 reads, 1,000 writes a day | Reads what hardly ever changes fast, worldwide |
| D1 | 1 | 5 million rows read, 100,000 written a day | An ordinary SQL database. Can be seen from outside, too |
| Queues | 1 | 10,000 operations a day | A box that hands on "things to do later" |
| Workflows | 1 | 3,000 steps a day | Goes on with a long procedure written as a program, even after a stop |
| Analytics Engine | 1 | 100,000 points a day | Many small numbers, for 3 months only |
| Workers AI | 1 | 10,000 neurons a day | Runs AI models inside Cloudflare |
| Browser Run | 1 | 10 minutes a day | Runs a browser and makes pictures or PDFs |
| The counting binding (Rate Limiting) | 1 | The page of prices has no line for this part | Counts roughly at the entrance and refuses |
| Vectorize | 1 | 30 million dimensions queried a month | An index for finding what is similar (for AI) |
| Turnstile | 1 | Free | Adds a check for being human to a page |
| R2 | 2 | 10 GB a month. You have to sign up | A store for large files. Reading out is free |
| A domain of your own | 2 | The yearly price of the domain | Lets you decide on the protection at the entrance |
| Access | 2 | Up to 50 people | Leaves signing in to Cloudflare |
| E-mail (Email Service) | 2 | Needs a domain of your own | Receives and sends e-mail |
| Client certificates (mTLS) | 2 | Needs a domain of your own. On the free plan, too, 100 for a domain | Checks devices by certificate |
| Tunnel | 2 | Included in the free plan of Zero Trust | Reaches equipment at home without opening a hole from outside |
| Containers | 2 | Paid plan only | Runs programs that do not fit into Workers |
| Tail Workers, Logpush | 2 | Paid plan only | Sends logs to a program of yours or to the outside |
| Basin Pipelines | 2 | Paid plan only | Stores data that streams in, in R2, in a form for analysis |
| Hyperdrive | 3 | 100,000 queries a day | Connects fast to an outside Postgres or MySQL |
| Workers for Platforms | 2 | From 25 dollars a month | Runs any number of programs written by users |

## 3. The parts of the core

How they are counted and how to write for them is in chapters 5 to 8 of [Building a service like this](build-your-own.md). Here are only the main points, for comparing them with the others.

### 3-1. Workers

- **What it is:** a small program that runs only when a request comes. It runs near whoever called, all over the world. It remembers nothing.
- **Money and effort:** free, 100,000 a day, 10 ms of CPU each time, 128 MB of memory, 100 for an account. Paid, from 5 dollars a month, 10 million a month (beyond that 0.30 dollars per million), 30 seconds of CPU each time (up to 5 minutes if you extend it).
- **What it can do:** check tokens, decide where a request goes, refuse. It is the only spot where you can **refuse without waking an Object.**
- **Mind:** the 10 ms of CPU on the free plan are exceeded if you do cryptography many times. Give it no heavy calculation.

### 3-2. Durable Objects (SQLite)

- **What it is:** processing and storage together, exactly one for each name. Requests to the same name arrive at the same one from anywhere in the world and are handled in order.
- **Money and effort:** free, 100,000 requests a day, 13,000 GB-seconds, 5 million rows read, 100,000 rows written, 5 GB in total. Paid, 1 million requests a month (beyond that 0.15 dollars per million), 50 million rows written (1.00 dollar per million), 25 billion rows read (0.001 dollars per million), 5 GB (0.20 dollars per GB a month). While it sleeps, no time is charged, even with lines open.
- **What it can do:** lines that stay connected (WebSocket), a clock (alarm), reading and writing in order, going back to any moment of the last 30 days.
- **How it differs from the other stores:** processing and storage are in the same spot, so reading and writing are just function calls. It cannot add up across Objects.

## 4. Parts that remember

### 4-1. KV

- **What it is:** a store of keys and values. Copies are kept all over the world, and reading is fast.
- **Money and effort (kind 1):** free, 100,000 reads a day, 1,000 each of writing, deleting and listing, 1 GB. Paid, 10 million reads a month (0.50 dollars per million), 1 million writes (5.00 dollars per million), 0.50 dollars per GB a month. [Prices](https://developers.cloudflare.com/kv/platform/pricing/)
- **What it makes possible:** the Worker at the entrance can read **without waking an Object.** What hardly ever changes and is read often (the content of public pages, a list of stopped tokens, a list of versions) can be handed out without using requests to Objects.
- **How it differs from Durable Objects:** after writing, it can take **60 seconds or more** until other regions can read it ([how it works](https://developers.cloudflare.com/kv/concepts/how-kv-works/)). The order is not guaranteed; what was written last simply stays. The same key can be written only once a second.
- **When to choose it:** "Does it matter if it is a minute old?" If not, KV. Do not put in it what is read right after writing, such as values, state and Commands.
- **Mind:** if you note in KV that a token was stopped, it still passes for about a minute afterwards. Check stopped tokens inside the Object.

### 4-2. D1

- **What it is:** a database of SQLite. A Worker reads and writes it with SQL. From outside (from the command line, by an HTTP API) it can be looked at with the same SQL.
- **Money and effort (kind 1):** free, 5 million rows read a day, 100,000 rows written, 5 GB in total (500 MB each, up to 10). Paid, 25 billion rows read a month (0.001 dollars per million), 50 million rows written (1.00 dollar per million), 5 GB (0.75 dollars per GB a month). You can go back 7 days on the free plan and 30 on the paid one. [Prices](https://developers.cloudflare.com/d1/platform/pricing/)
- **What it makes possible:** **adding up across Objects.** Questions such as finding a device held by any Object in one table, or the total of each month. The Cloudflare account owner can also look at the content and export it from the command line on their computer. Copies for reading (read replicas) cost nothing extra.
- **How it differs from Durable Objects:** the database is somewhere other than the processing. Each question goes there and back. It can hold neither lines nor a clock. Writes to one database happen in order, so you do not get writing divided by group. Rows are counted in the same way as those of Durable Objects; the allowance is listed separately.
- **When to choose it:** tables that are mostly read and span groups (lists, registers, summaries). Do not put it where something is written each time a value arrives (there and back each time, and the order leaves the Object).
- **Together:** write values into the Object, and once a day copy only a summary to D1. For totals and reports, ask D1.

### 4-3. R2

- **What it is:** a store of files. You can communicate with it the way you do with S3.
- **Money and effort (kind 2):** free, 10 GB a month, 1 million writing operations, 10 million reading operations. **Data going out costs nothing.** Beyond that, 0.015 dollars per GB a month (0.0185 from January 2027 for new sign-ups), 4.50 dollars per million writing operations, 0.36 dollars per million reading operations. **Even within the free allowance, you have to sign up (register a way to pay) before using it.** [Prices](https://developers.cloudflare.com/r2/pricing/)
- **What it makes possible:** large files (pictures from cameras, long sounds, large programs, exported files, raw data of many years). Giving the store a public URL and handing files out. Telling Queues when a file was added or removed ([Event notifications](https://developers.cloudflare.com/r2/buckets/event-notifications/)).
- **How it differs from Durable Objects:** small files fit into rows of an Object, too (the size of a row is limited, so HubShip cuts a file into several rows. On the free plan, within the 5 GB in total). R2 is of another order in size and amount. But then the file and the row that points to it are in separate stores. If only one of them is gone, you have to tidy up yourself.
- **When to choose it:** one file is larger than a few MB, the total goes beyond GBs, or much of it goes out. Otherwise rows of an Object are enough.
- **Mind:** you ask users to register a way to pay. It cannot be part of the standard.

### 4-4. Analytics Engine

- **What it is:** a record of numbers and short texts into which you only write. Later you read it in summaries, with SQL.
- **Money and effort (kind 1):** free, 100,000 points written and 10,000 reads a day. Paid, 10 million points a month (0.25 dollars per million) and 1 million reads (1.00 dollar per million). The page of prices says that it is not charged at present. [Prices](https://developers.cloudflare.com/analytics/analytics-engine/pricing/)
- **What it makes possible:** **keeping fine numbers without using "rows written" of Objects:** how many requests, how much was used, how many messages from each device.
- **How it differs from Durable Objects:** it stays for 3 months. Up to 250 points each time a Worker runs. A point has 20 numbers, 20 texts and one index. If you write too fast, [it samples](https://developers.cloudflare.com/analytics/analytics-engine/sampling/). You read it with SQL, as summaries ([from inside a Worker, too](https://developers.cloudflare.com/analytics/sql-api/workers-binding/)). It is not a store from which you get each point back for certain.
- **When to choose it:** numbers that may be lost, and that nobody needs after 3 months. A rough guide to what was used, numbers for watching how things run. Not the values that users look at.
- **Mind:** do not use it for numbers of which "none may be lost". If you count what is left of an allowance with it, expect that it may show too little.

### 4-5. Other stores

| Part | What it is | Money and effort | What it makes possible | When to choose it |
|---|---|---|---|---|
| **[Vectorize](https://developers.cloudflare.com/vectorize/platform/pricing/)** | An index for finding what is similar | Kind 1. Free, 30 million dimensions queried a month, 5 million stored, 100 indexes | Finding "earlier pictures like this one" or "Events close to this text". Used with Workers AI | Only when you build finding with AI. It is no store for values and state |
| **[Hyperdrive](https://developers.cloudflare.com/hyperdrive/platform/pricing/)** | A fast connection to an outside Postgres or MySQL | Kind 3 (you provide the database outside). Hyperdrive itself is free up to 100,000 queries a day | Putting collected values into a database you already have. Joining them with a company's main data | When "the data is already outside". For something new, an Object or D1 |
| **[Basin Pipelines](https://developers.cloudflare.com/pipelines/)** (formerly Pipelines) | Stores data that streams in, in R2, in a form for analysis (Iceberg, Parquet) | Kind 2. Paid plan only. Putting in is free; converting and writing out includes up to 50 GB a month | Keeping hundreds of millions of values in a form that tools for analysis read directly | For people who already have tools for analysis. Too heavy for the core |
| **[Secrets Store](https://developers.cloudflare.com/secrets-store/)** | One place for secrets for the whole account. Public beta | The price is not written | Using the same secret in several Workers | With one Worker, the Secrets of the Worker are enough |

## 5. Parts that run and wait

### 5-1. Cron Triggers

- **What it is:** wakes a Worker at set times.
- **Money and effort (kind 0):** only a line in the configuration. Free, 5 for an account (paid, 1,000). Times are in UTC. One run can take up to 15 minutes. After changing the configuration, it can take 15 minutes until it works. [Explanation](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- **What it makes possible:** starting at a set time even if no Object is awake. Looking at every Object in turn, tidying up once a day, a watch that sets stopped clocks going again.
- **How it differs from the clock of an Object (alarm):** there is one alarm for each Object, the program decides the time, and there is no limit to how many. Cron has only the times written in the configuration, 5 for the whole account. **For times users choose, the alarm. For a round of which one is enough for everything, Cron.**
- **Mind:** the 5 for an account are shared with the user's other Workers. Do not let the core depend on Cron.

### 5-2. Queues

- **What it is:** a box. Put a message in, and later it is handed to another Worker (or to a program outside).
- **Money and effort (kind 1):** free, 10,000 operations a day. Handing on one message takes about 3 (write, read, delete), so **about 3,300 messages a day.** They stay for 24 hours (you cannot change that). Paid, 1 million operations a month (0.40 dollars per million), kept up to 14 days. 128 KB a message, 100 at a time, delayed by up to 24 hours. [Prices](https://developers.cloudflare.com/queues/platform/pricing/), [limits](https://developers.cloudflare.com/queues/platform/limits/)
- **What it makes possible:** (1) putting off work that calls a slow outside service, and leaving the retries to it. (2) Gathering work from many Objects in one spot. (3) **A program outside comes to fetch it** (by HTTP). It becomes a bridge by which a computer at home fetches Commands.
- **How it differs from rows and a clock inside an Object:** an Object can write "things to do" into its own rows and try again with the alarm. It can keep the order, and exactly once, by itself. With Queues, **the same message may arrive twice,** and the documents promise no order.
- **When to choose it:** when work leaves the Object (another Worker, a program outside). If it stays within one Object, rows and the alarm.
- **Mind:** the free 10,000 operations are few for passing on each value of the devices. Do not make it the road for values.

### 5-3. Workflows

- **What it is:** goes on with a procedure written as a program (a row of steps) from where it was, even after a stop. It tries each step again. It can sleep and wait.
- **Money and effort (kind 1):** free, 3,000 steps a day (requests and CPU come out of the allowance of Workers), up to 1,024 steps in one procedure, 100 at the same time, 3 days of records after the end. It can sleep up to 5 years. Paid, from 500,000 steps a month. The page of prices says that steps and storage are charged from August 10, 2026. [Prices](https://developers.cloudflare.com/workflows/reference/pricing/), [limits](https://developers.cloudflare.com/workflows/reference/limits/)
- **What it makes possible:** writing procedures that take days without designing the rows for their state yourself. "Hand out, wait a day, check, widen." "Take a request, wait for a person's answer, go on."
- **How it differs from the clock of an Object:** (1) it takes some seconds to start (2–3 seconds in HubShip's checks). Inside an Object you write one row and wait, and it runs at once. (2) The procedure is **the program of whoever builds it.** It cannot be used as it is for users changing the procedure in settings (HubShip's Automations). (3) The allowance is separate (3,000 steps a day).
- **When to choose it:** procedures that are fixed, few and long (handing out, closing a month). Rules that run each time a value comes belong inside the Object.
- **Mind the name:** an "Automation" of HubShip is a setting that runs inside the Object. It is something other than Cloudflare Workflows.

### 5-4. Service bindings (one more Worker)

- **What it is:** a Worker calls another Worker of the same account like a function.
- **Money and effort (kind 0):** **calling costs nothing more** (it does not count as another request). Up to 32 Workers can run within one request. [Explanation](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/)
- **What it makes possible:** a Worker for each job. A job used only by admins; an extension, deployed only by those who want it; sending to the outside. It is **a form in which you can add without changing the core.**
- **How it differs from putting everything into one:** there is more to deploy, and more effort to keep the versions together. With one, deploying and updating are once each.
- **When to choose it:** when you want to keep things that "only those who want them add" apart from the core. If everyone uses it, put it into the one.

### 5-5. Work that does not fit into Workers

| Part | What it is | Money and effort | What it makes possible | When to choose it |
|---|---|---|---|---|
| **[Containers](https://developers.cloudflare.com/containers/pricing/)** | Runs containers on Cloudflare | Kind 2. **Paid plan only.** Memory, CPU and disk are counted by the second (a month includes 25 GiB-hours of memory and 375 minutes of CPU) | Running languages and tools that do not run on Workers (converting videos, an existing server program) as they are | It cannot be part of the standard. When "it has to be this program" |
| **[Browser Run](https://developers.cloudflare.com/browser-rendering/)** (formerly Browser Rendering) | Runs a browser on Cloudflare | Kind 1. Free, 10 minutes a day, 3 at the same time. Paid, 10 hours a month (beyond that 0.09 dollars an hour) | Making a picture or a PDF of a page with graphs and sending it at set times. Reading numbers from a page without an API | When "I want to send a picture". The free 10 minutes are a few pictures a day |
| **[Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/)** | Runs AI models on Cloudflare | Kind 1. Free, 10,000 neurons a day (beyond that, paid, 0.011 dollars per 1,000 neurons). Some models can only be used on the paid plan | Telling what is on a picture a device sent, putting Events into words, leaving a judgement to it. **No registering with an outside AI** | Less effort than an outside AI (kind 3). You can choose only from the models Cloudflare has |
| **[AI Gateway](https://developers.cloudflare.com/ai-gateway/)** | Stands in the way to an AI: logs, remembered answers, limits on the number | The main functions are free on every plan | Remembering the same question and paying the AI less. Seeing what was called | When you build something that calls an AI often |
| **[Agents SDK](https://developers.cloudflare.com/agents/)** | A set of tools for building AI agents. One agent is one Durable Object | The same money as Durable Objects | Writing an AI agent that has a state, in little code | Inside, it is Durable Objects. The allowance is counted as for the core |

## 6. Parts for the entrance and its protection

### 6-1. Static assets

- **What it is:** files that do not change (HTML, JavaScript, pictures), deployed together with the Worker. Cloudflare hands them out without running the Worker.
- **Money and effort (kind 0):** **free and not counted, however often.** Free, 20,000 files in one version, up to 25 MiB each. [Explanation](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- **What it makes possible:** opening the screen no longer uses the allowance at the entrance. However often you open the page with the values, it does not go down.
- **How it differs from a Worker returning them as text:** if the Worker returns them, you can decide the paths freely (hide them behind a random one). Static assets lie at fixed paths, and anyone who knows the URL can get them. With the setting "pass the Worker first" they can be hidden, but they count.
- **Letting it refuse paths that do not exist, instead of the Worker:** if you write both "only paths that begin like this go to the Worker first" and "a path without a file gets the 404 page", paths that begin differently become 404 without running the Worker (later in this chapter; [check 31](../research/check-31-assets-in-front.ja.md), Japanese).
- **When to choose it:** if the files of the screen hold no secrets, static assets. If you want to hide that there is a screen at all, return them from the Worker.

### 6-2. A domain of your own

- **What it is:** place your own domain at Cloudflare and make it the entrance of the Worker.
- **Money and effort (kind 2):** the yearly price of the domain. It has to be a domain placed at Cloudflare (a zone). Connecting it to a Worker costs nothing. Up to 100 for a domain. [Explanation](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- **What it makes possible:** you decide on the protection at the entrance. Turning off the check for looking like a browser, a rule that refuses by number (one on the free plan), rules that refuse by country or path, client certificates, a sender for e-mail. If you change the account, the URL stays.
- **How it differs from the free URL (workers.dev):** the protection of the free URL cannot be changed (the check for looking like a browser is always on). The documents say that it is for personal and hobby use.
- **Mind:** **when a certificate is made, the host name goes into records that anyone can see (Certificate Transparency).** A random name does not hide it. Put the secret into the path.

### 6-3. Parts that refuse by number

| Part | Where it counts | How exact | Money and effort | What it suits |
|---|---|---|---|---|
| **Counting inside the Object** | That Object | Exact | Kind 0. But the Object wakes in order to count | A device that sends too much |
| **[The Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)** | The Worker at the entrance. Separate for each region | Rough (the documents say that it works separately for each region). The time span is 10 or 60 seconds | Kind 1. It left beta in September 2025. The page of prices of Workers has no line for it (looked for on December 26, 2026; nowhere does it say that it is counted separately) | Thinning out a flood before it wakes an Object |
| **Rules of the WAF** | The entrance of Cloudflare. The Worker does not run either | By IP address | Kind 2 (a domain of your own). One on the free plan, 10 seconds | A flood from one IP address |

**When to use which:** what you want to count exactly, the Object. What should not wake an Object, the binding. What should not run the Worker either, the WAF.

### 6-4. Refusing costs money, too: spend limits, and stopping requests before the Worker

On the paid plan, the bill depends on how often the Worker ran. **Running only to answer "not there" counts, too.** Putting a part that refuses by number inside the Worker does not lower the bill (it runs in order to refuse).

Something that really happened (written by the owner of a site built with a Worker, December 2026): within 5 minutes, about 700 million requests from about 1.9 million different IP addresses. Almost all were GETs to random paths that do not exist. From one IP address, about one a second. Cloudflare stopped about half in front; to the other 369 million or so, the Worker answered 404. The bill was about 110 dollars (simply 0.30 dollars per million). A spend limit of 5 dollars had been set. The limit took effect and the Worker stopped about 12 minutes after the wave began (7 minutes after it was over), and the bill was 22 times the limit. Requests that write (POST) were only 134 in the 15 minutes around it. The data was safe.

What someone who builds things can take from this:

| Measure | Did it work against this wave? | Why |
|---|---|---|
| Limiting the number inside the Worker | No | It runs in order to limit. What ran is on the bill |
| Refusing by number for each IP address (rules of the WAF, too) | No | One IP address sent less than an ordinary person. If you lower the threshold, you hit people who share an address (schools, companies, mobile networks) |
| Cloudflare's protection against floods (on from the start) | Half | It stopped them or asked for a check. The rest looked like ordinary browsers |
| A spend limit | Late | See below |
| **Not letting them reach the Worker, by the form of the path** | It should. That the Worker does not run for random paths was checked with a small Worker ([check 31](../research/check-31-assets-in-front.ja.md), Japanese). It was not tried with a large wave | Random paths do not have the form. For what does not fit, the Worker does not run |

**[Spend limits](https://developers.cloudflare.com/workers/platform/spend-management/)** (begun on November 13, 2026, on trial; for plans that charge by use)

- You set an amount for a month, for the account. Workers and Durable Objects have separate limits. You cannot set one for a single Worker.
- When it is reached, Cloudflare refuses to run anything new (visitors see error 1103). Static assets go on. It comes back when the next month of the bill begins or when you raise the limit.
- **It does not take effect at once.** Collecting what was used takes time, and so does spreading the signal to stop. The documents say that the limit does not promise a maximum for the bill. The amount shown in the Cloudflare dashboard is about 10 minutes old.
- At 80% and 100% you get an e-mail. You can also choose only to be notified, without stopping.
- If a trial Worker and the real one are in the same account, the trial one may reach the limit and stop the real one. To keep them apart, use separate accounts.

What the owner of that site changed afterwards (from what they wrote), and the parts for it:

| What they changed | The part for it |
|---|---|
| Do not hand out pages that do not change with a Worker | Static assets. Not counted, however often. They go on even if the spend limit stops the Worker |
| Answer paths that do not exist without running the Worker | Two settings of static assets (just below) |
| Sieve in front of the Worker | Rules of the WAF, Routes (they need a domain of your own; below that) |
| Fewer needless calls and database operations | When refusing, do not wake an Object and read no rows |
| Keep work in the background apart from the entrance that can be called from outside | Cron Triggers, the clock of an Object, Queues. Do not make them paths that can be called from outside |
| Think about a platform where stricter limits can be set | The free plan stops, but there is no bill |

**Not letting them reach the Worker by the form of the path: with settings of static assets** (kind 0; possible with the free URL, too)

- Add static assets to the Worker and write two settings: **paths that begin like this go to the Worker first** (a pattern such as `/k/*` in `run_worker_first`, up to 100) and **a path without a file is answered with the 404 page** (`404-page` in `not_found_handling`). [Explanation](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
- Then Cloudflare answers paths that begin differently with the 404 page you put there. **The Worker does not run.** A POST gets 405. Checked both on a computer and on a free account ([check 31](../research/check-31-assets-in-front.ja.md), Japanese).
- **Write both.** With only one of them, the Worker ran even for random paths.
- If you set `not_found_handling` to `single-page-application`, paths that do not exist get the front page with 200. "Not there" looks like "there", so it does not suit anything with an API.
- The documents say that only requests that ran the program of the Worker are charged. What this check saw is that the Worker did not run. It was not compared with the numbers on a bill.

**Not letting them reach the Worker by the form of the path: with Routes and the WAF** (needs a domain of your own; kind 2)

- Connect the Worker not to the whole domain but to **[the beginning of a path](https://developers.cloudflare.com/workers/configuration/routing/routes/)** (Routes). With `example.com/abc123*`, only paths that begin like that reach the Worker. You can write only the beginning (`*` can stand only at the end).
- "Custom Domains" do not look at the path (everything for that host reaches the Worker). To divide by path, use Routes.
- Rules of the WAF can refuse by the beginning of the path, too.
- With the free URL (workers.dev) you can use neither Routes nor rules of the WAF.
- The settings of static assets, Routes and the WAF all **need a common beginning of the paths.** If a path begins with a random text that differs for each token, you cannot divide by the beginning. If you put one random text for each deployment in front of every path, you can. That text is in the devices and in the screen, so it is no secret. It is there to throw off a wave of random paths.
- If someone who knows the beginning sends requests with it, they arrive again. Then you change the beginning (and the URL in every device changes).

**Criteria**

- The free plan stops, but there is no bill. **"The worst case" is fixed.** Weigh how bad it is if it stops against how bad it is not to know the bill.
- Do not put pages shown to people (whose URL spreads) and the entrance only devices and you use (whose URL does not) into the same Worker. If the one that spreads is attacked, the other is drawn into the same bill and the same limit.
- With the free URL, the name of the Worker is not in the records of certificates (only up to the subdomain of the account; this was judged from the names in the certificate, [check 02](../research/check-02-on-account.ja.md), Japanese). If the name of the Worker is random, the host name is hard to guess. With a domain of your own, the host name is in the records. **At being hard to find, the free URL is better.** Not letting requests through by the beginning of the path works with both. What a domain of your own adds is rules that stop even someone who knows the beginning (by country, by kind of caller, a check for being human).

### 6-5. Parts that check people

| Part | What it is | Money and effort | What it makes possible | How it differs from keeping passkeys yourself |
|---|---|---|---|---|
| **[Access](https://developers.cloudflare.com/cloudflare-one/)** | Puts a sign-in in front of the entrance | Kind 2. Free up to 50 people, beyond that 7 dollars a person a month. Works with the free URL, too. In HubShip's checks, a way to pay had to be registered before using it | Signing in with Google or a company's sign-in. A log of who came in (24 hours on the free plan) | Less to build yourself. For the users, more registering and e-mail. The paths for devices have to be kept open separately |
| **[Turnstile](https://developers.cloudflare.com/turnstile/plans/)** | A check for "is this a human?" | Kind 1. Free. Up to 20. Can be used without the other parts | Protecting input fields on pages anyone can open (accepting an invitation, a public form) from machines | It does not replace signing in. It is an addition |

### 6-6. Parts that check devices

- **[Client certificates (mTLS)](https://developers.cloudflare.com/ssl/client-certificates/):** put a certificate into the device and check it at the entrance of Cloudflare.
  - **Money and effort (kind 2):** needs a domain of your own. **It can be used on the free plan, too** (checking with certificates Cloudflare issues; [list of features](https://developers.cloudflare.com/ssl/reference/all-features/)). Up to 100 valid ones for a domain (revoking one makes room). Bringing your own certificate authority is for Enterprise only.
  - **What it makes possible:** the token no longer has to be in the path of the URL (it does not stay in logs). Requests without a certificate can be refused before they reach the Worker.
  - **How it differs from a token in the path:** more effort to put a certificate and a private key into the device, and to replace them when they expire. 100 are not enough for many devices.
  - **When to choose it:** few devices, and you do not want the token in the path. It cannot be part of the standard.

### 6-7. Parts that connect to the outside

| Part | What it is | Money and effort | What it makes possible | Mind |
|---|---|---|---|---|
| **[Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/)** | A road from a computer in a home or factory to Cloudflare, opened from inside | Kind 2. Included in the free plan of Zero Trust. A small program keeps running inside | Reaching equipment at home (existing machines, cameras, other automation tools) without opening a hole in the router | A computer has to keep running inside. Whether it needs a domain of your own is not written on that page of the documents |
| **[The TCP way out (connect)](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/)** | Connects from a Worker to an outside TCP service | Kind 0 (what it connects to is kind 3) | Communicating with an outside MQTT server, a database, or an old machine | It cannot connect to addresses inside a home, to Cloudflare itself, or to port 25 (e-mail). **An Object that stays connected to the outside cannot sleep, and its time is charged** |
| A part that receives MQTT (Pub/Sub) | — | — | — | It was announced in 2022 as a trial for a limited group (private beta). On December 26, 2026, its URL in the documents returned the front page of the documents, and its name was not in the list of products. No announcement of its end was found. **Reckon that there is no way to receive MQTT.** Communicate with devices over WebSocket or HTTPS |

## 7. Parts that notify people and connect

### 7-1. E-mail (Email Service)

- **What it is:** receives e-mail and forwards it or hands it to a Worker (Routing). Sends e-mail from a Worker (Sending; beta).
- **Money and effort (kind 2):** the domain of the sender has to be registered (**you need a domain of your own**). On the free plan you can send **only to addresses that were confirmed** (free). Sending to others needs the paid plan. Up to 50 recipients and 25 MiB for one e-mail. [Explanation](https://developers.cloudflare.com/email-service/)
- **What it makes possible:** sending notifications by e-mail. If the recipients are known, such as the people who use the Console, the free plan is enough. Using an e-mail that arrived as a trigger.
- **How it differs from notifications in the browser:** those need neither registration nor a domain. E-mail also reaches people who never opened the page, and it stays.
- **When to choose it:** when you have a domain. To receive, it has to be one that is not used for mail.

### 7-2. Sound and video (Realtime)

- **What it is:** a relay for WebRTC (SFU), TURN, and parts for meetings.
- **Money and effort:** the relay (SFU) and TURN are free up to 1,000 GB a month together. Beyond that, 0.05 dollars per GB (counted by what leaves Cloudflare). The parts for meetings (RealtimeKit) cost 0.002 dollars for each participant and minute; a free part is not written. [Prices](https://developers.cloudflare.com/realtime/sfu/pricing/) (December 26, 2026)
- **What it makes possible:** seeing the picture of a camera now. Talking by voice.
- **When to choose it:** for values and Commands, WebSocket is enough. Look into it again when you deal with video.

## 8. Parts for watching and handing out

| Part | What it is | Money and effort | What it makes possible | Mind |
|---|---|---|---|---|
| **Workers Logs** | Cloudflare keeps the logs of a Worker for 7 days | Kind 0. Free, up to 500 MB a day. On from the start for new Workers | Seeing what happened after deploying | The URL of each request stays. **If the token is in the path, the token stays** |
| **[Tail Workers](https://developers.cloudflare.com/workers/observability/logs/tail-workers/)** | Another Worker receives the logs of a Worker | Kind 2. Paid plan only. Counted by CPU time | Storing logs in a form of your own, keeping only some | — |
| **[Logpush](https://developers.cloudflare.com/workers/observability/logs/logpush/)** | Sends logs to a store outside | Kind 2. Paid plan only | Keeping them for long, looking at them with outside tools | One entry is cut at 16,384 characters |
| **Workers Builds, the deploy button** | Cloudflare builds and deploys from a Git repository | Kind 1. More in chapter 14 of [Building a service like this](build-your-own.md) | Users can deploy without tools on their computer | A copy of the repository is made in the user's account |
| **[Workers for Platforms](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/)** | Runs any number of programs written by users, kept apart | Kind 2. From 25 dollars a month | A service you run yourself that runs a program for each customer | Not needed when "users deploy it to their own account" |
| **[Smart Placement](https://developers.cloudflare.com/workers/configuration/placement/)** | Runs a Worker not near whoever called it but near what it calls. Beta | On every plan | A Worker that calls a distant database many times becomes faster | It works only for ordinary requests, not for what runs at set times |

## 9. Looking it up from "I want to"

| I want to | First: can the core do it? | Part to add | Kind |
|---|---|---|---|
| Open the screen as often as I like without using the allowance | If you ask over the line, values use none. The files are a few requests each time it is opened | Static assets | 0 |
| Show a page to anyone | A Worker can return it, but each opening counts | Static assets (the content from KV, or written out from the Object now and then) | 0–1 |
| Add up all Objects together | Going round the Objects one by one (as many requests as Objects) | Copy a summary to D1 | 1 |
| Keep what was used in detail | Writing it into rows uses the rows written | Analytics Engine | 1 |
| Deal with large files (pictures, programs, exports) | They fit into rows (up to a few MB each, within 5 GB in total) | R2 | 2 |
| Keep the raw data of many years | Within 5 GB, yes. On the paid plan, 0.20 dollars per GB a month | Write the old part out to R2 | 2 |
| Send notifications by e-mail | No | Email Service (a domain of your own) | 2 |
| Send notifications to Slack or LINE | A Worker can call the outside (up to 50 times in one request) | None (registering there is kind 3) | 3 |
| Cope with an outside service that is slow and often fails | Rows and the alarm of the Object can try again | Queues (when gathering from many Objects) | 1 |
| Let a computer at home come and fetch work | The same kinds of connection as for devices (persistent connection, periodic reporting) are enough | Queues, fetched from outside | 1 |
| Reach equipment at home from here | No (it cannot be called from outside) | Tunnel, or a gateway inside | 2, equipment |
| Stay connected to an outside MQTT server | An Object can connect to the outside, but then cannot sleep | Containers (paid), or a small bridge outside | 2, 3 |
| Write a fixed procedure that takes days | Can be written with rows and the alarm of the Object | Workflows (easier, if you write a program) | 1 |
| Send a graph as a picture or PDF | It cannot make pictures (it can send a table of numbers) | Browser Run | 1 |
| Tell what is on a picture that was sent | No | Workers AI | 1 |
| Let people in with their company's sign-in | Passkeys only | Access | 2 |
| Keep the token out of the URL | It can go into a header (a little more program in the device) | Client certificates (a domain of your own; up to 100) | 2 |
| Stop a flood in front of the Worker | No (the protection of the free URL cannot be changed) | A domain of your own, and rules of the WAF | 2 |
| Keep a function that only some people add apart from the core | Switch it off by a setting inside the one Worker | Service bindings (one more Worker) | 0 |

## 10. What to look at before adding

1. **Can the parts of the core do it?** Most things can be written with rows, the clock and lines. Add something when it is of another order (size, amount, how far it reaches) or when you need a power the core does not have (e-mail, pictures, AI).
2. **What kind of effort is it for the user?** With kind 1, Cloudflare can often make it together when deploying. Kind 2 needs a person to do something. **Only kind 0 goes into the standard.**
3. **Is the allowance separate or shared?** Parts with an allowance of their own (KV, D1, Queues, Analytics Engine, Workers AI) can be used to protect that of the core. Requests of Workflows share the allowance of Workers.
4. **Does it run without it?** When the added part cannot be used (its allowance is used up, it was not made), the work of the core (receiving values, running rules) must not stop. Always treat an added part as "used if it is there".
5. **Does anything stay when removing?** Each part added is one more thing to remove when somebody stops using it. Stores (KV, D1, R2) stay even if you remove the Worker. Write how to remove it together with how to deploy it.
6. **Is it in beta?** Parts in public beta (sending e-mail, Secrets Store, Smart Placement) may change their form. Do not use them for what the core promises.

## 11. The research behind it

- Cloudflare's official documents (read on December 25, 2026). The pages of prices and limits of each part are linked in the text.
- [The limits of Cloudflare](../research/cloudflare.ja.md) and [The standard, and beyond](../research/standard-and-beyond.ja.md) (both Japanese)
- What could not be confirmed: whether the part that receives MQTT (Pub/Sub) ended or is only paused; whether Tunnel needs a domain of your own; Cloudflare Images and Stream; that requests refused by the WAF are not counted for the Worker (it is explained that way, but was not found in the documents on prices); whether Cloudflare ever cancels the bill for a flood. What a request to a path not connected by Routes gets was not run.
- What was learned on December 26, 2026, when it was looked up again: client certificates can be used on the free plan, too (with a domain of your own). Realtime is free up to 1,000 GB a month. No separate price was found for the Rate Limiting binding. Spend limits had begun in November 2026.
