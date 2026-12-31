# For people who were invited (draft)

This page is for people who were invited to someone's HubShip. **You need not deploy anything, and you need no Cloudflare account.** Open the invite link, look, and move things. It takes 5 minutes to read.

- **For invited people.** Whoever invites (the admin) reads chapter 8 of [Operating it](operate.md) and chapter 5 of [Handling URLs and keys](security.md).
- The admin may want to send the URL of this page together with the invite link.

On this page

- [1. What you were invited to](#1-what-you-were-invited-to)
- [2. Getting in](#2-getting-in)
- [3. What you can do](#3-what-you-can-do)
- [4. Getting notifications](#4-getting-notifications)
- [5. What to know when you move things](#5-what-to-know-when-you-move-things)
- [6. Please keep to this](#6-please-keep-to-this)
- [7. In trouble](#7-in-trouble)

---

## 1. What you were invited to

HubShip is for seeing and moving devices, such as sensors and switches, in one place. The person who invited you (the admin) deployed it and runs it. It is not the service of a company.

- You see **only the Workspaces you were invited to** (a home, a field, a shop). You cannot even see that there are others.
- The admin decides, for each Workspace, what you can do (chapter 3).
- It costs you nothing. If it costs anything, whoever invited you pays.

## 2. Getting in

1. Open the **invite link** you got from the admin. It works **only once, for a week.**
2. Make a **passkey.** Follow the screen and confirm with your fingerprint, your face or the PIN of your phone or computer. You make no password. You are not asked for an e-mail address.
3. **Bookmark** the page that opens. Nothing else leads to this URL (the Console URL). Searching does not find it.
4. If you can, **make a passkey on a second one, too** (a phone and a computer). With only one, you cannot get in when you lose it.

From then on, open the bookmark and sign in with your fingerprint or face.

| Where people stumble | Why | What to do |
|---|---|---|
| The link says that there is nothing | It was already used. It is more than a week old | Ask the admin for a new one |
| You did not use it, but it was "used" | Someone else opened it first | **Tell the admin at once.** The admin removes that person and invites you again |
| You cannot make a passkey | An old browser. The phone or computer has no screen lock (such as a PIN) | Set a screen lock. Update the browser |
| You cannot get in from another phone or computer | The passkey is on the one where you made it (or on those synchronised with the same account) | Sign in on the one that works and make another |

## 3. What you can do

For each Workspace, the admin chooses one of three roles. Yours is shown **at the top of the Console, beside your name** (like "Kai · control").

| Role | What you can do | What you cannot do |
|---|---|---|
| **View** | See how devices are, values, graphs, notifications, Events. Get notifications | Move things |
| **Control** | Also move devices (desired state, Commands) | Add, change or remove devices and Automations |
| **Control and change** | Also add, change and remove devices, Datasets, Automations and Boards | What only the admin can do (below) |

Only the admin can do these: invite people, make and remove Workspaces, export records, store Secrets, make Automations that call other services, set and remove the mark "Manual only", make API keys.

If you need more, or less, tell the admin. The admin can change it later.

## 4. Getting notifications

Notifications such as "it got hot" or "a device went offline" can go to your phone or computer.

1. Under "Notifications" in the Console, press **"Notify this browser"**.
2. The browser asks whether it may show notifications. Choose "Allow".
3. See whether they arrive. Press **"Send a test notification"**, and a test goes **only to the browser of whoever pressed it.** The admin and the others do not get it.

- **On an iPhone or iPad, first add the page to the Home Screen** (the share button → "Add to Home Screen"). Open it from that icon and begin at step 1.
- Notifications are **for each phone or computer and each browser.** If you want them on your phone and your computer, allow both.
- You get only the notifications of the Workspaces you were invited to.
- To stop them, turn them off in the same spot.
- If they do not arrive, look at "Do Not Disturb" on your phone or computer and the notification settings of the browser. "Notifications" in the Console also shows the ones that did not arrive.

> A notification is "good to have". It may not arrive (the phone or computer is off, there is no signal, the browser decided otherwise). **Do not rely on it alone where lives or a lot of money are at stake.**

## 5. What to know when you move things

For people with "control" or more.

| What to know | Why |
|---|---|
| **It may not change at once when you press** | A device on a battery connects only now and then. It gets it when it next connects. The Console says that it is not there yet |
| **"Set" and "done" are two things** | Until the device reports "it is so now", the Console does not show it as in sync. See that it is in sync before you leave |
| After you moved something, **the automation stops for 15 minutes** | So that an Automation does not undo at once what a person did. After 15 minutes it runs again |
| Some things ask once more before they move | The admin gave them the mark "Manual only" (a lock, a door) |
| **Who moved it stays** | Among the Events, with your name, for 90 days |
| A device that is offline cannot be moved | The Console says that it is offline. If waiting does not help, look at its power and its line on the spot |

People with "control and change" can also change Automations and the settings of devices. **Before you change something, keep a copy of how it is** (copy the settings on the page of the Automation). If you remove a device, its Device URL stops working.

## 6. Please keep to this

- **Do not give the bookmarked URL to others.** Keep it out of screenshots, too (cut off the address bar). It takes a passkey to get in, but the URL is also a secret.
- **Do not forward the invite link.** Whoever opens it gets in as you.
- Do not make a passkey on someone else's phone or computer (a shared computer).
- If you lose a phone or computer, **tell the admin at once.** When the admin removes you, open pages close at once, too. Ask to be invited again on your new one.
- If you no longer need it, ask the admin to remove you.

## 7. In trouble

| What you see | What to do |
|---|---|
| The bookmark says that there is nothing | The URL changed (the admin moved), or you were removed. Ask the admin |
| No passkey appears when signing in | Another phone or computer, or another browser, than where you made it |
| You lost all your passkeys | Ask the admin for a new invite link. You cannot restore them yourself |
| A Workspace you used to see is gone | The admin changed which Workspaces you reach |
| You cannot move things (there are no buttons) | Your role is "view" (see beside your name at the top). Tell the admin |
| The page looks old | Open it again. If the line is broken, the page says so |
| The values stand still | The device is offline. Tell the admin |
| The page does not open, for others either | Tell the admin. It may have stopped because of where it runs (Cloudflare) or the daily free allowance. It is often back at 00:00 UTC |

HubShip does not hold the contact details of the admin. Ask for them when you are invited.
