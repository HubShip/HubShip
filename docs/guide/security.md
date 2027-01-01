# Handling URLs and keys (draft)

Every way into HubShip is a URL with a random part in it. This page tells you which URLs and keys there are, what each can do, what to do when one gets out, and when to turn authentication on.

- **For people who use it.** The steps are in chapters 2 "Sign in for the first time" and 9 "Add more, and look after them" of [From beginning to end](tour.md).
- The page before: [Connecting a board](board.md)
- The full table is in chapter 16 of the [draft of the specification](../spec.md).

On this page

- [1. The only way in is a URL with a random part](#1-the-only-way-in-is-a-url-with-a-random-part)
- [2. The kinds of URLs and keys](#2-the-kinds-of-urls-and-keys)
- [3. How to handle URLs](#3-how-to-handle-urls)
- [4. When one gets out, regenerate it](#4-when-one-gets-out-regenerate-it)
- [5. When to turn authentication on](#5-when-to-turn-authentication-on)
- [6. "Manual only" for what must not move by mistake](#6-manual-only-for-what-must-not-move-by-mistake)
- [7. What lies outside HubShip](#7-what-lies-outside-hubship)
- [8. Checklist](#8-checklist)

## 1. The only way in is a URL with a random part

HubShip has no fixed entrance (`/login`, `/api`) at all. Every path begins with a long random text, and **every unknown path gets the same answer: "not there".** From outside, one can tell that a Worker is there, but not what is in it.

A request from outside ends in one of three places. **"Refused" and "does not reach" are different things.**

| Where it ends | What happens | What is counted |
|---|---|---|
| **Refused at the entrance** (the URL or key is wrong) | The entrance (the Worker of HubShip) looks only at the URL and answers "not there". It does not read what was sent. **It does not reach the Workspace.** No value or setting is read or written, and nothing stays among the Events | One at the entrance |
| **Reaches the Workspace and is refused there** (the URL is right, but there are too many requests, the number of devices is full, and so on) | The Workspace refuses it. No value goes in | One at the entrance and one at the Workspace |
| **Reaches the Workspace and is taken** | The value goes in. Automations run | One at the entrance, one at the Workspace, and the rows written |

Someone who does not know a URL **can come as far as the entrance, but does not reach the inside.** A request refused at the entrance is still counted at the entrance. On the paid plan it goes onto the bill (chapter 9 of [Money and the free allowance](costs.md)).

The rest of how it is made:

- Cloudflare looks after what it all runs on. You look after only your own URLs and keys.
- There is a separate URL or key for each purpose. One of them can do only what its kind can do (chapter 2).
- Each can be made anew. The old one stops working at once (chapter 4).
- You can add authentication with passkeys to the Console and to the page for looking at values (chapter 5).

> **Why is it in the URL?**
> Even a small microcontroller can connect with one URL and nothing else. No steps to say who it is, and no login. In return, a URL is something you do not show to people.

## 2. The kinds of URLs and keys

| URL or key | Who has it | What it can do | How to make it anew |
|---|---|---|---|
| **The Console URL** | Everyone who uses the Console (the same one) | While there is no authentication, everything. With authentication on, a passkey is needed as well to get in | Regenerate it in the Console. If it is lost, the Cloudflare account owner takes it back to the first state ([Deploying](install.md)) |
| **Passkey** (when authentication is on: admins, viewers) | A phone, a computer, a security key | What that person's role can do | An admin removes the person and adds them again. If nobody can get in, go back to the first state |
| **A Device URL** | The program of the device | As that one device: send values, and receive the desired state and Commands | Regenerate it in the Console |
| **A Provisioning URL** | The program before you hand it out | Provision devices, up to the number you set | Remove it and make a new one |
| **A Webhook URL** | The outside service that calls | Trigger that Automation | Regenerate it |
| **An API key** (for your own program, for an AI) | Your own program, the AI | View that Workspace (and control devices) | Remove it and make a new one |
| **A Secret** (the key of another service) | Inside HubShip (encrypted) | Use that service | Make a new one at that service |
| **An invite link** (when a person is added) | The person you add | Once: make a passkey as that person | Make a new one (the old one stops working) |

**Each is shown only once.** HubShip keeps only a mark to check it by (a hash). Secrets are kept encrypted.

## 3. How to handle URLs

- **Do not put a program with a URL or key in it in a public place (such as GitHub).** Keep URLs and keys in a separate file.
- Do not let a URL appear in screenshots or videos.
- **Each device has a different Device URL.** The URL of one device can do only what concerns that one device. When you put the same program into many devices, use a Provisioning URL. When a device runs for the first time, it receives a Device URL of its own and remembers it ([More devices](fleet.md)).
- An API key in the JavaScript of your own page should be one that can only view. Everyone who sees the page can read the key.
- When you let go of a device, regenerate its Device URL or remove the device.
- One invite link for one person. Send it to that person directly.

## 4. When one gets out, regenerate it

| What got out | What to do | After that |
|---|---|---|
| A Device URL | Regenerate it in the Console. The old one stops working at once | Put the new URL into the device. If strange values went in, you can remove them |
| A Provisioning URL | Remove it | Look among the Events for devices you do not know that were provisioned. Remove them |
| An API key (for your own program, for an AI), a Webhook URL | Remove it and make a new one | "Who moved it" among the Events shows what was done with it |
| The Console URL | Regenerate it in the Console | Give the new URL to everyone |
| A passkey (a phone or computer was lost) | Sign in with another passkey and remove the lost one. For another person, an admin removes the person and adds them again | — |

- Deleting it where it was published leaves it in the history. **Regenerate it instead of deleting it.**
- After regenerating, the name, the records and the Automations go on as they were.
- "Who moved it" (a person, an app, an Automation) stays among the Events for 90 days. The name of a person stays when authentication is on.

## 5. When to turn authentication on

At first there is no authentication. Whoever has the Console URL can do everything. Most of the time this is enough.

Turn authentication on when you want different people to be able to do different things, or when the URL alone should not let anyone in. From then on a passkey is needed to get in, and each person has a role (admin, viewer)【Undecided: which roles there are; whether they are set apart for each Workspace】.

For everything other than people, the range is set from the start.

| Whom | Range |
|---|---|
| Your own programs | An API key is for one Workspace only, and only for viewing or controlling. It has a limit for each day. It cannot add, remove or touch Automations |
| An AI | With an API key for viewing, everything it wants to move becomes a request to a person |
| Outside services | A Webhook URL can only trigger its Automation. You can also have the signature of the sender checked |
| What an Automation calls | Only hosts an admin allowed. Only an admin can make such an Automation |

## 6. "Manual only" for what must not move by mistake

A door lock, heating, a valve, a new program for a device. Give these the mark **"Manual only".**

- Automations, your own programs and AIs can no longer move them. A Webhook URL or an API key alone does not move them.
- When a person does it, the Console asks once more.

## 7. What lies outside HubShip

- **The Cloudflare account.** Whoever can get into it can do everything. Turn on two-factor authentication.
- **The device itself.** Its Device URL and the password of the Wi-Fi are in it. Even for a device that anybody can pick up, with one URL for one device you regenerate only that one. When you publish a program, take out the name and password of the Wi-Fi, too.
- **What is dangerous when it stops.** Make it stop inside the device (chapter 8 of [Making it hard to break](reliable.md)).

## 8. Checklist

- [ ] Two-factor authentication is on for the Cloudflare account
- [ ] You bookmarked the Console URL
- [ ] No program with a URL or key in it is in a public place
- [ ] Each device has a different Device URL (or gets its own through a Provisioning URL)
- [ ] What must not move by mistake has the mark "Manual only"
- [ ] An API key in your own page can only view
- [ ] If authentication is on, you made passkeys on two or more phones or computers

Next: [More devices](fleet.md)
