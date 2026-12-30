# Installing (draft)

From your own Cloudflare account to signing in for the first time. **A draft until the name and the place it is distributed from are settled.** `<…>` will be filled in then.

- 【Undecided: how it is installed, updated and removed】 The steps below describe the trial form, commands on your own computer. They will be rewritten once this is decided.

## What you need

- A Cloudflare account; the free plan will do. We suggest one that is **separate from an account that holds other important things**.
- A computer with [Node.js](https://nodejs.org/).
- A browser that can use passkeys (the ordinary browser of a recent phone or computer).

## 1. Prepare the account

1. Turn on **two-factor authentication** for the Cloudflare account. Whoever gets into it can change everything you installed.
2. The first time an account uses Workers, you are asked to choose a **subdomain** (`something.workers.dev`).
   - It becomes part of every address and appears in the public record of certificates. **Do not use your own name or the name of your company.**
3. Run `npx wrangler login` on your computer and allow it in the browser.

## 2. Install

Put what is distributed (`<place of distribution>`) into one folder, and in that folder:

```sh
node site.mjs install
```

- It gets an address nobody can guess. At the end you are shown a **set-up link**. This takes about a minute.
- A folder `.site/` appears. **It holds the keys of this installation. Give it to nobody, do not delete it, and keep a copy.** You need it to update and to remove.

## 3. Sign in for the first time

1. Open the set-up link and press "Make the first passkey". The link works only once.
2. Bookmark the page that opens. **Nothing else leads to this address.**
3. Under "Passkeys", add a passkey on a second device. With only one, you are locked out if you lose the device that holds it.

## Update

```sh
node site.mjs update
```

- This installs security fixes. A version with new features is installed only after you allow it under "Updates" on the screen.
- If a new version does not work, the one before is put back by itself. Devices stay connected.

## When something goes wrong

| What | What to do |
|---|---|
| Right after installing, the set-up link says `not found` | Wait a minute and open it again. Until it has spread across Cloudflare, it may or may not be reached. The link has not been used up |
| You lost every passkey | `node site.mjs code`. It shows a new set-up link |
| You forgot the address | It is in `.site/state.json` (`address` and `door`; the screen is at `<address>/<door>/`) |
| You want to stop | Save the contents with "Take everything out" on the screen, then `node site.mjs remove`. **The installation and its records are gone for good** |

Installing, updating, going back, removing and `code` have all been run on a real Cloudflare account ([check 13](../research/check-13-core-on-account.ja.md), in Japanese).
