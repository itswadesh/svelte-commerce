# Theme compatibility matrix and contract version

What each theme replaces, which store settings it honours, and what it needs from the engine. Companion to
[theme-architecture.md](theme-architecture.md) (the packaging decision, which stays: themes are folders in this repo,
not separate repos yet). Every cell was read from the code on 22 Dec 2026; change a cell in the same PR as the code.
`tests/theme-compatibility-doc.test.ts` fails when a theme in the registry has no row here.

Three kinds of theme:

- **default** — `src/lib/theme/default` (`street.css`, `DefaultHomepage`, `DefaultProductCard`). The base every layout
  draws over.
- **layout** — `src/themes/<id>` (`theme.json`, `styles.css`, `components.ts`). CSS over the default markup, scoped by
  `[data-layout='<id>']`; the store stays on the default theme, so plugins, bars and members-only prices work as before.
- **store** — Aurum and Garden Bazaar, `src/themes/<id>` like a layout, but the shell's own `data-theme='<id>'`,
  named only by the engine (`store_theme`), with parts in place of core's and a `styles.css` scoped to that theme.
- **legacy** — the Litekart themes Lime, Noor, Wine and Organic, `src/themes/<id>` as they were: picked by the store
  record's theme name, their tokens in `app.css` under `[data-theme='<id>']`, their styles inside their parts, and a
  `styles.css` (since T103, 28 Dec 2026) that dresses only the bag, search and account pages their parts never drew.

## Matrix

Columns: **Replaces** = shared parts the theme draws itself. **Checkout** = styles `.gb-checkout` (every listed theme since T125, 28 Dec 2026). **Footer tokens** =
reads `footer_background`, `footer_text`, `footer_button`, `footer_button_text`. **Settings it fixes** = `theme.json`
`options`, laid over the store's own settings by `withLayoutOptions`. **e2e** = browser spec that visits the theme.

| Theme | Kind | Replaces | Checkout | Footer tokens | Settings it fixes | e2e |
|---|---|---|---|---|---|---|
| `default` | default | the base: `DefaultHomepage`, `DefaultProductCard`, footer in `street.css` | no | yes | none | `e2e.spec.ts` and the page specs, `theme-pages.spec.ts` |
| `aurum` | store | `Nav`, `Footer`, `CheckoutNav` (its `Nav`), `Home`, `Homepage`, `NotFound`, `BagHeading`, `CategoryRail`; `DetailTools` still a core import | yes | yes | `list_filters_desktop: drawer`, `pdp_gallery: grid` (theme.json `options`) | `theme-pages.spec.ts` (`aurum-menu.test.ts` unit) |
| `garden-bazaar` | store | `Nav`, `Footer`, `Home` (with its `GamlaCard`), `Homepage`, `NotFound` | yes | yes | none | `theme-pages.spec.ts` (`garden-identity.test.ts` unit) |
| `lime` | legacy | `Nav`, `Footer`, `Homepage`, `ProductCard` | no | no | none | none (`card-stock.test.ts`, `store-logo.test.ts`) |
| `noor` | legacy | `Nav`, `Footer`, `Homepage` (its API `layout` through `ThemeSections`), `ProductCard` | no | no | none | none (`card-stock.test.ts`, `store-logo.test.ts`) |
| `wine` | legacy | `Homepage` | no | no | none | none |
| `organic` | legacy | `Homepage` | no | no | none | none |
| `circuit` | layout | header, footer, bottom bar, NotFound (shared) via CSS | yes | yes | `list_filters_desktop: sidebar` | `premium-themes.spec.ts`, `theme-pages.spec.ts` |
| `garnet` | layout | header, footer, announcement strip, bottom bar, collection cards, NotFound (shared) via CSS | yes | yes | none | `premium-themes.spec.ts`, `theme-pages.spec.ts` |
| `glow` | layout | header, footer, NotFound (shared) via CSS | yes | yes | none | `premium-themes.spec.ts`, `theme-pages.spec.ts` |
| `hearth` | layout | header, footer, NotFound (shared) via CSS | yes | yes | `list_columns_desktop: three`, `pdp_gallery: carousel` | `premium-themes.spec.ts`, `theme-pages.spec.ts` |
| `heirloom` | layout, full | header, footer, own `NotFound.svelte`, home sections | yes | yes | none | `heirloom-theme.spec.ts` (not in `premium-themes.spec.ts`), `theme-pages.spec.ts` |
| `market-day` | layout | header, footer, NotFound (shared) via CSS | yes | yes | `card_add_to_cart`, `card_add_style: filled`, `mobile_bottom_bar`, `categories_layout_mobile: sidebar`, `categories_picture_shape: circle` | `premium-themes.spec.ts`, `theme-pages.spec.ts` |
| `playground` | layout | header, footer, NotFound (shared) via CSS | yes | yes | `card_add_to_cart`, `card_add_style: filled` | `premium-themes.spec.ts`, `theme-pages.spec.ts` |
| `ribbon` | layout | header, footer, NotFound (shared) via CSS | yes | yes | none | `premium-themes.spec.ts`, `theme-pages.spec.ts` |
| `runway` | layout | header, footer, NotFound (shared) via CSS | yes | yes | `list_filters_desktop: drawer`, `pdp_gallery: grid` | `premium-themes.spec.ts`, `theme-pages.spec.ts` |

