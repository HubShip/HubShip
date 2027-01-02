# Set up HubShip

You place HubShip in your own Cloudflare account and open its console. No server is needed. What you place is yours alone.

## 1. Choose how to place it

The result is the same either way.

| How | For whom | What you need | Updating later |
|---|---|---|---|
| [On web pages only](#3-1-on-web-pages-only) | People who do not use commands | A Cloudflare account and a GitHub account | Press "Sync fork" on GitHub |
| [With commands](#3-2-with-commands) | People used to commands | A Cloudflare account. [Node.js](https://nodejs.org/) and Git on your computer | `git pull` and `npm run deploy` |

## 2. Prepare the accounts

1. To place it on web pages only, make a [GitHub account](https://github.com/signup). The free plan is enough.
2. Make a [Cloudflare account](https://developers.cloudflare.com/fundamentals/account/create-account/). The free plan is enough here, too. You can also sign in with your GitHub account.
3. The first time you use Workers, you choose a **subdomain** (`something.workers.dev`). It becomes part of the address of HubShip and can be seen from outside. **Do not put your own name or your company's name in it.**

Whoever can enter the Cloudflare account can change everything you place there. Two-factor authentication is not required, but it is good to protect the sign-in. If you sign in to Cloudflare with a GitHub or Google account, the two-factor authentication of that account protects it.

## 3. Place it

### 3-1. On web pages only

1. On GitHub, open [HubShip/HubShip](https://github.com/HubShip/HubShip) and press "Fork". Your account now has a fork of HubShip: a repository of your own.
2. On the Cloudflare dashboard, open "Workers & Pages" → "Create application" → "Import a repository".
3. If it asks to connect to GitHub, connect. It only needs access to the fork you just made.
4. Choose the fork and **choose a name** (below). Leave the rest as it is and press "Deploy".

### 3-2. With commands

```sh
git clone https://github.com/HubShip/HubShip
cd HubShip
npm install
npx wrangler login     # a browser opens: allow it. Only the first time
npm run deploy -- --name my-home     # the name you choose, instead of my-home
```

At the end it shows the URL that opens the console. Open it and [bookmark the page](#4-open-the-console).

### 3-3. Choose a name

At first the name is `hubship`. **We advise you to change it to one that says what it is for,** such as `my-home` or `farm`. The name is part of the address, so changing it later means connecting every device again. It can be seen from outside, so leave out your own name and your company's.

If you are only trying it out, or will only ever have one, `hubship` is fine.

## 4. Open the console

1. On the Cloudflare dashboard, open "Settings" → "Variables and Secrets" of the Worker you placed, and copy the value of `CONSOLE_PATH`.
2. Open `https://your-name-for-it.something.workers.dev/`, paste it into the box on that page and press "Open". It sends you to the console.
3. **Bookmark** the page you land on. This is the **console URL**. It contains a long random part.

If you placed it with commands, open the URL shown at the end instead of 1 and 2.

The value of `CONSOLE_PATH` opens the console **only the first time**. From then on, use the URL you bookmarked.

Next, look in "Settings" whether the time zone is yours (for example `Europe/London`). It decides the times on the graphs and where one day ends.

## 5. Who can come in

At first, **whoever knows the console URL can do everything.** If you use it alone or with your family, that is enough. Do not show the URL to others.

**If you forget the URL, you cannot get in any more** ([how to get a new one](#8-1-get-a-new-console-url)). With a new one, the collected values and the devices go on as before.

If you want to treat people separately, you can add sign-in with passkeys later ([Keep URLs and keys safe](security.md#6-let-people-in-separately)).

## 6. Updating

What you placed keeps running as it is. Update only when you want a new feature or a fix.

| How you placed it | What to do |
|---|---|
| On web pages only | On your fork on GitHub, "Sync fork" → "Update branch". Your HubShip is updated automatically |
| With commands | `git pull` and `npm install`, then `npm run deploy -- --name your-name-for-it`. Without the name, another one called `hubship` is made |

Connected devices, collected values, settings and URLs all stay. If the new one does not work well, go back to the one before from "Deployments" on the Cloudflare dashboard.

## 7. Placing a second one

With another name, you can place a second HubShip in the same account. The contents are separate. Use this to keep **one for trying things out** apart from the one you rely on.

If you placed it on web pages only, make another application from the same fork and change its name. If you used commands, run `npm run deploy -- --name another-name`.

## 8. When something is wrong

| What you see | What to do |
|---|---|
| Right after placing it, the page does not open | Wait about a minute and open it again |
| It stops halfway and says `HubShip: stopped` | Nothing was changed. Place it again. If it keeps happening, look on the Cloudflare dashboard, in "Settings" → "Build", whether the "Build command" is `npm run build` |
| You lost the console URL. Nobody can get in any more | [8-1. Get a new console URL](#8-1-get-a-new-console-url) |
| Somebody unknown sends a great deal | [8-2. Change the beginning of the URLs](#8-2-change-the-beginning-of-the-urls) |

### 8-1. Get a new console URL

Done by someone who can enter the Cloudflare account.

1. On the Cloudflare dashboard, in "Settings" → "Variables and Secrets" of the Worker, add a Secret named `RESET`. Any value will do.
2. Open it once more with the value of `CONSOLE_PATH`, as you did [the first time](#4-open-the-console). It sends you to a new console URL. Bookmark it.

**What goes** are the passkeys, the list of people, and the old console URL. **Devices, values, settings and the URLs of devices stay.** To do it again another time, change the value of `RESET`.

### 8-2. Change the beginning of the URLs

A URL of HubShip looks like `https://address/beginning/rest`. The beginning is random, is chosen automatically when you place it, and differs for each HubShip. Strangers are refused there, and it does not count towards what you use.

There are four, one for each use, and you can change any one of them by itself.

| Variable | URLs that change |
|---|---|
| `DEVICE_PATH` | Connection, shared sending, devices' own URLs, files |
| `API_PATH` | API keys |
| `WEBHOOK_PATH` | Webhook URLs |
| `CONSOLE_PATH` | The console URL |

**Change one only when a URL became known and somebody sends a great deal to it.** Every URL with that beginning stops working and has to be entered again. Collected values and settings go on as before.

| How you placed it | What to do |
|---|---|
| On web pages only | In "Settings" → "Variables and Secrets", delete that variable and press "Deploy". Then press "Retry build" on the page of the newest build |
| With commands | `npm run deploy -- --name your-name-for-it --new device` (one of `device`, `api`, `webhook`, `console`) |

The new URLs are shown in the console, in "Connections" and in the list of Automations. For API keys and the console URL, take the URL you have and replace only its beginning with the new value of the variable.

---

Next: [Send once, and look](send.md)
