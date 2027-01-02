# What is done outside HubShip

What belongs to HubShip is set in HubShip. What belongs to Cloudflare or GitHub, like **setting it up, updating it, a domain, and mail**, cannot be changed from HubShip. You do that on their pages.

Whatever is marked 💰 costs money. HubShip works in full without it.

## 1. All of it

### 1-1. For everybody

| What | Where | How |
|---|---|---|
| Set it up. Choose its name. Place a second one | GitHub and Cloudflare | [Set up HubShip](install.md) |
| Update. Go back to the one before | GitHub. Going back: Cloudflare | [Update](install.md#6-updating) |
| Get in again when nobody can open the console | Cloudflare | [Back to the first state](install.md#8-1-back-to-the-first-state) |
| Stop (delete it) | Cloudflare | [Stop](operate.md#8-stop) |

### 1-2. Only if you want it

| What | Where | How |
|---|---|---|
| 💰 Send and receive mail | Cloudflare, then HubShip | [Tell by mail, and act on mail](mail.md) |
| 💰 Open the console at a domain of your own | Cloudflare | [Chapter 3](#3-open-the-console-at-your-own-domain) |
| 💰 Have a larger share | Change the plan at Cloudflare, and deploy once more | [With a paid plan](costs.md#6-with-a-paid-plan) |
| Be told by the browser | The phone or computer of whoever is to be told | [Who is told, and when](automation.md#7-who-is-told-and-when) |
| Tell Slack and others | Make a URL in that service, and enter it in HubShip | [Automation examples](recipes.md) |
| Hand it over to somebody | Add the person to the Cloudflare account | [Hand it over](operate.md#7-hand-it-over) |

## 2. Have a domain ready

It is needed for mail, and for a console at your own domain. **We advise you to get a new one just for HubShip.** One is enough for both.

1. Under "Domains" at Cloudflare, buy a domain. You can also connect one bought elsewhere.
2. Wait until the list says "Active".

A domain has a yearly fee. If you forget to renew it, mail and the console at that domain stop working. **As long as you keep the `workers.dev` address below, your devices go on as before.**

## 3. Open the console at your own domain

Instead of `https://name.○○.workers.dev/`, you open an address like `https://home.example.com/`. It looks nicer, and that is all: what you can do stays the same.

**At Cloudflare**

1. Under "Workers & Pages", open the Worker of HubShip.
2. Choose "Settings" > "Domains & Routes" > "Add" > "Custom Domain".
3. Enter an address like `home.example.com`, and add it.

**After that**

1. Take the URL of the console that you bookmarked, replace everything from `https://` to the next `/` with the new address, and open it. Bookmark this one.
2. Those who are told by the browser allow it once more, under "Notifications" at the new address, and stop it at the old one. With both, everything arrives twice.

The old address keeps working. **The URLs in your devices can stay as they are.** Both remain when you update.

### 3-1. If you have a passkey

A passkey works only at the address where it was made. Make one at the new address, too.

1. At the **old address**, in "Settings" under "People", press "Invite" beside your own name.
2. In the link you get, replace everything from `https://` to the next `/` with the new address, and open it.
3. Press "Make a passkey".

Send the others such a link, too. If you are only starting, add the domain first and make passkeys afterwards: then none of this is needed.

---

Related: [Tell by mail, and act on mail](mail.md) / [What fits for free](costs.md) / [Keep using it, or stop](operate.md)