Facts behind the columns:

- **Footer tokens.** Every theme reads them. The default theme's footer rules in `street.css` (scoped
  `div.theme-default:not([data-layout]) footer.ed`) read them directly. On the layout themes, `footer.svelte` turns
  them into `--foot-set-*` colours that exist only while a setting is set, and recolours the shared parts' tokens
  (`--foreground`, `--muted-foreground`, `--ed-ink`, `--ed-soft`, `--ed-line`, `--border`, `--input`, `--ring`,
  `--background`) on the footer's children and `--primary`/`--primary-foreground` on the Subscribe button. Each theme's
  `styles.css` writes its own footer colours as `var(--foot-set-…, <its own colour>)`. Circuit's and Ribbon's accent
  rule on top of the footer takes the button colour. Aurum's and Garden Bazaar's `styles.css` do the same with `--au-set-*` and
  `--gb-set-*`; Garden Bazaar's light band under the footer follows too, and it has no newsletter, so no button. With
  none set, every footer colour computes exactly as before (checked element by element against `origin/gov2` at 360
  and 1440 px, 22 Dec 2026). Lime and Noor, which draw their own footers, were not part of this.
- **WhatsApp button side (`chat_button_side`).** Honoured by every theme: `whatsapp-chat-button.svelte` reads the
  setting, and `footer.svelte` mounts it outside the per-theme footer branch.
- **Colours.** Layout themes read the store's `--primary`, `--foreground`, `--background` and `--muted` (Runway reads
  everything but `--primary`). Aurum and Garden Bazaar carry their own palette in their `styles.css`; whether
  they follow the store's colour tokens was not checked.
- **Corners.** The store's `radius` becomes `--radius`. Of the layout themes only Market Day mentions `--radius` in its
  `styles.css`; Glow and Playground set their own (`--gl-round`, `--pg-round`).
- **Fonts.** Layout themes use `--font-heading` / `--font-body` (Garnet and Heirloom most); a theme's `signature`
  lists the two faces the engine's preset sets.
- **Plugins and sections.** No layout theme removes a plugin or a section; they restyle shared hooks (`.bottom-bar`,
  `.announce-strip`, `site-brand`, `head-*`, `foot-*`). The only plugin behaviour a theme changes is through its
  `options` column (Market Day turns the phone bar on).
