# Deploying (draft)

From deploying HubShip to your own Cloudflare account, through opening the Console, to updating it later. **HubShip is still being made.** The steps below describe the trial form of today, and may change.

There are two ways to deploy it. What gets deployed is the same.

| Way | For whom | What it takes | Updating |
|---|---|---|---|
| **A. Fork, and connect Cloudflare** | People who do not use the command line | A GitHub account | Press "Sync fork" on GitHub |
| **B. Clone, and deploy from the command line** | People who have [Node.js](https://nodejs.org/) and Git | Node.js, Git | `git pull`, then `npx wrangler deploy` |

## What you need

- A Cloudflare account. The free plan will do. The sign-up steps in [Cloudflare's documentation](https://developers.cloudflare.com/fundamentals/account/create-account/) do not ask for a way to pay (this was not checked by making a new account).
- For A, a GitHub account. For B, a computer with Node.js and Git.
- A browser.

## 1. Preparing the Cloudflare account

1. Turn on **two-step verification** for the Cloudflare account. Whoever can get into this account can change everything deployed in it.
2. An account that uses Workers for the first time is asked to choose a **subdomain** (`something.workers.dev`).
   - This name is part of the Worker URL of HubShip, and it appears in the public record of certificates. **Do not put your own name or your company's name in it.**

## 2. Deploying

### A. Fork, and connect Cloudflare

1. On GitHub, open [HubShip/HubShip](https://github.com/HubShip/HubShip) and press "Fork". A copy is made in your account.
2. In the Cloudflare dashboard, open "Workers & Pages" → "Create application" → "Import a repository" (or the items that correspond to them, when the dashboard is in another language).
3. If you are asked to connect GitHub, connect it. Allowing only the fork you have just made is enough.
4. Choose the fork and press "Deploy" without changing anything. After a while, it is deployed.

If you change nothing, the name is `hubship`.

### B. Clone, and deploy from the command line

```sh
git clone https://github.com/HubShip/HubShip
cd HubShip
npx wrangler login     # a browser opens; allow it. Only the first time
npx wrangler deploy
```

At the end the Worker URL is shown (`https://hubship.something.workers.dev`).

## 3. Opening the Console

1. **As soon as it is deployed,** open the top of the Worker URL (`https://hubship.something.workers.dev/`). You are sent to the Console.
2. **Bookmark** the page that opened. This is the **Console URL**. It has a long random part, and nothing else leads to it.
3. Once the Console has been opened, the top of the Worker URL is an empty page (404).

- **Why at once.** Until the Console has been opened once, anyone who opens the top of the Worker URL is sent to the Console. The Worker URL can be guessed from the name of the Worker and the subdomain.
- For about a minute after deploying, the Worker URL may answer or not. Wait and open it again.

## 4. Deciding who gets in

At first there is **no authentication**. Whoever knows the Console URL can do everything. For one person or a family, this is enough. Do not show the URL to others.

To tell people apart, turn authentication on.

1. In "Authentication" under "Settings" in the Console, type your name and make your passkey. From then on, **everyone authenticates with a passkey**.
2. Add a person. Choose a role (admin, viewer), and an **invite link that works once** is shown. Give it to that person.
3. That person opens the link and makes a passkey of their own.

- The Console URL stays the same for everyone, with authentication on, too.
- A list shows each name, role and time of last sign-in. The last admin cannot be removed.
- If the Console URL may have leaked, it can be regenerated in the Console. The old URL stops at once.
- What a viewer is shown is not decided yet (today, only the Dashboard).

## Updating

"Settings" in the Console shows the number of the version in use. If there is a newer one, it is shown there. Moving to it is always done by your own hand.

| Way | How to update |
|---|---|
| A. Fork | On GitHub, in your own fork, press "Sync fork" → "Update branch". Cloudflare deploys it again by itself |
| B. Clone | `git pull`, then `npx wrangler deploy` |

- After an update, the devices you connected, the values kept, the settings and the Console URL are as they were.
- If a new version does not work well, you can roll back to the version before from the history under "Deployments" in the Cloudflare dashboard.

## Deploying one more

Deployed under another name, one more HubShip can be in the same account (each with its own contents). With A, make one more application from the same fork and change its name. With B, `npx wrangler deploy --name another-name`.

## In trouble

| What | What to do |
|---|---|
| Right after deploying, the top of the Worker URL says `not found` | Wait about a minute and open it again |
| The Console URL is lost. Nobody can authenticate any more. The name of the Worker was changed and the passkeys stopped working | "Going back to the first state", below |
| Stopping | Take the contents out with "Export everything" in the Console, then delete the Worker in the Cloudflare dashboard (with B, `npx wrangler delete` will do, too). **What was deployed and the records are gone, and cannot be brought back** |

### Going back to the first state

The Cloudflare account owner does this.

1. In the Cloudflare dashboard, under "Settings" → "Variables and Secrets" of the Worker, add a Secret named `RESET`. Any value will do.
2. Open the top of the Worker URL once. You are sent to a new Console URL; bookmark it.

- **What is gone:** the passkeys and the list of people. It is back to no authentication. The old Console URL stops working.
- **What stays:** the devices, the values kept, the settings, the Device URLs.
- A `RESET` with the same value does not work a second time. To go back again, change the value.
- A passkey is tied to the Worker URL. If the name of the Worker or the subdomain is changed, the passkeys made before stop working.

## What has been checked

- A was deployed to a real account with nothing changed. "Sync fork" deployed it again ([check 38](../research/check-38-fork.ja.md), Japanese).
- The same way of deploying as B (`wrangler deploy` from this repository) is run on a real account (`node test/stage.mjs account`).
- Turning authentication on, adding people and regenerating the URL were checked on our own computer ([test/self-made.test.mjs](../../test/self-made.test.mjs)).
- `RESET` was run on a real account as well (from the state with no authentication). A new Console URL was shown, the old URL stopped working, the devices and settings stayed, and the Device URLs went on working. Putting in the same value once more did nothing.
