# Operating it (draft)

This page is about what you do to keep it running after you have deployed it. There is no company that operates HubShip. **Watching it, making backups and moving to new versions are up to whoever deployed it.** Still, there is nothing to do every day. Set it up so that you act when a notification comes, and look at a few things each week and each month. This page says what, and what to do in trouble.

- **For those who operate it** (the Cloudflare account owner and the admins of the Console; whoever took on looking after it at home or in a shop). For how to use it, see the [guides for people who use it](README.md).
- See also: [Money and the free allowance](costs.md), [Keeping it safe](security.md), [Taking it out, stopping, moving](leaving.md), [When things go wrong](pitfalls.md)
- How to deploy it and how to move to a new version is in [Deploying](install.md). HubShip is still being made, and the steps may change.

On this page

- [1. The work of whoever operates it](#1-the-work-of-whoever-operates-it)
- [2. Three places to look](#2-three-places-to-look)
- [3. What to do on the day you deploy it](#3-what-to-do-on-the-day-you-deploy-it)
- [4. Let notifications come to you](#4-let-notifications-come-to-you)
- [5. Once a week, once a month, once a year](#5-once-a-week-once-a-month-once-a-year)
- [6. Moving to a new version](#6-moving-to-a-new-version)
- [7. Backups, and practising to restore them](#7-backups-and-practising-to-restore-them)
- [8. People coming and going](#8-people-coming-and-going)
- [9. Changing URLs and keys](#9-changing-urls-and-keys)
- [10. What to do in trouble](#10-what-to-do-in-trouble)
- [11. Handing it over, being away for long](#11-handing-it-over-being-away-for-long)
- [12. Checklist for operating it](#12-checklist-for-operating-it)

## 1. The work of whoever operates it

| Work | With an operated service | With HubShip |
|---|---|---|
| Watching that it runs | The company | **You** (set it up so that notifications come) |
| The free allowance, money | Included in the monthly price | **You** (look at the estimate) |
| Backups | The company | **You** |
| Putting in security fixes | The company, without your noticing | **You** (when a new version is out, you move to it by your own hand) |
| Deciding who gets in | You | You |
| When Cloudflare is down | — | Wait. There is nothing you can do |

In return, the values are with you, there is no monthly price, and it does not end because it suits someone else.

**What you do not have to do:** look after a server (updating the operating system, disks, restarts), or renew certificates. Cloudflare runs it.

## 2. Three places to look

| Where | What you see | When |
|---|---|---|
| **"Settings" in the Console** (only admins, when authentication is on) | The estimate for the free allowance, how much was used today and yesterday, the devices that use the most, new versions, people, Secrets, allowed hosts | Once a week. Before adding devices |
| **The pages of each Workspace** | "Overview" (offline devices, devices not in sync), Events, notifications, runs of Automations | When a notification comes |
| **Cloudflare's own pages** | The real usage, bills, who can get into the account, two-factor authentication, whether something is down | Once a month. When something is odd |

There are also **things you keep on your side.**

| What | What it is | If you lose it |
|---|---|---|
| The Console URL | A bookmark. Everyone uses the same one | Nothing else leads there. If it is lost, the Cloudflare account owner takes it back to the first state ([Deploying](install.md)) |
| Backups (exported files) | Values and settings | If you can no longer get into the account, nothing is left |

**Show the Console URL to nobody but the people who use it.** While there is no authentication, whoever knows the URL can do everything.

## 3. What to do on the day you deploy it

| What | Why |
|---|---|
| Turn on two-factor authentication for the Cloudflare account | Whoever gets into the account can change everything |
| Keep it apart from an account that holds other important things | An account has one free allowance. Other Workers compete for it. It also keeps the risks apart |
| Bookmark the Console URL | Nothing else leads there |
| If you turn authentication on, have two or more admins | With only one admin, when that person cannot get in, the only way is going back to the first state |
| Set the time zone of the Workspace | It decides where a day begins, and when scheduled Automations run |
| Allow notifications in the browser. **Send a test notification and see it arrive** | The worst case is that notifications do not arrive and you do not know |
| Make an Automation that notifies you when a device goes offline | Chapter 4 |
| Check that Cloudflare's e-mails about usage go to an e-mail address you read | HubShip cannot notify you that the allowance is used up |

## 4. Let notifications come to you

**Going to look at the Console every day does not last.** Let it come to you when something needs looking at.

| What happens | How you are told | What to prepare |
|---|---|---|
| A device went offline | An Automation (trigger: offline) | One in each Workspace, with all devices as the target |
| A value is odd | An Automation (trigger: a value) | One for each value you want to watch |
| The battery is low, the signal is weak | An Automation (trigger: the values `battery`, `rssi`) | Let the device send them |
| Replacing a program on devices stopped | The staged rollout notifies you | Nothing |
| The estimate for the free allowance went above 80% | HubShip notifies you in the Console | Nothing |
| One Workspace used 80% of today's allowance | The same | Nothing |
| The storage is 80% full | The same | Nothing |
| A new version is out | The same | Nothing |
| A request from an AI came | It is first in the Console | Nothing |
| **The free allowance is used up** | **HubShip cannot notify you (it has stopped).** Cloudflare sends an e-mail to the Cloudflare account owner | Check the address the e-mail goes to |
| **Cloudflare is down** | Nothing comes | Cloudflare's status page |

- Notifications arrive in browsers that allowed them. **If you change your phone or computer, allow them again.** That registration is not in a backup either.
- If there are too many notifications, you stop looking. When one comes many times a week, look at the threshold and the duration again ([Building Automations](workflow.md)).
- The last 200 notifications stay in the Workspace, and beside each, whether it failed to arrive.

> **That no notification comes does not tell you that it is running**
> When the allowance is used up, the Automations stop, too, and no notifications come. You cannot tell whether it is quiet because nothing happens or because it has stopped. That is why you **look yourself once a week** (chapter 5). You can also make an Automation that notifies you "I am running" at a set time every morning. You notice the morning it does not come.

## 5. Once a week, once a month, once a year

### Once a week (5 minutes)

| Where | What to look at |
|---|---|
| How much was used, in "Settings" | How much of the allowance yesterday took. Did it suddenly grow? |
| The devices that use the most, in "Settings" | Is one of them far above the others? |
| "Overview" of the Workspace | Devices still offline. Devices not in sync |
| The list of notifications | Any that failed to arrive? |
| "Events" of the Workspace | Any of these four: "the same Device URL keeps reconnecting", "values dropped", "the value was too old to trigger an Automation", "clock failed". None of them becomes a notification; they are only here (chapter 3 of [Reading runs and Events](trace.md)) |

### Once a month (15 minutes)

| What | Why |
|---|---|
| Export everything and keep it outside Cloudflare | Chapter 7 |
| See whether a new version is out. Put in security fixes | Chapter 6 |
| On Cloudflare's pages, look at the usage and (if you pay) the bill | The numbers of HubShip are only a guide |
| Look at the size of the storage | Is it getting close to 5 GB? |
| Look at the voltage graphs of devices on batteries | Replace them before they run out |
| Skim what people did, in "Events" | Is there something you do not remember? |

### Once a year, or when something changes

| What | Why |
|---|---|
| Go through the list of people and their roles (when authentication is on) | People who left, or whose job changed |
| Remove API keys, Webhook URLs and Provisioning URLs you do not use | You do not notice when a forgotten URL or key leaks |
| Renew Secrets at their services and enter them again | Chapter 9 |
| Go through the passkeys (remove those of phones and computers you lost or gave away) | — |
| **Practise restoring a backup** | Chapter 7 |
| Check on one device that you can still replace its program from afar | It is bad to find out when you need it |
| Look at the end dates and payments of what you added (a domain, outside services) | If the domain ends, the URL on that domain stops working |

## 6. Moving to a new version

**It keeps running even if you do not.** The version you deployed stays as it is. Move when a security fix is out, or when you want a new feature.

Steps:

1. "Settings" in the Console says "Version … is out". Read what changes.
2. If it changes a lot, first export everything.
3. Move. If you deployed by forking, "Sync fork" on GitHub. If you deployed by cloning, `git pull`, then `npx wrangler deploy` ([Deploying](install.md)).
4. See whether devices stay connected and values keep coming.

How it is protected:

- **HubShip does not rewrite itself.** All it can do is say that a new version is out. Moving to it is always done by a person's hand (someone who can get into GitHub or Cloudflare). Even if someone takes over the Console, they cannot replace what is inside.
- What is handed out is what is on the main branch of the repository. There is no signature for each version. It comes down to trusting the repository on GitHub.
- If the new version does not work, roll back to the version before from the history under "Deployments" in the Cloudflare dashboard. **It does not roll back by itself.**
- Moving to a new version does not cut off connected devices. The Console URL does not change either.
- The form of the data is only added to, never removed. Rolling back to the version before works.

> **There is no hurry. But do not leave it for too long**
> From outside, only URLs with a random part can be reached, and requests with a wrong URL or key are refused at the entrance. Cloudflare repairs what it runs on. So not moving does not become dangerous at once. Still, a security fix comes out for a reason. Look once a month.

## 7. Backups, and practising to restore them

| What you have | What it helps with | What it does not help with |
|---|---|---|
| Going back to an earlier moment (up to 30 days, for each Workspace) 【on trial: you can keep a moment and go back to it in the settings of the Workspace】 | You removed something by mistake, or broke a setting | You can no longer get into the account. More than 30 days ago. Values that came after that moment. **Going back "to just now" by time** (you get what was there 1–2 minutes before the time you asked for. If you keep the name of a moment before a large change, it goes back to exactly that) |
| An export (kept outside Cloudflare) | You can no longer get into the account. Moving | Values from after it. **Device URLs** (they are not in it) |

**Practise restoring it at least once.** A backup is only a backup if you can restore it.

1. Make a Workspace called "trial" and add one device and one Automation.
2. Export that Workspace.
3. Restore the file as a new Workspace. See whether the content is the same.
4. See for yourself that the device needs a new Device URL.
5. When you are done, remove both Workspaces.

Write down how long it took. If you had 50 devices, how many hours would it be? If that is too long, add devices with a Provisioning URL instead (auto-provisioning; after a restore they return by themselves).

## 8. People coming and going

| When | What to do |
|---|---|
| You add a person (when authentication is on) | Choose a role (admin, viewer) and make an invite link that works once. **Send it directly to that person** |
| Someone left, or lost a phone or computer they were given | Remove that person from the list. A screen they have open ends at once, too |
| The invite link was not used | It ends when its time is up. Make a new one |
| The Console URL may have leaked | Regenerate the URL in the Console. The old URL stops at once. Give the new URL to everyone |
| Nobody can get in any more | The Cloudflare account owner takes it back to the first state ([Deploying](install.md)) |

- While there is no authentication, people cannot be added. Whoever knows the Console URL can do everything.
- With authentication on, everyone authenticates with a passkey. A list shows each name, role and time of last sign-in. The last admin cannot be removed.
- With authentication on, who did what stays in the Events for 90 days.
- 【Undecided: which roles there are. What a viewer is shown. Whether what a person can do is set apart for each Workspace】

## 9. Changing URLs and keys

Change them now and then even if nothing leaked, so that you know how.

| URL or key | How to change it | What happens |
|---|---|---|
| Device URL | "Regenerate its Device URL" for that device in the Console. Put the new URL into the device | The old one stops working at once. The device does not connect until you put in the new one |
| Provisioning URL | Remove it and make a new one | Devices that are already provisioned are not affected |
| API key (for your own program, for an AI) | Remove it and make a new one. Correct the program that uses it | The old one stops working at once |
| Webhook URL | Regenerate it. Correct the URL at the service that calls | Until you do, that trigger does not start it |
| Secret | Make a new one at that service. Enter it into HubShip again. Remove the old one there | Until you enter it, that `call` fails |
| Passkey | Make one on the new phone or computer and remove that of the old one | — |
| The Console URL | Regenerate it in the Console | The old URL stops at once. Give the new URL to everyone |

It is hard to change the Device URL of a device far away (you have to go there). **If it leaked, regenerate it at once. If it did not, do not force it.**

## 10. What to do in trouble

### The Console does not open

1. Is the URL right (the Console URL you bookmarked)?
2. Does it open if you wait until 00:00 UTC? → The allowance at the entrance was used up. Look at the e-mail from Cloudflare.
3. Is Cloudflare down (Cloudflare's status page)?
4. The page opens but you cannot sign in → The passkey. Have another admin sign in. If nobody can, the Cloudflare account owner takes it back to the first state ([Deploying](install.md)).

### All devices went offline at once

| What to look at | What it tells you |
|---|---|
| Does the Console open? | If not, see above |
| Used today, in "Settings" | The requests to the Workspace or the rows written are used up |
| Are the devices on the same Wi-Fi, the same line? | Your own line. The access point |
| Did you just move to a new version, regenerate a Device URL, put a Workspace back to an earlier moment? | Something you did yourself |

### The free allowance is used up

1. For that day, wait (it comes back at 00:00 UTC). The devices hold on to their values and send them then.
2. When it is back, look at "the devices that use the most" in "Settings" at once. **Unless you put the cause right, today's will be used up, too.**
3. Stop the device that causes it (switch it off, or regenerate its Device URL).
4. If much of it belongs to no device, a URL or key has leaked and you are being flooded. Regenerate what leaked. On the paid plan, **look at the bill on Cloudflare's pages first** (it did not stop, it was billed. Chapter 9 of [Money and the free allowance](costs.md)).
5. If you simply use more than the allowance, use less (chapter 8 of [Money and the free allowance](costs.md)) or take the paid plan.

### Notifications no longer come

1. In the Console, press **"Send a test notification"** under "Notifications" (it goes only to the browser of whoever pressed it. Invited people can try it, too).
2. If it does not arrive, look at the permission for notifications in the browser. If you changed your phone or computer or installed the browser again, allow them again.
3. If it does arrive, look at the runs of the Automation (did it start?).

### Something is odd after moving to a new version

1. Roll back to the version before from the history under "Deployments" in the Cloudflare dashboard. If you deployed by cloning, going back to the commit before with Git and running `npx wrangler deploy` will do, too.
2. Write down what happened (Events, runs).

### You removed something by mistake

1. **Do nothing else. First export how it is now.**
2. Put the Workspace back to a moment before you removed it (up to 30 days ago). 【On trial: you can keep a moment and go back to it in the settings of the Workspace (just before something is removed, it keeps one by itself; the last 5). It was run on an account. To a moment whose name was kept, it goes back for certain. When asked for "so many minutes ago", it was 1–2 minutes off for a moment ago, and not off for a little over an hour ago. Devices that moved between Workspaces after that moment are set right to the Workspace they are in now. Devices added later are gone. If you want to rely on it, keep a backup for step 3 as well】
3. If you removed the whole Workspace, restore the backup as a new Workspace. The devices need new Device URLs.

### A URL or key has leaked

Chapter 8 of [Keeping it safe](security.md).

## 11. Handing it over, being away for long

### Handing it over

There are four things to hand over.

| What | How |
|---|---|
| The Cloudflare account | Add the new person to the account. Or hand over the account itself (change the e-mail address and the two-factor authentication) |
| The Console | With no authentication, hand over the Console URL, and have them regenerate the URL afterwards. With authentication on, add the new person as an admin, then remove yourself |
| The backups (exported files) | By hand |
| This page, and what is special about your installation (which device is where, what you added, the thresholds you chose) | Write it down. The names of the Automations and devices serve as notes, too |

Do not forget where the Secrets come from (the accounts at outside services).

### Being away for long

- Take a phone or computer with you that gets the notifications. Or add someone to watch it (as a viewer, when authentication is on).
- See that the estimate for the allowance is below half.
- Does what is dangerous unless it stops really stop inside the device (chapter 8 of [Making it hard to break](reliable.md))?
- Do not move to a new version while you are away.

## 12. Checklist for operating it

- [ ] Two-factor authentication on the Cloudflare account. If authentication is on, two or more admins
- [ ] The Console URL is bookmarked. An exported backup is outside Cloudflare
- [ ] A test notification arrived
- [ ] The Automation that notifies you when a device goes offline watches all devices
- [ ] E-mails from Cloudflare go to an e-mail address you read
- [ ] You chose a day of the week to look at "Settings"
- [ ] Once a month you export, and look for a new version
- [ ] You practised restoring it once
- [ ] You have the steps for trouble on paper or somewhere else (when the Console does not open, this page may not open either)
- [ ] You decided who takes over, and with what, if you are no longer there