- **Buy now.** The product page's Buy now button (GoCommerce ext/layouts, the Product section's `buy_now`, off by
  default) carries `edp-atc` as well as its own `edp-buynow`, so each theme's Add to bag rules give it their height,
  corners and type with no rule of its own; the component takes the fill away and draws it as the outline, under Add
  to bag in the buy box and beside it in the phone bar (in the bar's own text colour on a dark bar). Garnet has one
  rule for it (`.edp-buybox .edp-buynow`, the wishlist square's height). Walked on every listed theme at 360, 390
  and 1440 px (T181).
- **Checkout.** Every layout theme styles the checkout steps (svelte-commerce #605, then the others), and since
  T125 Aurum and Garden Bazaar do too, along with the order confirmation, failed payment, status and lookup pages.
- **NotFound.** Every layout theme exports `NotFound` (the shared `ThemeNotFound.svelte`, except Heirloom's own).
  Heirloom's, Aurum's and Garden Bazaar's own missing pages carry the same `tnf`, `tnf__code`, `tnf__title` and
  `tnf__lede` hooks (T125).
- **e2e.** `premium-themes.spec.ts` walks eight layout themes at 360 and 1440 px, and skips unless `THEMES_STORE`,
  `THEMES_ENGINE` and `THEMES_TOKEN` are set, so it does not run in a plain `bun run test`. Heirloom is covered by
  `heirloom-theme.spec.ts` (preview, activation, switch back).

## Whole-store coverage (T125, 28 Dec 2026)

The panel's Themes screen lists 12 themes: Default, the store themes Aurum and Garden Bazaar, and the nine
premium layouts. (It also lists 22 demo designs, `demo-01` to `demo-22`, which are other sites with their
own live demo; the engine cannot put them on a store, so they are not themes of this storefront. The
Litekart themes Lime, Noor, Wine and Organic are not listed in the panel.) Each of the 11 non-default themes
was walked page by page on a local engine before T125 (`tests/theme-pages.spec.ts`, which checks that a rule
in the theme's own `styles.css` reaches each page's hook element). **gap** = the page wore the default look;
**ok** = already dressed. **ok\*** = reached only by Garden Bazaar's broad element rules (its headings,
fields and cards), with no deliberate look for that page; T125 gave those pages one, its checkout first.

| Page                                         | Aurum        | Garden Bazaar | Circuit | Garnet | Glow | Hearth | Heirloom | Market Day | Playground | Ribbon | Runway |
| -------------------------------------------- | ------------ | ------------- | ------- | ------ | ---- | ------ | -------- | ---------- | ---------- | ------ | ------ |
| Home, header, footer                         | ok           | ok            | ok      | ok     | ok   | ok     | ok       | ok         | ok         | ok     | ok     |
| Listing title                                | ok           | ok            | gap     | gap    | gap  | gap    | ok       | gap        | gap        | gap    | gap    |
| Category index (`/categories`)               | ok           | ok            | gap     | gap    | gap  | gap    | gap      | gap        | gap        | gap    | gap    |
| Collection index and page                    | gap (page)   | ok            | gap     | gap    | gap  | gap    | gap      | gap        | gap        | gap    | gap    |
| Product, bag, search, account                | ok           | ok            | ok      | ok     | ok   | ok     | ok       | ok         | ok         | ok     | ok     |
| Checkout: address, delivery, payment, review | gap          | ok*           | ok      | ok     | ok   | ok     | ok       | ok         | ok         | ok     | ok     |
| Order confirmation                           | gap          | ok*           | gap     | gap    | gap  | gap    | ok       | gap        | gap        | gap    | gap    |
| Order status and lookup                      | gap (lookup) | ok*           | gap     | gap    | gap  | gap    | gap      | gap        | gap        | gap    | gap    |
| Failed payment                               | gap          | ok*           | gap     | gap    | gap  | gap    | gap      | gap        | gap        | gap    | gap    |
| About, policies                              | gap          | ok*           | gap     | gap    | gap  | gap    | ok       | gap        | gap        | gap    | gap    |
| Contact                                      | gap          | ok*           | gap     | gap    | gap  | gap    | gap      | gap        | gap        | gap    | gap    |
| FAQ                                          | ok           | ok            | gap     | gap    | gap  | gap    | ok       | gap        | gap        | gap    | gap    |
| Missing page title (`tnf__title`)            | own part     | own part      | gap     | ok     | gap  | gap    | own part | gap        | gap        | gap    | gap    |
| Phone menu drawer                            | own menu     | own menu      | gap     | gap    | gap  | gap    | ok       | gap        | gap        | gap    | gap    |
| Loading skeletons (`.skel`)                  | gap          | gap           | gap     | gap    | gap  | gap    | gap      | gap        | gap        | gap    | gap    |

T125 added the hook classes these pages lacked (`legal-page*`, `faq-page`, `contact-page`, `coll-index`,
`coll-tile*`, `coll-page`, `order-done*`, `ord-track`, `ord-card*`, `ord-lookup*`, `skel`), put the `tnf*`
hooks on the three themes' own missing pages, and dressed every gap above in each theme's own idiom, with
150-300 ms feedback and a reduced-motion path. Checkout kept its markup and logic: only classes changed.
`tests/theme-pages.spec.ts` now places a cash-on-delivery order in every theme at 390 and 1440 px and fails
on an undressed page, a console error or sideways scroll; `tests/theme-registry.test.ts` fails when a
theme's `styles.css` drops one of the hooks.

**Preview before purchase.** Every listed theme but Default has a Preview on the Themes screen, whatever
the store has bought, requested or been granted. It asks the engine for a short-lived preview key
(`POST /api/admin/x/layouts/premium-themes/{id}/preview`, for the store themes too) and opens the store's
own storefront with `?theme_preview=<key>`; the key lives in that browser's cookie alone, so shoppers and
the live theme setting are untouched. Using a premium theme still goes through the paywall
(`premium_theme_payment_required` until bought); Aurum and Garden Bazaar keep their request and grant flow.
The last two tests in `tests/theme-pages.spec.ts` check all of this against a local engine, and click
each Preview on the panel when the engine serves one (an engine built after `admin`'s `npm run build`).
The paywall is on only when the engine can sell a theme: `GOCOMMERCE_PREMIUM_THEME_PRICE`, plus
`GOCOMMERCE_SIGNUP` and `GOCOMMERCE_PRO_PAYMENT=cashfree` with the install's Pro keys (in test mode, the
store listed in `GOCOMMERCE_PRO_CASHFREE_TEST_STORES`). A price alone sells nothing. With the paywall on,
an unbought theme answers `premium_theme_payment_required`; without it, the older "request access" refusal.
Tell the test which engine it has: `THEMES_PAYWALL=on` for one started with all of that, unset (or `off`)
for one without. A theme priced when it should not be, or unpriced when it should, fails the test.

## What a theme needs from the engine

| Need | Applies to | Where |
|---|---|---|
| `store_theme` in the public theme settings (`GET /x/layouts/theme`) | every layout theme | GoCommerce `ext/layouts` (`http.go`) |
| The theme's id in the engine's premium list, to be picked and previewed | every layout theme | GoCommerce `ext/layouts/premium.go` |
| `fullPremium` containing the id | `heirloom` only, so far | GoCommerce `ext/layouts/full_theme.go`, from #1074 |
| `footer_*` and `chat_button_side` in the theme-settings registry | every theme's footer and the chat button | GoCommerce `ext/layouts/registry.go`, from #1091 |

Without a build of the engine that names the theme, a store never gets it: `themeLayout()` only returns ids this build
ships, and a full theme is never guessed from colours.

## Contract version

The contract is `src/lib/theme/contract.ts` plus the hook classes on the shared components. There is no version number
in the code today. The version below is a convention kept in this file.

**Contract version: 1** (22 Dec 2026).

A theme may rely on:

- `ThemeManifest` fields `id`, `name`, `niche`, `kind`, `full`, `signature`, `options`, `components`, `notes`, checked
  by `theme.schema.json`.
- The one replaceable slot, `NotFound` (`THEME_SLOTS`), with props `{ product?, categories? }`.
- Its CSS being written into the page head after every other stylesheet, and every rule sitting under
  `[data-layout='<id>']`.
- The store's colour, font and corner tokens as CSS variables on the shell, and `withLayoutOptions` laying its
  `options` over the store's settings.

A theme may **not** rely on: the markup of shared components beyond their hook classes, the footer tokens beyond the
`--foot-set-*` names `footer.svelte` defines, or any slot other than `NotFound` (Aurum's and Garden Bazaar's parts are phase 2).

How a breaking change is handled:

1. A change is breaking if it removes or renames a manifest field, a slot, a prop of a slot, or a hook class a theme's
   `styles.css` selects.
2. The same PR updates every theme in `src/themes` and the rows above. All themes live in this repo, so none is left on
   the old contract.
3. Raise the contract version above and note what changed here, in one line.
4. Adding a field, slot or hook class is not breaking; it needs no version change.
5. If themes move to separate packages (the deferred step in theme-architecture.md), the version becomes the package's
   semver and the rule becomes: a major bump for anything in step 1.
