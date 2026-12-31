# Keeping it safe (draft)

What are you protecting? Where are the secrets? How do they usually leak, and what do you do then? This page tells you what HubShip protects, and **what you have to protect yourself.**

- **For people who use it.** The steps are in chapters 2 "Sign in for the first time" and 9 "Add more, and look after them" of [From beginning to end](tour.md).
- The page before: [Connecting a board](board.md)
- The full table of attacks and defences is in chapter 16 of the [draft of the specification](../spec.md).

On this page

- [1. What you are protecting](#1-what-you-are-protecting)
- [2. The kinds of secrets, and where they are](#2-the-kinds-of-secrets-and-where-they-are)
- [3. Treat a URL as a secret](#3-treat-a-url-as-a-secret)
- [4. How things usually leak](#4-how-things-usually-leak)
- [5. One Device URL for one device](#5-one-device-url-for-one-device)
- [6. Allow only what is needed](#6-allow-only-what-is-needed)
- [7. What must not move by itself](#7-what-must-not-move-by-itself)
- [8. What to do when something has leaked](#8-what-to-do-when-something-has-leaked)
- [9. What HubShip cannot protect](#9-what-hubship-cannot-protect)
- [10. Checklist](#10-checklist)

## 1. What you are protecting

| What | If it is broken |
|---|---|
| **Moving things** | A stranger opens the lock, turns on the heating, opens the valve |
| **That values are true** | Automations run on false values. You can no longer trust the records |
| **What the values say** | People learn when you are at home, or how many visitors the shop had |
| **The free allowance** | Someone floods it, the day's allowance is used up, and nothing works until the next day |

Even a single thermometer shows when nobody is home. What you protect is not the worth of the device, but **what can be learned from it** and **what can be moved from it.**

## 2. The kinds of secrets, and where they are

| Secret | Who has it | What it can do | If it is lost, if it leaks |
|---|---|---|---|
| **The Cloudflare account** | The Cloudflare account owner | Everything | Get it back the way Cloudflare says. **Turn on two-factor authentication beforehand** |
| **The Console URL** | Everyone who uses the Console (the same one) | While there is no authentication, everything. With authentication on, the URL alone does nothing | Regenerate it in the Console. If it is lost, the Cloudflare account owner takes it back to the first state ([Deploying](install.md)) |
| **Passkey** (when authentication is on: admins, viewers) | A phone, a computer, a security key | What that person's role can do | Another admin removes the person and adds them again. If nobody can get in, go back to the first state |
| **The Console URL** | A bookmark | Only shows the page for signing in (that takes a passkey) | 【Undecided: how to change the Console URL. Decided together with how to deploy】 |
| **A Device URL** | The program of the device | Pretend to be that device. Read the desired state and Commands for it | Regenerate it in the Console |
| **A Provisioning URL** | The program before you hand it out | Provision devices, up to the number you set | Remove it and make a new one |
| **A Webhook URL** | The outside service that calls | Trigger that Automation | Regenerate it |
| **An API key** (for your own program, for an AI) | Your own program, the AI | View that Workspace (and control devices) | Remove it and make a new one |
| **A Secret** (the key of another service) | Inside HubShip (encrypted) | Use that service | Make a new one at that service |
| **An invite link** (when a person is added) | The person you add | Once: make a passkey as that person | Make a new one (the old one stops working) |

**Each is shown only once.** HubShip keeps only a mark to check it by (a hash). Even if someone reads the inside of HubShip, no URL or key comes out. Secrets are kept encrypted, and the encryption key that decrypts them is kept elsewhere.

## 3. Treat a URL as a secret

HubShip has no fixed entrance (`/login`, `/api`) at all. Every path begins with a long random text, and **every unknown path gets the same answer: "not there".** From outside, nobody can even see that it exists.

In return, **showing a URL is showing a secret.**

- Do not let a Device URL (it holds the secret random part) appear in screenshots, videos or questions you post.
- The Console URL alone does not let anyone in (a passkey is needed). Still, do not spread it. Whoever knows it can flood the page for signing in.

> **Why is the secret in the URL?**
> Even a small microcontroller can connect with one URL and nothing else. No steps to say who it is, and no login. In return, you have to treat the URL as a secret.

## 4. How things usually leak

| How it leaks | How to prevent it |
|---|---|
| A program with a URL or key in it was put on GitHub | Keep URLs and keys in a separate file and do not upload it. If it happened, **regenerate them instead of deleting the file** (the history keeps it) |
| A URL was in a screenshot or a video | Cover the URL before you take it |
| The same Device URL is in all devices | If it is read from one, all are lost. Chapter 5 |
| The Device URL is still in a device you gave away | Before you let go of it, regenerate its Device URL in the Console or remove the device |
| An invite link, or the Console URL, was posted where everybody sees it | One invite link for one person. Send it directly. Give the Console URL only to the people who use it |
| An API key that can control is in the JavaScript of your page | Everyone who sees the page can read the API key. Use an API key that can only view. Chapter 6 |
| The password of the Wi-Fi leaked along with it | When you publish a program, take out the name and password of the Wi-Fi, too |

## 5. One Device URL for one device

Each device has a different Device URL. **If the Device URL of one leaks, the others can be neither seen nor changed.** You also regenerate only that one.

When you want to put the same program into many devices, use a **Provisioning URL.** Only the Provisioning URL is in the program. When a device runs for the first time, it receives a Device URL of its own and remembers it.

| How a Provisioning URL is protected | |
|---|---|
| Number of devices | Up to the number you set |
| Time limit | Up to 30 days |
| A person's approval | You can make devices wait. Until you approve, no values go in |
| Taking another's place | If something comes under the name of a device that already has a Device URL, it **gets none.** "It wants to come back" stays among the Events |

## 6. Allow only what is needed

| Whom | How to keep it narrow |
|---|---|
| People who use the Console | While there is no authentication, all of them can do everything. With authentication on, they are set apart by role (admin, viewer)【Undecided: which roles there are; whether they are set apart for each Workspace】 |
| Your own programs | An API key is for one Workspace only, and only for viewing or controlling. It has a limit for each day. It cannot add, remove or touch Automations |
| An AI | With an API key for viewing, everything it wants to move becomes a request to a person |
| Outside services | A Webhook URL can only trigger its Automation. If you have the signature of the sender checked, the URL alone is not enough |
| What an Automation calls | Only hosts an admin allowed. Only an admin can make such an Automation |

Do not give "control and change" to someone who only needs to look. Whoever has it can even replace the programs of devices.

## 7. What must not move by itself

A door lock, heating, a valve, a new program for a device. Give these the mark **"Manual only".**

- Automations, your own programs and AIs can no longer move them.
- When a person does it, the Console asks once more.
- Even if a Webhook URL or an API key leaks, these do not move.

**Assume that a URL or key will leak, and put what would hurt most where a URL or key alone cannot move it.**

## 8. What to do when something has leaked

| What leaked | What to do | After that |
|---|---|---|
| A Device URL | Regenerate it in the Console. The old one stops working at once | Put the new URL into the device. Doubt the values from the time it was out. You can remove strange ones |
| A Provisioning URL | Remove it | Look among the Events for unknown devices that were provisioned. Remove them |
| An API key (for your own program, for an AI), a Webhook URL | Remove it and make a new one | See what was done with it by "who moved it" among the Events |
| The passkey of a person (when authentication is on) | Remove the person from the list. Their open pages end at once, too | Add them again |
| Your own passkey (you lost the phone or computer) | Sign in with another passkey and remove the lost one | — |
| The Cloudflare account | At Cloudflare, change the password and set up two-factor authentication again | Change every URL and key inside |

"Who moved it" (a person, an app, an Automation) stays among the Events for 90 days. The name of a person stays when authentication is on.

## 9. What HubShip cannot protect

- **Someone getting into the Cloudflare account.** They can see and change everything. Turn on two-factor authentication.
- **Someone knowing the Worker URL and flooding it.** Requests with a wrong URL or key are refused without waking the Workspace inside, so only the allowance at the entrance goes down. But it does go down. At the free `workers.dev` URL you cannot add rules that stop them earlier (with a domain of your own, you can). **On the free plan, it just stops for that day. On the paid plan, the number of refusals goes straight onto the bill.** (There is a case of 110 dollars in 5 minutes. A spending limit of 5 dollars had been set, but it took effect 12 minutes later, at 22 times the limit. See chapter 9 of [Money and the free allowance](costs.md).)
- **Someone taking the device itself.** They can read the Device URL and the password of the Wi-Fi in it. For devices outdoors, assume that they leak (one Device URL for one device, and you can regenerate it any time).
- **A device that lies.** If the Device URL is right, the value goes in.
- **An AI with an API key for viewing and controlling being tricked.** The name or the reported state of a device may hold text that looks like instructions to an AI. What protects you is giving it only an API key for viewing, and the mark "Manual only".
- **Those who hand HubShip out being broken into.** What is handed out is what is on the main branch of the repository on GitHub. There is no signature for each version. If the repository is broken into, that cannot be prevented. This is why HubShip does not move to a new version by itself, and whoever deployed it decides whether to move.

## 10. Checklist

- [ ] Two-factor authentication is on for the Cloudflare account
- [ ] You made passkeys on two or more phones or computers
- [ ] You bookmarked the Console URL and posted it nowhere
- [ ] Each device has a different Device URL (or gets its own through a Provisioning URL)
- [ ] No program with a URL or key in it is in a public place
- [ ] If authentication is on, each person has only the role they need
- [ ] What must not move by itself has the mark "Manual only"
- [ ] An API key in your own page can only view
- [ ] You made the Device URLs of devices you gave away or gave back stop working

Next: [More devices](fleet.md)
