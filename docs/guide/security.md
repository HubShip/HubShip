# Keeping it safe (draft)

What are you protecting? Where are the secrets? How do they usually leak, and what do you do then? This page tells you what HubShip protects, and **what you have to protect yourself.**

- **For people who use it.** The steps are in chapters 2 "Sign in for the first time" and 9 "Add more, and look after them" of [From beginning to end](tour.md).
- The page before: [Connecting a board](board.md)
- The full table of attacks and defences is in chapter 16 of the [draft of the specification](../spec.md).

On this page

- [1. What you are protecting](#1-what-you-are-protecting)
- [2. The kinds of secrets, and where they are](#2-the-kinds-of-secrets-and-where-they-are)
- [3. An address is a key](#3-an-address-is-a-key)
- [4. How things usually leak](#4-how-things-usually-leak)
- [5. One key for one device](#5-one-key-for-one-device)
- [6. Allow only what is needed](#6-allow-only-what-is-needed)
- [7. What must not move by itself](#7-what-must-not-move-by-itself)
- [8. What to do when something has leaked](#8-what-to-do-when-something-has-leaked)
- [9. What HubShip cannot protect](#9-what-hubship-cannot-protect)
- [10. Checklist](#10-checklist)

## 1. What you are protecting

| What | If it is broken |
|---|---|
| **Moving things** | A stranger opens the lock, turns on the heating, opens the valve |
| **That values are true** | Rules run on false values. You can no longer trust the records |
| **What the values say** | People learn when you are at home, or how many visitors the shop had |
| **The free allowance** | Someone floods it, the day's allowance is used up, and nothing works until the next day |

Even a single thermometer shows when nobody is home. What you protect is not the worth of the device, but **what can be learned from it** and **what can be moved from it.**

## 2. The kinds of secrets, and where they are

| Secret | Who has it | What it can do | If it is lost, if it leaks |
|---|---|---|---|
| **The Cloudflare account** | The owner of the Cloudflare account | Everything | Get it back the way Cloudflare says. **Turn on two-factor authentication beforehand** |
| **The console URL** | Everyone who uses the console (the same one) | While there is no authentication, everything. With authentication on, the URL alone does nothing | Make it anew in the console. If it is lost, the owner of the Cloudflare account takes it back to the first state ([Installing](install.md)) |
| **Passkey** (when authentication is on: admins, viewers) | A phone, a computer, a security key | What that person's role can do | Another admin removes the person and adds them again. If nobody can get in, go back to the first state |
| **The address of the screen** | A bookmark | Only shows the page for signing in (that takes a passkey) | 【Undecided: how to change the address. Decided together with how to install】 |
| **The key of a device** | The program of the device | Pretend to be that device. Read instructions to it | Give it a new key on the screen |
| **A joining key** | The program before you hand it out | Add devices, up to the number you set | Remove it and make a new one |
| **The key of a Workflow** | The outside service that calls | Set off what starts that Workflow | Make a new one |
| **The key of an app**, of an AI | Your own program, the AI | See that place (and move things) | Remove it and make a new one |
| **A stored Secret** (the key of an outside service) | Inside HubShip (encrypted) | Use that service | Make a new one at that service |
| **A registration URL** (when a person is added) | The person you add | Once: make a passkey as that person | Make a new one (the old one stops working) |

**Each is shown only once.** HubShip keeps only a mark to check it by (a hash). Even if someone reads the inside of HubShip, no key comes out. Stored Secrets are kept encrypted, and the key to decrypt them is kept elsewhere.

## 3. An address is a key

HubShip has no fixed entrance (`/login`, `/api`) at all. Every path begins with a long random text, and **every unknown path gets the same answer: "not there".** From outside, nobody can even see that it exists.

In return, **showing an address is showing a key.**

- Do not let the address of a device (it holds the key) appear in screenshots, videos or questions you post.
- The address of the screen is not a key (a passkey is needed). Still, do not spread it. Whoever knows it can flood the page for signing in.

> **Why is the key in the address?**
> Even a small microcontroller can connect with one address and nothing else. No steps to say who it is, and no login. In return, you have to treat the address like a key.

## 4. How things usually leak

| How it leaks | How to prevent it |
|---|---|
| A program with the key in it was put on GitHub | Keep the key in a separate file and do not upload it. If it happened, **change the key instead of deleting the file** (the history keeps it) |
| The address was in a screenshot or a video | Cover the address before you take it |
| The same key is in all devices | If it is read from one, all are lost. Chapter 5 |
| The key is still in a device you gave away | Before you let go of it, give it a new key on the screen or remove it |
| A registration URL, or the console URL, was posted where everybody sees it | One registration URL for one person. Send it directly. Give the console URL only to the people who use it |
| The key of an app that can move things is in the JavaScript of your page | Everyone who sees the page can read the key. Use a key that can only look. Chapter 6 |
| The password of the Wi-Fi leaked along with it | When you publish a program, take out the name and password of the Wi-Fi, too |

## 5. One key for one device

Each device has a different key. **If the key of one leaks, the others can be neither seen nor changed.** You also change only that one.

When you want to put the same program into many devices, use a **joining key.** Only the joining key is in the program. When a device runs for the first time, it receives a key of its own and remembers it.

| How a joining key is protected | |
|---|---|
| Number of devices | Up to the number you set |
| Time limit | Up to 30 days |
| A person's yes | You can make devices wait. Until you say yes, no values go in |
| Taking another's place | If something comes under the name of a device that already has a key, it **gets none.** "It wants to come back" stays among the Events |

## 6. Allow only what is needed

| Whom | How to keep it narrow |
|---|---|
| People who use the console | While there is no authentication, all of them can do everything. With authentication on, they are set apart by role (admin, viewer)【Undecided: which roles there are; whether they are set apart for each Namespace】 |
| Your own programs | The key of an app is for one place only, and only for looking or using. It has a limit for each day. It cannot add, remove or touch Workflows |
| An AI | With a key for looking, everything it wants to move becomes a request to a person |
| Outside services | The key of a Workflow can only set off what starts it. If you have the signature of the sender checked, the key alone is not enough |
| What a Workflow calls | Only hosts an admin allowed. Only an admin can make such a Workflow |

Do not give "use and change" to someone who only needs to look. Whoever has it can even replace the programs of devices.

## 7. What must not move by itself

A door lock, heating, a valve, a new program for a device. Give these the mark **"Only by hand".**

- Workflows, your own programs and AIs can no longer move them.
- When a person does it, the screen asks once more.
- Even if the key of a Workflow or an app leaks, these do not move.

**Assume that a key will leak, and put what would hurt most where a key alone cannot move it.**

## 8. What to do when something has leaked

| What leaked | What to do | After that |
|---|---|---|
| The key of a device | Give it a new key on the screen. The old one stops working at once | Put the new key into the device. Doubt the values from the time it was out. You can remove strange ones |
| A joining key | Remove it | Look among the Events for unknown devices that joined. Remove them |
| The key of an app, an AI, a Workflow | Remove it and make a new one | See what was done with it by "who moved it" among the Events |
| The passkey of a person (when authentication is on) | Remove the person from the list. Their open pages end at once, too | Add them again |
| Your own passkey (you lost the device) | Sign in with another passkey and remove the lost one | — |
| The Cloudflare account | At Cloudflare, change the password and set up two-factor authentication again | Change every key inside |

"Who moved it" (a person, an app, a Workflow) stays among the Events for 90 days. The name of a person stays when authentication is on.

## 9. What HubShip cannot protect

- **Someone getting into the Cloudflare account.** They can see and change everything. Turn on two-factor authentication.
- **Someone knowing the address and flooding it.** Requests with a wrong key are refused without waking the place inside, so only the allowance at the entrance goes down. But it does go down. At the free address you cannot add rules that stop them earlier (with a domain of your own, you can). **On the free plan, it just stops for that day. On the paid plan, the number of refusals goes straight onto the bill.** (There is a case of 110 dollars in 5 minutes. A spending limit of 5 dollars had been set, but it took effect 12 minutes later, at 22 times the limit. See chapter 9 of [Money and the free allowance](costs.md).)
- **Someone taking the device itself.** They can read the key and the password of the Wi-Fi in it. For devices outdoors, assume that they leak (one key for one device, and you can change it any time).
- **A device that lies.** If the key is right, the value goes in.
- **An AI with a key for looking and using being tricked.** The name or the State of a device may hold text that looks like instructions to an AI. What protects you is giving it only a key for looking, and the mark "Only by hand".
- **Those who hand HubShip out being broken into.** What is handed out is what is on the main branch of the repository on GitHub. There is no signature for each version. If the repository is broken into, that cannot be prevented. This is why HubShip does not move to a new version by itself, and whoever installed it decides whether to move.

## 10. Checklist

- [ ] Two-factor authentication is on for the Cloudflare account
- [ ] You made passkeys on two or more devices
- [ ] You bookmarked the address of the screen and posted it nowhere
- [ ] Each device has a different key (or gets its own with a joining key)
- [ ] No program with a key in it is in a public place
- [ ] If authentication is on, each person has only the role they need
- [ ] What must not move by itself has the mark "Only by hand"
- [ ] A key in your own page can only look
- [ ] You removed the keys of devices you gave away or gave back

Next: [More devices](fleet.md)
