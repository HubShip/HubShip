# HubShip

[![HubShip: a greenhouse, a house and a shop at the foot of the mountains](site/img/banner.png)](https://hubship.github.io/HubShip/)

New here? See the **[HubShip site](https://hubship.github.io/HubShip/)**.

[日本語](README.ja.md)

**A hub of your own that connects things to things.**
What to connect, how to judge, and what to set in motion is for you to decide.

HubShip is two things: a finished product that you put on your own Cloudflare account and use, and learning material for people who want to build something like it themselves. The ideas behind it are on one page, the [concept](docs/concept.md).

Technically, it puts the standard features of Cloudflare (Workers, Durable Objects, static files) together and arranges what connecting things usually needs, over REST and WebSocket, so that it is easy to use. Libraries for the calling side (Arduino, JavaScript, Python) and worked examples come with it. It only arranges these so that they are easy and safe to use: you can build the same by using Cloudflare directly.

The name is hub + the -ship of ownership. It will be distributed through GitHub Pages.

> The guides, the concept, the use cases and the draft specification are in English and Japanese. The working material behind them (options that were weighed, research notes, records of checks) is in Japanese only. The screen of the product is in English and Japanese, and the comments in the source are in English.

## Where it stands

- **The concept, the range of uses, and the basic shape (one HubShip has one store) are settled.** **The project is at the stage of defining requirements.** The [draft specification](docs/spec.md) is one shape that looks buildable, written down. Nothing has been released yet.
- The code here exists to check that this shape can be built. It is neither the product nor a prototype of it, and what goes into the product is not decided yet. It runs as the draft says: messages with devices, records of values, controlling many devices at once, Automations, showing things on a device's screen, notifications, the people who use the console (no authentication, or passkeys and roles), export and restore, telling that a newer version is out, and a screen in English and Japanese.
- There are three client libraries for devices: JavaScript, Arduino and Python. None of them needs another library.
- All of it is tested with five typical uses: a home, a farm, a mountain, shops, and a factory. Why it has this shape is in the [design options](docs/design-options.ja.md).
- The results of checks 01 to 38 are [listed here](docs/research/README.ja.md); what is missing and what has not been looked at yet is in the [list of gaps](docs/research/gaps.ja.md).

## Try it on your own machine

You need [Node.js](https://nodejs.org/). No Cloudflare account is used, and the demo does not deploy anything.

```sh
npm install
npm run demo
```

- Open the printed link in a browser on the same computer. The first time, it is a link for making a passkey.
- Add a device on the "Devices" tab. Its Device URL is shown once. Give it to the program that stands in for a device:

```sh
node tools/device.mjs ws://localhost:8787/<the path you were shown>    # a device that stays connected
node tools/device.mjs http://localhost:8787/<the path you were shown>  # a device that only reports now and then
```

- In that program, `p` and Enter presses its button. `o` and Enter opens or closes its door.
- On the "Act" tab, send a desired state (name `led`, value `on`) or a Command (`beep`): it arrives at the program.
- To start over, run `npm run demo -- --new`. The data is in `.demo/`.
- `npm test` also drives the screen in a real Chrome (that part is skipped if there is no Chrome).

## Folders

| Folder | What is in it |
|---|---|
| `core/` | The product: what goes onto Cloudflare. It contains no third-party library |
| `wrangler.jsonc`, `version.json` | The settings the product is deployed with, straight from this repository, and its version number |
| `clients/` | The libraries of the guide: `js/` and `python/`. The Arduino library has its own repository, [hubship-arduino](https://github.com/HubShip/hubship-arduino) |
| `samples/` | Sample programs for the user's side. `called/` is a program that an Automation calls |
| `test/` | The tests, all on your own machine: `npm test` (no Cloudflare account). `test/stand-in.mjs` is a stand-in that speaks the [protocol](docs/guide/protocol.md); the libraries, Arduino included, are tested against it. `test/earlier/` holds the libraries in their earlier form, for the tests of the provisional `core/` |
| `tools/` | The demo, and the program that stands in for a device |
| `docs/` | The documents. `x.md` is English, `x.ja.md` Japanese. `docs/research/` and the options are in Japanese only |
| `site/` | The [public site](site/README.md): English at `/`, Japanese at `/ja/` |
| `experiments/` | The early checks, one folder each. Their results are in `docs/research/` |

## Documents

From the top down, each is the source of the next. **If two disagree, the lower one is fitted to the higher.** If the higher one seems wrong, the correction begins there.

| Level | Document | What it says |
|---|---|---|
| 1. Ideas (settled) | [Concept](docs/concept.md) | What it is for. What it protects. What it provides, and what it does not |
| 2. Range (settled) | [Use cases and range](docs/use-cases.md) | What can be done, five typical uses, what is not covered, the standard and extensions |
| 3. How it is made (settled) | [What it should be](docs/vision.md) | The form, who uses it, cost, what is kept, words. What is not settled |
| 4. Draft | [Specification](docs/spec.md) | Messages with devices, control, Automations, people, URLs and keys, the API, protection |
| Material (Japanese) | [Use cases](docs/use-case-options.ja.md), [how to make it](docs/vision-options.ja.md), [design](docs/design-options.ja.md) | What was weighed for levels 2, 3 and 4 |
| Records (Japanese) | [Research notes and checks](docs/research/README.ja.md) | What was looked up, what was run, and the [list of gaps](docs/research/gaps.ja.md) |

The guides are apart from these levels, written for each kind of reader (drafts: they describe the finished product; where that is ahead of the present state is [listed in Japanese](docs/research/guide-ahead.ja.md)).

| Reader | Where to start |
|---|---|
| All guides | [Index of the guides](docs/guide/README.md) |
| Before using it | [What you can do with it](docs/guide/before.md), [uses and the devices they need](docs/guide/uses.md) |
| People who use it | Read in order, from [Set up HubShip](docs/guide/install.md) |
| People who build their own | [The library](docs/guide/library.md), [the protocol](docs/guide/protocol.md), [use it from your own program](docs/guide/app.md), [test a device automatically](docs/guide/test.md) |
| People who want to know how it works | [What happens behind the scenes](docs/guide/how-it-works.md) |
| People who build something like it | [Building a service like this](docs/guide/build-your-own.md), [adding parts of Cloudflare](docs/guide/cloudflare-parts.md) |

## License

[MIT](LICENSE)
