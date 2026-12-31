# Taking it out, stopping, moving (draft)

The values and settings you have gathered are yours. You can put them into a file at any time. This page explains what you can take out, and what you cannot, when you make a backup, move to another account, stop, or change to another system.

- **For people who use it.** The steps are in chapter 11 "Take it out, and stop" of [From beginning to end](tour.md).
- The page before: [Money and the free allowance](costs.md)
- 【Undecided: how to install, how to remove, how to change the address. Decided together with how to install】

On this page

- [1. Four occasions for taking it out](#1-four-occasions-for-taking-it-out)
- [2. What can be exported, and what cannot](#2-what-can-be-exported-and-what-cannot)
- [3. Making a backup](#3-making-a-backup)
- [4. When you removed something by mistake](#4-when-you-removed-something-by-mistake)
- [5. Putting it back](#5-putting-it-back)
- [6. Moving to another account](#6-moving-to-another-account)
- [7. Stopping](#7-stopping)
- [8. Changing to another system](#8-changing-to-another-system)
- [9. If HubShip does not go on](#9-if-hubship-does-not-go-on)
- [10. Checklist](#10-checklist)

## 1. Four occasions for taking it out

| When | What to use |
|---|---|
| You want to look at the values in a spreadsheet or another tool | CSV (for each Dataset) |
| You want a backup. You want to give a place to someone | An export (one place, or everything) |
| You want to move to another Cloudflare account | An export of everything, and putting it back |
| You removed or broke something by mistake | Going back to an earlier moment |

## 2. What can be exported, and what cannot

An export is one file. Each line holds one JSON object. People can read it.

| What is in it | What is not | Why not |
|---|---|---|
| Places, devices (name, tags, State) | **Keys of devices, joining keys, keys of Workflows, keys of apps** | HubShip does not have the keys themselves (only a mark to check them by). The mark belongs to the account it is installed in |
| Datasets and values (single values, summaries) | **Passkeys** | They belong to the address of the screen. They do not work at another address |
| Desired state, Workflows, Boards | **Stored Secrets** | So that the keys of outside services do not leak if the file does |
| Events, notices | Which browsers get notices | That belongs to a browser and an address together |
| Files you put there (pictures, programs) | | |

**The file holds all your values and settings.** There are no keys in it, but everything else can be read. Take care where you keep it.

## 3. Making a backup

- "Take everything out" in "Everything" on the screen. For one place only, export it in "This place". When authentication is on, only an admin can do it.
- When: before a large change (removing many devices, removing a place, moving to a new version). Besides that, regularly, for example once a month.
- Keep the backup outside Cloudflare, in case you can no longer get into the account.

> **What a backup does not bring back**
> When you put a backup back, the devices do not connect as they are. It holds no keys, so they need new ones (chapter 5). "I have a backup, so all is well at once" is not true. If your devices are far away, add them with a **joining key.** That makes it easier.

## 4. When you removed something by mistake

Each place can **go back to any moment of the last 30 days.** You do not need a backup for that. It uses the record that Cloudflare keeps for each storage.

| | Going back to an earlier moment | Putting a backup back |
|---|---|---|
| Do you need a backup? | No | Yes |
| Keys of devices | **They go on working** | New keys are needed |
| Where it goes | The same place. Values that came after that moment are gone | Into a new place |
| How far back | 30 days | The day of the backup |
| If you cannot get into the account | It cannot be used | It can |

When you notice a mistake, **first export how it is now,** then go back. You may want the values in between afterwards.

## 5. Putting it back

| What | When it is possible | Why |
|---|---|---|
| **Everything** | Only into a newly installed HubShip with nothing in it | So that two histories do not mix |
| **One place** | Any time. It is added as a new place | The original stays as it is |

- A file that is cut short or out of order is refused, and nothing is left behind. It is never put back by half.
- What a newer version exported cannot be put back into an older one.
- After putting it back, **the devices need new keys.**

| How the devices were added | Afterwards |
|---|---|
| One by one | Make a new key for each on the screen and put it into the device |
| With a joining key | Make a new joining key and put it into the devices (or hand it out). Each device **returns to its own entry by itself** (name, tags and records go on) |

Add people again. Enter Secrets again. Allow notices again.

## 6. Moving to another account

The address changes. **The devices do not know the new address.** That is the most work.

1. Install HubShip in the new account and open the console ([Installing](install.md)).
2. Export everything from the old HubShip.
3. Put it back into the new one.
4. Enter the Secrets again. Add people again.
5. Put the new address and new keys into the devices. **Do not remove the old HubShip yet.**
   - For devices far away, hand out a program with the new address from the old HubShip ([Updating the programs of devices](updating-devices.md)). Spread it little by little.
6. When all devices talk with the new one, remove the old one.

Values that went into the old one between steps 2 and 5 are not in the new one. If you mind, take them out of the old one as CSV after step 5.

> **Do not burn the address into the device**
> If the program of the device keeps the address and the key where they can be rewritten (in its settings), and takes them as desired state, you need not build a new program when you move. 【Undecided: whether the library does this】

## 7. Stopping

1. Export what you need (values as CSV, too).
2. Stop the devices (switch them off, or give them a program that does not send). Otherwise they go on sending to someone who is not there.
3. Remove the Worker of HubShip from the Cloudflare account. **Everything in it is lost.** 【Undecided: how to remove it】
4. If you registered the address of HubShip with outside services, remove it there. Renew or remove, at those services, the keys you had stored.

You need not remove the Cloudflare account. Remove only what was made for HubShip (the Worker and its storage).

## 8. Changing to another system

You have more devices now, or have to follow a company system, and move to another service or to one you built yourself.

| What | Can it move? |
|---|---|
| Values | From CSV or the export. Time, device and name are with them |
| The list of devices, names, tags | From the export. Change the form to what the other side needs |
| Workflows | **Not as they are.** You can read the settings (JSON) and see what they did. Build them again there. First see whether the other side has "judged by how long it lasted" and "when it is over" |
| The program of a device | Rewrite the part that communicates |

**From the beginning, keep the part that communicates in one place in the program.** Separate "measure" and "move" from "send" and "receive". With the library, they are separate. When you move, you only rewrite where the library is called.

| HubShip | What other services often call it |
|---|---|
| Desired state and State | Device shadow, device twin (desired / reported) |
| Command | Direct method, job, RPC |
| Event | Event, a kind of telemetry |
| Dataset | A table in a time-series database, a channel |
| Workflow | Rule, rule engine |
| Joining key | Provisioning, fleet enrolment |
| Tag | Group, tag, attribute |

The order of switching is the same as in chapter 6. **Keep the old one, and move to the new one little by little.**

## 9. If HubShip does not go on

There is no operated service behind HubShip. Even if its makers stop:

- **What you installed keeps running.** What runs it is Cloudflare, in your own account.
- No new versions come any more, and no security fixes.
- You can export at any time.
- The program is public. You can also repair it yourself.

Cloudflare may change its prices or its free allowance. Then read what Cloudflare tells you, and decide whether to pay, use less or move.

## 10. Checklist

- [ ] You exported before a large change
- [ ] The backup is outside Cloudflare
- [ ] Devices were added with a joining key (they can return by themselves)
- [ ] In the program of the device, the part that communicates is in one place
- [ ] Before you stopped, you stopped the devices
- [ ] When moving, you kept the old one until the end

Next: [When things go wrong](pitfalls.md) (for when you need it)
