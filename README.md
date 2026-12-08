# Rocket Specials

Weekly grocery specials from Boxer, Shoprite, Usave, Pick n Pay and Checkers, on one mobile-first page paid for by display ads. A static site: one data file plus templates, built into `dist/` by a small Node script. No framework and no dependencies.

## Commands

| Command | What it does |
| --- | --- |
| `npm run serve` | Draft build and local preview at http://localhost:4173 |
| `npm run draft` | Draft build: allows unchecked/sample deals and fills in a placeholder URL and email. Never publish this |
| `npm run build` | Live build (what Netlify runs). Stops if any deal is unchecked or the site URL / contact email are missing |
| `npm run validate` | Check `data/deals.json` on its own |
| `npm test` | Tests for the validator, ad slots, AdSense switch, SEO files and analytics |

## Weekly update

Only `data/deals.json` changes.

1. Move the current file to `data/archive/<week.from>.json`.
2. Write the new week: `week`, `summary` (this week's note, original text), each store's `ends` and `note`, and the deals.
3. Prices exactly as advertised. `cond` holds any loyalty card or multi-buy condition. `was` is the old price, or `null` when the leaflet prints none (Boxer and Usave usually don't); those cards show the price without "Save X%" and sort after deals with a known saving. `ends: null` means the deal ends with the store's leaflet. `region` records which regional leaflet was used.
4. Every deal starts as `"checked": false`. A person checks each price against the official leaflet and sets it to `true`. The live build refuses unchecked deals.
5. `npm run build` must pass, then push to `main`. The GitHub workflow (`.github/workflows/pages.yml`) runs the tests and the live build and publishes `dist/` to GitHub Pages. If any price is unchecked the build stops and the old site stays up.

## Hosting

For now the site is on GitHub Pages at https://hermanboock.github.io/rocket-specials (a folder, not its own domain). The build puts that folder in front of every link. To move to a real domain later, change `siteUrl` and either add the domain in the repo's Pages settings or deploy to Netlify (`netlify.toml` is ready). AdSense needs `ads.txt` at the root of a domain, so get a real domain before switching ads on.

## Config

`site.config.json`, or Netlify environment variables (these win):

| Setting | Env variable | Notes |
| --- | --- | --- |
| `siteUrl` | `SITE_URL` | Used for canonical links, sitemap and robots.txt. If it has a folder (`/rocket-specials`), every link gets that folder. Falls back to Netlify's `URL` |
| `contactEmail` | `CONTACT_EMAIL` | Shown on the Contact page |
| `adsense.client` | `ADSENSE_CLIENT` | `ca-pub-...`. Empty = grey "Advertisement" placeholders and no `ads.txt` |
| `adsense.inFeedSlot` / `inFeedLayoutKey` | `ADSENSE_INFEED_SLOT` / `ADSENSE_INFEED_LAYOUT_KEY` | In-feed unit for the deal list |
| `adsense.displaySlot` | `ADSENSE_DISPLAY_SLOT` | Display unit above and below Rocket break (falls back to the in-feed slot) |
| `analytics.provider` / `id` | `ANALYTICS_PROVIDER` / `ANALYTICS_ID` | `ga4` + `G-...`, or `plausible` + the site domain. Empty = off |

The bottom anchor ad is switched on under Auto ads in the AdSense dashboard; there is no custom sticky unit.

Tracked events: `filter`, `filter_clear`, `sort`, `rocket_launch` (plus page views).

## Ad rules built in

- First in-feed slot after the 3rd deal, then after every 5th.
- Slots are written into the HTML once. Filtering and sorting only move cards between them; a slot is hidden (never removed) when no deals follow it.
- Each live unit is pushed to AdSense once, the first time its slot is visible.
- Fixed minimum heights so nothing jumps when an ad loads. Every slot is labelled "Advertisement".

## Layout

```
data/deals.json        the weekly file        src/templates/   page templates
data/archive/          previous weeks         src/styles.css   all styles
scripts/build.mjs      data + templates -> dist/   src/app.js  menu, filters, sort, ad pushes
scripts/validate.mjs   checks deals.json      src/game.js      Rocket break
scripts/serve.mjs      local preview          netlify.toml     build = node scripts/build.mjs, publish = dist
```
