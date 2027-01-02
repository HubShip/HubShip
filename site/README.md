# The public site

The pages for people who use HubShip, placed on GitHub Pages. They are apart from the documents (`docs/`): only what is built here is published.

[日本語](README.ja.md)

```sh
npm run site                    # build → build/site/. Open index.html in a browser
node --test test/site.test.mjs  # build, open in a real Chrome, touch and check
```

English is at `/`, Japanese at `/ja/`.

| Source | Page |
|---|---|
| `index.html`, `top.css`, `top.js` | The landing page, with moving pictures |
| `overview.html`, `overview.css`, `overview.js` | HubShip at a glance: one picture that fills in as you read |
| `part-whole.html` | The picture “What goes where”, used on both pages above |
| `uses.html`, `uses.js` and the tables of [the guide to uses](../docs/guide/uses.md) | Uses. **Change the table and the page changes** |
| `uses-scenes.mjs`, `scenes.svg` | The drawing of each use and what is good about it, and the mark for uses where collecting and looking is enough. The build stops when the order differs from the table |
| `guide.html` and the [guides](../docs/guide/README.md) | The guides. **Change the text in `docs/guide/`.** The order and the descriptions come from the tables of its README |
| `lang/en.mjs`, `lang/ja.mjs` | What the build adds (menu, footer), in each language. `ja.mjs` also has the table from the English of the pages to Japanese |
| `figures.mjs`, `lang/figures.mjs` | The figures of the guides. The drawings come from `icons.svg` and `more-icons.svg` |
| `logo.svg` | The logo, from which the icons and the banner are made |

## Languages

- The pages are written in English. For another language there is a table, and no second copy of the page. **When you change the English, change `lang/ja.mjs`, too.** The build stops at an entry that is no longer used, or at a sentence without one.
- Guides are `x.md` in English and `x.ja.md` in Japanese. The two are written separately. In the page of uses, both must have the same rows in the same order; otherwise the build stops.
- **When you change a guide, change it in both languages.** A new guide needs a row in `docs/guide/README.md` and in `README.ja.md`; otherwise the build stops. A guide that is in one language only can be listed in the other index, too, and leads to the page there is.
- The words of the figures are in `lang/figures.mjs`. A figure is drawn in English when all of its words are there.
- To add a language `xx`: write `lang/xx.mjs`, add it to `LANGS` in `build.mjs`, and write at least `README.xx.md` and `uses.xx.md`. Pictures with a version in that language are named `name.xx.png`.

## Publishing

A push to `main` makes [GitHub Actions](../.github/workflows/pages.yml) build and publish it, when something in `site/` or `docs/guide/` changed. It can also be started by hand on the Actions page. In the settings of the repository, Pages → Source has to be "GitHub Actions".

If a link leads nowhere, the build fails and the pages before it stay.

## Making the pictures again

After changing the logo or the drawing of the landing page. It takes Chrome.

```sh
node site/build.mjs && node site/images.mjs && node site/build.mjs
```

This makes `favicon.ico`, `apple-touch-icon.png`, `img/og.png` (shown when the link is shared) and `img/banner.png` (at the top of the README). The Japanese ones are `og.ja.png` and `banner.ja.png`.

The figures and the pictures of the screen are in `docs/guide/img/`. The plain name is English, `.ja` Japanese.

```sh
node site/figures.mjs       # all figures. A figure is made in English when all of its words are in lang/figures.mjs
```

The pictures of the screen (`view`, `view-phone`, `told`, `devices`) are taken from the real console with sample data: `node site/shots.mjs` (needs Chrome). Take them again when the console changes. `shop` is a sample of a screen in a shop, taken earlier.

## Typeface

Headings use the Black of [Zen Maru Gothic](https://github.com/googlefonts/zen-marugothic) ([SIL Open Font License](font/OFL.txt)), reduced to the characters in use and kept in `font/`. When a heading has a new character, the build says that it is not in the typeface. It is then shown in another one, so make the file again.

```sh
CHARS=site/font/chars.txt node site/build.mjs
uvx --from fonttools --with brotli pyftsubset ZenMaruGothic-Black.ttf --text-file=site/font/chars.txt \
  --unicodes=U+0020-007E,U+3000-30FF --layout-features=kern,palt --flavor=woff2 --output-file=site/font/zenmaru-black.woff2
```

## Promises

- No typeface, library or analytics from outside. Nothing about a visitor is sent anywhere.
- **Write in the order of the [concept](../docs/concept.md).** First, that it is a system of your own, placed in your own Cloudflare account. Then the uses: collect, use, automate, operate, manage. Collecting and looking is often enough, so rules and moving things are written as something you add if you want them.
- The landing page says what HubShip can do. How to do it belongs in the guides.
- Links to other sites open in a window of their own and have a small arrow (the build adds both).
- Number every heading of a guide: `## 4.`, and `### 4-1.` below it. The index (`README`) and the first page (`before`) have none.
- Change the English and the Japanese together. `node --test test/pairs.test.mjs` compares chapters, rows of tables, pictures, links between the pages and programs, and finds what only one of them has (it takes a second). It does not compare what the sentences say.
- The numbers in the drawings are samples, not connected to any device. The page says so.
