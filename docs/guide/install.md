# Set up HubShip

You place HubShip in your own Cloudflare account and open its console. No server is needed. What you place is yours alone.

## Choose how to place it

The result is the same either way.

| How | For whom | Updating later |
|---|---|---|
| **A. On web pages only** | People who do not use commands | Press "Sync fork" on GitHub |
| **B. With commands** | People who have [Node.js](https://nodejs.org/) and Git | `git pull` and `npx wrangler deploy` |

## 1. Prepare a Cloudflare account

1. Make a [Cloudflare account](https://developers.cloudflare.com/fundamentals/account/create-account/). The free plan is enough.
2. Turn on **two-factor authentication**. Whoever can enter this account can change everything you place there.
3. The first time you use Workers, you choose a **subdomain** (`something.workers.dev`). It becomes part of the address of HubShip and can be seen from outside. **Do not put your own name or your company's name in it.**

## 2. Place it

### A. On web pages only

1. On GitHub, open [HubShip/HubShip](https://github.com/HubShip/HubShip) and press "Fork". Your account now has a copy.
2. On the Cloudflare dashboard, open "Workers & Pages" → "Create application" → "Import a repository".
3. If it asks to connect to GitHub, connect. It only needs access to the copy you just made.
4. Choose the copy and press "Deploy" without changing anything.

### B. With commands

```sh
git clone https://github.com/HubShip/HubShip
cd HubShip
npx wrangler login     # a browser opens: allow it. Only the first time
npx wrangler deploy
```

At the end it shows the address (`https://hubship.something.workers.dev`).

## 3. Open the console

1. **Right after placing it**, open `https://hubship.something.workers.dev/`. It sends you to the console.
2. **Bookmark** the page you land on. This is the **console URL**. It contains a long random part.

Once the console has been opened, `/` becomes an empty page (404). Until then, anyone who opens `/` gets into the console. That is why you open it right away.

Next, look in "Settings" whether the time zone is yours (for example `Europe/London`). It decides the times on the graphs and where one day ends.

## 4. Who can come in

At first, **whoever knows the console URL can do everything.** If you use it alone or with your family, that is enough. Do not show the URL to others.

If you want to treat people separately, you can add sign-in with passkeys later ([Keep URLs and keys safe](security.md)).

## Updating

What you placed keeps running as it is. Update only when you want a new feature or a fix.

| How you placed it | What to do |
|---|---|
| A | On your copy on GitHub, "Sync fork" → "Update branch". Cloudflare places it again by itself |
| B | `git pull`, then `npx wrangler deploy` |

Connected devices, collected values, settings and URLs all stay. If the new one does not work well, go back to the one before from "Deployments" on the Cloudflare dashboard.

## Placing a second one

With another name, you can place a second HubShip in the same account. The contents are separate. Use this to keep **one for trying things out** apart from the one you rely on.

With A, make another application from the same copy and change its name. With B, `npx wrangler deploy --name another-name`.

## When something is wrong

| What you see | What to do |
|---|---|
| Right after placing it, `/` says `not found` | Wait about a minute and open it again |
| You lost the console URL. Nobody can get in any more | "Back to the first state", below |

### Back to the first state

Done by someone who can enter the Cloudflare account.

1. On the Cloudflare dashboard, in "Settings" → "Variables and Secrets" of the Worker, add a Secret named `RESET`. Any value will do.
2. Open `https://hubship.something.workers.dev/` once. It sends you to a new console URL. Bookmark it.

**What goes** are the passkeys, the list of people, and the old console URL. **Devices, values, settings and the URLs of devices stay.** To do it again another time, change the value of `RESET`.

---

Next: [Send once, and look](send.md)
