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

Columns: **Replaces** = shared parts the theme draws itself. **Checkout** = styles `.gb-checkout`. **Footer tokens** =
reads `footer_background`, `footer_text`, `footer_button`, `footer_button_text`. **Settings it fixes** = `theme.json`
`options`, laid over the store's own settings by `withLayoutOptions`. **e2e** = browser spec that visits the theme.

| Theme | Kind | Replaces | Checkout | Footer tokens | Settings it fixes | e2e |
|---|---|---|---|---|---|---|
| `default` | default | the base: `DefaultHomepage`, `DefaultProductCard`, footer in `street.css` | no | yes | none | `e2e.spec.ts` and the page specs |
| `aurum` | store | `Nav`, `Footer`, `CheckoutNav` (its `Nav`), `Home`, `Homepage`, `NotFound`, `BagHeading`, `CategoryRail`; `DetailTools` still a core import | no | yes | `list_filters_desktop: drawer`, `pdp_gallery: grid` (theme.json `options`) | none (`aurum-menu.test.ts` unit) |
| `garden-bazaar` | store | `Nav`, `Footer`, `Home` (with its `GamlaCard`), `Homepage`, `NotFound` | no | yes | none | none (`garden-identity.test.ts` unit) |
| `lime` | legacy | `Nav`, `Footer`, `Homepage`, `ProductCard` | no | no | none | none (`card-stock.test.ts`, `store-logo.test.ts`) |
| `noor` | legacy | `Nav`, `Footer`, `Homepage` (its API `layout` through `ThemeSections`), `ProductCard` | no | no | none | none (`card-stock.test.ts`, `store-logo.test.ts`) |
| `wine` | legacy | `Homepage` | no | no | none | none |
| `organic` | legacy | `Homepage` | no | no | none | none |
| `circuit` | layout | header, footer, bottom bar, NotFound (shared) via CSS | yes | yes | `list_filters_desktop: sidebar` | `premium-themes.spec.ts` |
| `garnet` | layout | header, footer, announcement strip, bottom bar, collection cards, NotFound (shared) via CSS | yes | yes | none | `premium-themes.spec.ts` |
| `glow` | layout | header, footer, NotFound (shared) via CSS | no | yes | none | `premium-themes.spec.ts` |
| `hearth` | layout | header, footer, NotFound (shared) via CSS | yes | yes | `list_columns_desktop: three`, `pdp_gallery: carousel` | `premium-themes.spec.ts` |
| `heirloom` | layout, full | header, footer, own `NotFound.svelte`, home sections | yes | yes | none | `heirloom-theme.spec.ts` (not in `premium-themes.spec.ts`) |
| `market-day` | layout | header, footer, NotFound (shared) via CSS | no | yes | `card_add_to_cart`, `card_add_style: filled`, `mobile_bottom_bar`, `categories_layout_mobile: sidebar`, `categories_picture_shape: circle` | `premium-themes.spec.ts` |
| `playground` | layout | header, footer, NotFound (shared) via CSS | yes | yes | `card_add_to_cart`, `card_add_style: filled` | `premium-themes.spec.ts` |
| `ribbon` | layout | header, footer, NotFound (shared) via CSS | yes | yes | none | `premium-themes.spec.ts` |
| `runway` | layout | header, footer, NotFound (shared) via CSS | no | yes | `list_filters_desktop: drawer`, `pdp_gallery: grid` | `premium-themes.spec.ts` |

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
- **Checkout.** Six themes style the checkout (`5ca94fe91`, svelte-commerce #605). Glow, Market Day and Runway pass
  only their colours, so checkout there looks like the default.
- **NotFound.** Every layout theme exports `NotFound` (the shared `ThemeNotFound.svelte`, except Heirloom's own).
- **e2e.** `premium-themes.spec.ts` walks eight layout themes at 360 and 1440 px, and skips unless `THEMES_STORE`,
  `THEMES_ENGINE` and `THEMES_TOKEN` are set, so it does not run in a plain `bun run test`. Heirloom is covered by
  `heirloom-theme.spec.ts` (preview, activation, switch back).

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
