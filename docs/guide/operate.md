# Operating it (draft)

This page is about what you do to keep it running after you have installed it. There is no company that operates HubShip. **Watching it, making backups and moving to new versions are up to whoever installed it.** Still, there is nothing to do every day. Set it up so that you act when a notice comes, and look at a few things each week and each month. This page says what, and what to do in trouble.

- **For those who operate it** (the owner of the Cloudflare account and the admins of the console; whoever took on looking after it at home or in a shop). For how to use it, see the [guides for people who use it](README.md).
- See also: [Money and the free allowance](costs.md), [Keeping it safe](security.md), [Taking it out, stopping, moving](leaving.md), [When things go wrong](pitfalls.md)
- How to install it and how to move to a new version is in [Installing](install.md). HubShip is still being made, and the steps may change.

On this page

- [1. The work of whoever operates it](#1-the-work-of-whoever-operates-it)
- [2. Three places to look](#2-three-places-to-look)
- [3. What to do on the day you install it](#3-what-to-do-on-the-day-you-install-it)
- [4. Let notices come to you](#4-let-notices-come-to-you)
- [5. Once a week, once a month, once a year](#5-once-a-week-once-a-month-once-a-year)
- [6. Moving to a new version](#6-moving-to-a-new-version)
- [7. Backups, and practising to put them back](#7-backups-and-practising-to-put-them-back)
- [8. People coming and going](#8-people-coming-and-going)
- [9. Changing keys](#9-changing-keys)
- [10. What to do in trouble](#10-what-to-do-in-trouble)
- [11. Handing it over, being away for long](#11-handing-it-over-being-away-for-long)
- [12. Checklist for operating it](#12-checklist-for-operating-it)

## 1. The work of whoever operates it

| Work | With an operated service | With HubShip |
|---|---|---|
| Watching that it runs | The company | **You** (set it up so that notices come) |
| The free allowance, money | Included in the monthly price | **You** (look at the estimate) |
| Backups | The company | **You** |
| Putting in security fixes | The company, without your noticing | **You** (when a new version is out, you put it in by your own hand) |
| Deciding who gets in | You | You |
| When Cloudflare is down | — | Wait. There is nothing you can do |

In return, the values are with you, there is no monthly price, and it does not end because it suits someone else.

**What you do not have to do:** look after a server (updating the operating system, disks, restarts), or renew certificates. Cloudflare runs it.

## 2. Three places to look

| Where | What you see | When |
|---|---|---|
| **"Everything" in the console** (only admins, when authentication is on) | The estimate for the free allowance, how much was used today and yesterday, the devices that use the most, new versions, people, stored Secrets, allowed hosts | Once a week. Before adding devices |
| **The pages of each place** | "Overview" (silent devices, devices not as they should be), Events, notices, runs of Workflows | When a notice comes |
| **Cloudflare's own pages** | The real usage, bills, who can get into the account, two-factor authentication, whether something is down | Once a month. When something is odd |

There are also **things you keep on your side.**

| What | What it is | If you lose it |
|---|---|---|
| The console URL | A bookmark. Everyone uses the same one | Nothing else leads there. If it is lost, the owner of the Cloudflare account takes it back to the first state ([Installing](install.md)) |
| Backups (exported files) | Values and settings | If you can no longer get into the account, nothing is left |

**Show the console URL to nobody but the people who use it.** While there is no authentication, whoever knows the URL can do everything.

## 3. What to do on the day you install it

| What | Why |
|---|---|
| Turn on two-factor authentication for the Cloudflare account | Whoever gets into the account can change everything |
| Keep it apart from an account that holds other important things | An account has one free allowance. Other Workers compete for it. It also keeps the risks apart |
| Bookmark the console URL | Nothing else leads there |
| If you turn authentication on, have two or more admins | With only one admin, when that person cannot get in, the only way is going back to the first state |
| Set the time zone of the place | It decides where a day begins, and Workflows that go by the time of day |
| Allow notices in the browser. **Send a test notice and see it arrive** | The worst case is that notices do not arrive and you do not know |
| Make a Workflow for silence | Chapter 4 |
| Check that Cloudflare's e-mails about usage go to an address you read | HubShip cannot tell you that the allowance is used up |

## 4. Let notices come to you

**Going to look at the screen every day does not last.** Let it come to you when something needs looking at.

| What happens | How you are told | What to prepare |
|---|---|---|
| A device is silent | A Workflow (starts with: silent) | One in each place, for all devices |
| A value is odd | A Workflow (starts with: a value) | One for each value you want to watch |
| The battery is low, the signal is weak | A Workflow (starts with the values `battery`, `rssi`) | Let the device send them |
| Replacing a program on devices stopped | "Little by little" tells you | Nothing |
| The estimate for the free allowance went above 80% | HubShip tells the console | Nothing |
| One place used 80% of today's allowance | The same | Nothing |
| The storage is 80% full | The same | Nothing |
| A new version is out | The same | Nothing |
| A request from an AI came | It is first on the screen | Nothing |
| **The free allowance is used up** | **HubShip cannot tell you (it has stopped).** Cloudflare sends an e-mail to the owner of the Cloudflare account | Check the address the e-mail goes to |
| **Cloudflare is down** | Nothing comes | Cloudflare's status page |

- Notices arrive in browsers that allowed them. **If you change your device, allow them again.** That registration is not in a backup either.
- If there are too many notices, you stop looking. When one comes many times a week, look at the line and `for` again ([Building Workflows](workflow.md)).
- The last 200 notices stay in the place, and beside each, whether it failed to arrive.

> **That no notice comes does not tell you that it is running**
> When the allowance is used up, the Workflows stop, too, and no notices come. You cannot tell whether it is quiet because nothing happens or because it has stopped. That is why you **look yourself once a week** (chapter 5). You can also make a Workflow that says "I am running" at a set time every morning. You notice the morning it does not come.

## 5. Once a week, once a month, once a year

### Once a week (5 minutes)

| Where | What to look at |
|---|---|
| How much was used, in "Everything" | How much of the allowance yesterday took. Did it suddenly grow? |
| The devices that use the most, in "Everything" | Is one of them far above the others? |
| "Overview" of the place | Devices still silent. Devices not as they should be |
| The list of notices | Any that failed to arrive? |
| "What happened" of the place | Any of these four: "same key twice", "values dropped", "too old to start", "clock failed". None of them becomes a notice; they are only here (chapter 3 of [Reading runs and Events](trace.md)) |

### Once a month (15 minutes)

| What | Why |
|---|---|
| Export everything and keep it outside Cloudflare | Chapter 7 |
| See whether a new version is out. Put in security fixes | Chapter 6 |
| On Cloudflare's pages, look at the usage and (if you pay) the bill | The numbers of HubShip are only a guide |
| Look at the size of the storage | Is it getting close to 5 GB? |
| Look at the voltage graphs of devices on batteries | Replace them before they run out |
| Skim what people did, in "What happened" | Is there something you do not remember? |

### Once a year, or when something changes

| What | Why |
|---|---|
| Go through the list of people and their roles (when authentication is on) | People who left, or whose job changed |
| Remove keys of apps, keys of Workflows and joining keys you do not use | You do not notice when a forgotten key leaks |
| Renew stored Secrets at their services and enter them again | Chapter 9 |
| Go through the passkeys (remove those of lost devices and ones you gave away) | — |
| **Practise putting back a backup** | Chapter 7 |
| Check on one device that you can still replace its program from afar | It is bad to find out when you need it |
| Look at the end dates and payments of what you added (a domain, outside services) | If the domain ends, the address is gone |

## 6. Moving to a new version

**It keeps running even if you do not.** The version you installed stays as it is. Move when a security fix is out, or when you want a new feature.

Steps:

1. "Everything" in the console says that a new version is out. Read what changes.
2. If it changes a lot, first export everything.
3. Move. If you installed by forking, "Sync fork" on GitHub. If you installed by cloning, `git pull`, then `npx wrangler deploy` ([Installing](install.md)).
4. See whether devices stay connected and values keep coming.

How it is protected:

- **HubShip does not rewrite itself.** All it can do is say that a new version is out. Putting it in is always done by a person's hand (someone who can get into GitHub or Cloudflare). Even if someone takes over the console, they cannot replace what is inside.
- What is handed out is what is on the main branch of the repository. There is no signature for each version. It comes down to trusting the repository on GitHub.
- If the new version does not work, go back to the one before from the history under "Deployments" in the Cloudflare dashboard. **It does not go back by itself.**
- Moving to a new version does not cut off connected devices. The console URL does not change either.
- The form of the data is only added to, never removed. Going back to the version before works.

> **There is no hurry. But do not leave it for too long**
> From outside, only the random paths can be reached, and requests with a wrong key are refused at the entrance. Cloudflare repairs what it runs on. So not moving does not become dangerous at once. Still, a security fix comes out for a reason. Look once a month.

## 7. Backups, and practising to put them back

| What you have | What it helps with | What it does not help with |
|---|---|---|
| Going back to an earlier moment (up to 30 days, for each place) 【on trial: you can keep a moment and go back to it in the settings of the place】 | You removed something by mistake, or broke a setting | You can no longer get into the account. More than 30 days ago. Values that came after that moment. **Going back "to just now" by time** (you get what was there 1–2 minutes before the time you asked for. If you keep the name of a moment before a large change, it goes back to exactly that) |
| An export (kept outside Cloudflare) | You can no longer get into the account. Moving | Values from after it. **Keys of devices** (they are not in it) |

**Practise putting it back at least once.** A backup is only a backup if you can put it back.

1. Make a place called "trial" and add one device and one Workflow.
2. Export that place.
3. Put the file back as a new place. See whether the content is the same.
4. See for yourself that the device needs a new key.
5. When you are done, remove both places.

Write down how long it took. If you had 50 devices, how many hours would it be? If that is too long, add devices with a joining key instead (then they return by themselves).

## 8. People coming and going

| When | What to do |
|---|---|
| You add a person (when authentication is on) | Choose a role (admin, viewer) and make a registration URL that works once. **Send it directly to that person** |
| Someone left, or lost a device they were given | Remove that person from the list. A screen they have open ends at once, too |
| The registration URL was not used | It ends when its time is up. Make a new one |
| The console URL may have leaked | Make the URL anew in the console. The old URL stops at once. Give the new URL to everyone |
| Nobody can get in any more | The owner of the Cloudflare account takes it back to the first state ([Installing](install.md)) |

- While there is no authentication, people cannot be added. Whoever knows the console URL can do everything.
- With authentication on, everyone authenticates with a passkey. A list shows each name, role and time of last login. The last admin cannot be removed.
- With authentication on, who did what stays in the Events for 90 days.
- 【Undecided: which roles there are. What a viewer is shown. Whether what a person can do is set apart for each Namespace】

## 9. Changing keys

Change them now and then even if nothing leaked, so that you know how.

| Key | How to change it | What happens |
|---|---|---|
| Key of a device | "Give it a new key" for that device on the screen. Put the new key into the device | The old one stops working at once. The device does not connect until you put in the new one |
| Joining key | Remove it and make a new one | Devices that have already joined are not affected |
| Key of an app, of an AI | Remove it and make a new one. Correct the program that uses it | The old one stops working at once |
| Key of a Workflow (from outside) | Make a new one. Correct the address at the service that calls | Until you do, it does not start |
| Stored Secret | Make a new one at that service. Enter it into HubShip again. Remove the old one there | Until you enter it, that `call` fails |
| Passkey | Make one on the new device and remove that of the old device | — |
| The console URL | Make it anew in the console | The old URL stops at once. Give the new URL to everyone |

It is hard to change the key of a device far away (you have to go there). **If it leaked, change it at once. If it did not, do not force it.**

## 10. What to do in trouble

### The screen does not open

1. Is the address right (the console URL you bookmarked)?
2. Does it open if you wait until 00:00 UTC? → The allowance at the entrance was used up. Look at the e-mail from Cloudflare.
3. Is Cloudflare down (Cloudflare's status page)?
4. The page opens but you cannot sign in → The passkey. Have another admin sign in. If nobody can, the owner of the Cloudflare account takes it back to the first state ([Installing](install.md)).

### All devices went silent at once

| What to look at | What it tells you |
|---|---|
| Does the screen open? | If not, see above |
| Used today, in "Everything" | The requests to the place or the rows written are used up |
| Are the devices on the same Wi-Fi, the same line? | Your own line. The access point |
| Did you just move to a new version, change a key, put a place back? | Something you did yourself |

### The free allowance is used up

1. For that day, wait (it comes back at 00:00 UTC). The devices hold on to their values and send them then.
2. When it is back, look at "the devices that use the most" in "Everything" at once. **Unless you put the cause right, today's will be used up, too.**
3. Stop the device that causes it (switch it off, or give it a new key).
4. If much of it belongs to no device, the address has leaked and you are being flooded. Change the key that leaked. On the paid plan, **look at the bill on Cloudflare's pages first** (it did not stop, it was billed. Chapter 9 of [Money and the free allowance](costs.md)).
5. If you simply use more than the allowance, use less (chapter 8 of [Money and the free allowance](costs.md)) or take the paid plan.

### Notices no longer come

1. On the screen, press **"Send a test notification"** under "Notices" (it goes only to the browser of whoever pressed it. Invited people can try it, too).
2. If it does not arrive, look at the permission for notices in the browser. If you changed the device or installed the browser again, allow them again.
3. If it does arrive, look at the runs of the Workflow (did it start?).

### Something is odd after moving to a new version

1. Go back to the one before from the history under "Deployments" in the Cloudflare dashboard. If you installed by cloning, going back to the commit before with Git and running `npx wrangler deploy` will do, too.
2. Write down what happened (Events, runs).

### You removed something by mistake

1. **Do nothing else. First export how it is now.**
2. Put the place back to a moment before you removed it (up to 30 days ago). 【On trial: you can keep a moment and go back to it in the settings of the place (just before something is removed, it keeps one by itself; the last 5). It was run on an account. To a moment whose name was kept, it goes back for certain. When asked for "so many minutes ago", it was 1–2 minutes off for a moment ago, and not off for a little over an hour ago. Devices that moved between places after that moment are set right to the place they are in now. Devices added later are gone. If you want to rely on it, keep a backup for step 3 as well】
3. If you removed the whole place, put the backup back as a new place. The devices need new keys.

### A key has leaked

Chapter 8 of [Keeping it safe](security.md).

## 11. Handing it over, being away for long

### Handing it over

There are four things to hand over.

| What | How |
|---|---|
| The Cloudflare account | Add the new person to the account. Or hand over the account itself (change the e-mail address and the two-factor authentication) |
| The console | With no authentication, hand over the console URL, and have them make the URL anew afterwards. With authentication on, add the new person as an admin, then remove yourself |
| The backups (exported files) | By hand |
| This page, and what is special about your installation (which device is where, what you added, the lines you chose) | Write it down. The names of the Workflows and devices serve as notes, too |

Do not forget where the stored Secrets come from (the accounts at outside services).

### Being away for long

- Take a device with you that gets the notices. Or add someone to watch it (as a viewer, when authentication is on).
- See that the estimate for the allowance is below half.
- Does what is dangerous unless it stops really stop inside the device (chapter 8 of [Making it hard to break](reliable.md))?
- Do not move to a new version while you are away.

## 12. Checklist for operating it

- [ ] Two-factor authentication on the Cloudflare account. If authentication is on, two or more admins
- [ ] The console URL is bookmarked. An exported backup is outside Cloudflare
- [ ] A test notice arrived
- [ ] The Workflow for silence watches all devices
- [ ] E-mails from Cloudflare go to an address you read
- [ ] You chose a day of the week to look at "Everything"
- [ ] Once a month you export, and look for a new version
- [ ] You practised putting it back once
- [ ] You have the steps for trouble on paper or somewhere else (when the screen does not open, this page may not open either)
- [ ] You decided who takes over, and with what, if you are no longer there
