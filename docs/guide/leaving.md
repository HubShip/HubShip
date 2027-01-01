# Taking it out, stopping, moving (draft)

The values and settings you have gathered are yours. You can put them into a file at any time. This page explains what you can take out, and what you cannot, when you make a backup, move to another account, stop, or change to another system.

- **For people who use it.** The steps are in chapter 11 "Take it out, and stop" of [From beginning to end](tour.md).
- The page before: [Money and the free allowance](costs.md)
- How to deploy, update and remove the Worker is in [Deploying](install.md). The URL of the Worker comes from its name and the subdomain. Change the name and the URL changes: the URLs in your devices must be put in again, and passkeys stop working.

On this page

- [1. Four occasions for taking it out](#1-four-occasions-for-taking-it-out)
- [2. What can be exported, and what cannot](#2-what-can-be-exported-and-what-cannot)
- [3. Making a backup](#3-making-a-backup)
- [4. When you removed something by mistake](#4-when-you-removed-something-by-mistake)
- [5. Restoring](#5-restoring)
- [6. Moving to another account](#6-moving-to-another-account)
- [7. Stopping](#7-stopping)
- [8. Changing to another system](#8-changing-to-another-system)
- [9. If HubShip does not go on](#9-if-hubship-does-not-go-on)
- [10. Checklist](#10-checklist)

## 1. Four occasions for taking it out

| When | What to use |
|---|---|
| You want to look at the values in a spreadsheet or another tool | CSV (for each Dataset) |
| You want a backup. You want to give a Workspace to someone | An export (one Workspace, or everything) |
| You want to move to another Cloudflare account | An export of everything, and restoring it |
| You removed or broke something by mistake | Going back to an earlier moment |

## 2. What can be exported, and what cannot

An export is one file. Each line holds one JSON object. People can read it.

| What is in it | What is not | Why not |
|---|---|---|
| Workspaces, devices (name, tags, reported state) | **Device URLs, Provisioning URLs, Webhook URLs, API keys** | HubShip does not have the URLs and keys themselves (only a mark to check them by). The mark belongs to the account it is deployed to |
| Datasets and values (raw data, hourly aggregates) | **Passkeys** | They belong to the Worker URL. They do not work at another URL |
| Desired state, Automations, Boards | **Secrets** | So that the keys of other services do not leak if the file does |
| Events, notifications | Which browsers get notifications | That belongs to a browser and a Worker URL together |
| Files you put there (pictures, programs) | | |

**The file holds all your values and settings.** There are no URLs or keys in it, but everything else can be read. Take care where you keep it.

## 3. Making a backup

- "Export everything" in "Settings" in the Console. For one Workspace only, export it in "This Workspace". When authentication is on, only an admin can do it.
- When: before a large change (removing many devices, removing a Workspace, moving to a new version). Besides that, regularly, for example once a month.
- Keep the backup outside Cloudflare, in case you can no longer get into the account.

> **What a backup does not bring back**
> When you restore a backup, the devices do not connect as they are. It holds no Device URLs, so they need new ones (chapter 5). "I have a backup, so all is well at once" is not true. If your devices are far away, add them with a **Provisioning URL.** That makes restoring easier.

## 4. When you removed something by mistake

Each Workspace can **go back to any moment of the last 30 days.** You do not need a backup for that. It uses the record that Cloudflare keeps for each storage.

| | Going back to an earlier moment | Restoring a backup |
|---|---|---|
| Do you need a backup? | No | Yes |
| Device URLs | **They go on working** | New ones are needed |
| Where it goes | The same Workspace. Values that came after that moment are gone | Into a new Workspace |
| How far back | 30 days | The day of the backup |
| If you cannot get into the account | It cannot be used | It can |

When you notice a mistake, **first export how it is now,** then go back. You may want the values in between afterwards.

## 5. Restoring

| What | When it is possible | Why |
|---|---|---|
| **Everything** | Only into a newly deployed HubShip with nothing in it | So that two histories do not mix |
| **One Workspace** | Any time. It is added as a new Workspace | The original stays as it is |

- A file that is cut short or out of order is refused, and nothing is left behind. It is never restored by half.
- What a newer version exported cannot be restored into an older one.
- After restoring, **the devices need new Device URLs.**

| How the devices were added | Afterwards |
|---|---|
| One by one | Regenerate the Device URL of each in the Console and put it into the device |
| With a Provisioning URL | Make a new Provisioning URL and put it into the devices (or hand it out). Each device **returns to its own entry by itself** (name, tags and records go on) |

Add people again. Enter Secrets again. Allow notifications again.

## 6. Moving to another account

The Worker URL changes. **The devices do not know the new URL.** That is the most work.

1. Deploy HubShip to the new account and open the Console ([Deploying](install.md)).
2. Export everything from the old HubShip.
3. Restore it into the new one.
4. Enter the Secrets again. Add people again.
5. Put the new Device URLs into the devices (both the hostname and the path are new). **Do not remove the old HubShip yet.**
   - For devices far away, hand out a program with the new Device URL from the old HubShip ([Updating the programs of devices](updating-devices.md)). Use a staged rollout.
6. When all devices report to the new one, remove the old one.

Values that went into the old one between steps 2 and 5 are not in the new one. If you mind, take them out of the old one as CSV after step 5.

> **Do not burn the URL into the device**
> If the program of the device keeps its Device URL where it can be rewritten (in its settings), and takes it as desired state, you need not build a new program when you move. 【Undecided: whether the library does this】

## 7. Stopping

1. Export what you need (values as CSV, too).
2. Stop the devices (switch them off, or give them a program that does not send). Otherwise they go on sending to someone who is not there.
3. Remove the Worker of HubShip in the Cloudflare dashboard (if you deployed from a clone, `npx wrangler delete` works too). **Everything in it is lost.** Deploying again under the same name does not bring it back.
4. If you registered a URL of HubShip (a Webhook URL, for example) with outside services, remove it there. Renew or remove, at those services, the keys you had stored as Secrets.

You need not remove the Cloudflare account. Remove only what was made for HubShip (the Worker and its storage).

## 8. Changing to another system

You have more devices now, or have to follow a company system, and move to another service or to one you built yourself.

| What | Can it move? |
|---|---|
| Values | From CSV or the export. Time, device and field are with them |
| The list of devices, names, tags | From the export. Change the form to what the other side needs |
| Automations | **Not as they are.** You can read the settings (JSON) and see what they did. Build them again there. First see whether the other side has a duration (it triggers only after the condition has lasted) and "on clear" (what to do when the condition has ended) |
| The program of a device | Rewrite the part that communicates |

**From the beginning, keep the part that communicates in one place in the program.** Separate "measure" and "move" from "send" and "receive". With the library, they are separate. When you move, you only rewrite where the library is called.

| HubShip | What other services often call it |
|---|---|
| Desired state and reported state | Device shadow, device twin (desired / reported) |
| Command | Direct method, job, RPC |
| Event | Event, a kind of telemetry |
| Dataset | A table in a time-series database, a channel |
| Automation | Rule, rule engine |
| Provisioning URL | Provisioning, fleet enrolment |
| Tag | Group, tag, attribute |

The order of switching is the same as in chapter 6. **Keep the old one, and move to the new one little by little.**

## 9. If HubShip does not go on

There is no operated service behind HubShip. Even if its makers stop:

- **What you deployed keeps running.** What runs it is Cloudflare, in your own account.
- No new versions come any more.
- You can export at any time.
- The program is public. You can also repair it yourself.

Cloudflare may change its prices or its free allowance. Then read what Cloudflare tells you, and decide whether to pay, use less or move.

## 10. Checklist

- [ ] You exported before a large change
- [ ] The backup is outside Cloudflare
- [ ] Devices were added with a Provisioning URL (after a restore they can return by themselves)
- [ ] In the program of the device, the part that communicates is in one place
- [ ] Before you stopped, you stopped the devices
- [ ] When moving, you kept the old one until the end

Next: [When things go wrong](pitfalls.md) (for when you need it)
