# HubShip

[![HubShip: a greenhouse, a house and a shop at the foot of the mountains](site/img/banner.png)](https://hubship.github.io/hubship/)

New here? See the **[HubShip site](https://hubship.github.io/hubship/)**.

[日本語](README.ja.md)

**A hub of your own that connects things to things.**
What to connect, how to judge, and what to set in motion is for you to decide.

HubShip is two things: a finished product that you put on your own Cloudflare account and use, and learning material for people who want to build something like it themselves. The ideas behind it are on one page, the [concept](docs/concept.ja.md) (in Japanese).

The name is hub + the -ship of ownership. It will be distributed through GitHub Pages.

> The [guides](docs/guide/README.md) for newcomers are in English. The remaining guides and the design documents are in Japanese for now. The screen of the product is in English and Japanese, and the comments in the source are in English.

## Where it stands

- **The concept, the range of uses, and the basic shape (one Object for one place) are settled.** **The project is at the stage of defining requirements.** The [draft specification](docs/spec.ja.md) is one shape that looks buildable, written down. Nothing has been released yet.
- The code here exists to check that this shape can be built. It is neither the product nor a prototype of it, and what goes into the product is not decided yet. It runs as the draft says: messages with devices, records of values, moving many devices at once, Workflows, showing things on a device's screen, notifications, invited people, export and restore, signed updates, and a screen in English and Japanese.
- There are three client libraries for devices: JavaScript, Arduino and Python. None of them needs another library.
- All of it is tested with five typical uses: a home, a farm, a mountain, shops, and a factory. Why it has this shape is in the [design options](docs/design-options.ja.md).
- The results of checks 01 to 35 are [listed here](docs/research/README.ja.md); what is missing and what has not been looked at yet is in the [list of gaps](docs/research/gaps.ja.md).

## Try it on your own machine

You need [Node.js](https://nodejs.org/). No Cloudflare account is used, and the demo does not deploy anything.

```sh
npm install
npm run demo
```

- Open the printed link in a browser on the same computer. The first time, it is a link for making a passkey.
- Add a device on the "Devices" tab. Its address is shown once. Give it to the program that stands in for a device:

```sh
node tools/device.mjs ws://localhost:8787/<the key you were shown>     # a device that stays connected
node tools/device.mjs http://localhost:8787/<the key you were shown>   # a device that only reports now and then
```

- In that program, `p` and Enter presses its button. `o` and Enter opens or closes its door.
- On the "Act" tab, send a desired state (name `led`, value `on`) or a Command (`beep`): it arrives at the program.
- To start over, run `npm run demo -- --new`. The data is in `.demo/`.
- `npm test` also drives the screen in a real Chrome (that part is skipped if there is no Chrome).

## Folders

| Folder | What is in it |
|---|---|
| `core/` | The product: what goes onto Cloudflare. It contains no third-party library |
| `owner/` | The owner's side: install, update, roll back, remove. The source of the product is not kept there |
| `release/` | The distributor's tools: build a release, sign the list of releases |
| `clients/` | Client libraries for devices: `js/` and `python/`. The Arduino library has its own repository, [hubship-arduino](https://github.com/hubship/hubship-arduino) |
| `samples/` | Sample programs for the user's side. `called/` is a program that a Workflow calls |
| `test/` | The tests, all on your own machine: `npm test` (no Cloudflare account). `test/stage.mjs` starts the product for the tests of the client libraries |
| `tools/` | The demo, and the program that stands in for a device |
| `docs/` | The documents. `x.md` is English, `x.ja.md` Japanese. The [Japanese README](README.ja.md) lists all of them |
| `site/` | The [public site](site/README.md): English at `/`, Japanese at `/ja/` |
| `experiments/` | The early checks, one folder each. Their results are in `docs/research/` |

## Documents to start with

| Document | What it says |
|---|---|
| [What you can do with it](docs/guide/before.md), [uses and the sensor nodes they need](docs/guide/uses.md), [what it takes](docs/guide/needs.md) | What it can do, and what each use needs |
| [Try it on your own machine](docs/guide/try.md) | A hands-on tour without an account or a device |
| [All guides](docs/guide/README.md) | Building something with an ESP32, installing, connecting |
| [Concept](docs/concept.ja.md) (Japanese) | The ideas everything else follows |
| [Use cases](docs/use-cases.ja.md) (Japanese) | What it is for, and what it is not for |
| [Specification (draft)](docs/spec.ja.md) (Japanese) | Devices, moving things, Workflows, people and keys, the API, and how it is protected |

## License

[MIT](LICENSE)
