# Theme architecture: themes as packages, separate from core

Owner, 21 Dec 2026 (Telegram): "I think now it's a good time to separate themes from core because we are
building many themes". This is the spec; phases 1 and 2 are built (see the end).

## The choice

Each theme is a self-contained folder, **`src/themes/<id>/`**, in this repo:

```
src/themes/
  theme.schema.json      the manifest's JSON Schema (for the engine, the admin and editors)
  heirloom/
    theme.json           the manifest: the one record of the theme
    styles.css           its whole look, every rule under [data-layout='heirloom']
    components.ts        the parts of the default theme it replaces: export default { NotFound }
    NotFound.svelte      markup only; its styles are in styles.css
  runway/
    theme.json
    styles.css           its look, the missing page's tnf__* hooks included
    components.ts        export default { NotFound } — the shared $lib/theme/ThemeNotFound.svelte
  ...
```

A theme whose missing page needs only its type, colours and corners exports the shared
`src/lib/theme/ThemeNotFound.svelte` and dresses its `tnf__*` hooks in `styles.css` (every premium theme but
Heirloom does). A theme that needs different markup, like Heirloom's drawn vitrine, ships its own `NotFound.svelte`.

Core knows themes only through one typed contract and one registry:

- `src/lib/theme/contract.ts`: `ThemeManifest`, `ThemeComponents` (the replaceable parts, each with its props),
  `THEME_SLOTS`.
- `src/lib/theme/registry.ts`: finds every `src/themes/*/theme.json` with `import.meta.glob`. Manifests are in the
  shared bundle (a few hundred bytes each). `styles.css` and `components.ts` are separate chunks per theme, loaded
  only for a store that shows that theme.
- `src/routes/+layout.ts` loads the active theme's styles and parts before the page renders, on the server and again
  in the browser before hydration, so the first paint is right and nothing flashes. `+layout.svelte` writes the styles
  as `<style id="theme-layout">`; the error pages draw `themeParts.NotFound`.
- `src/lib/theme/layouts/index.ts` keeps deciding which layout is on show (`themeLayout`, `withLayoutOptions`,
  `FULL_THEMES`, `BUILT_LAYOUTS`), now derived from the manifests instead of hand-kept lists.

**Adding a theme edits no core file**: a new folder with `theme.json` and `styles.css` is registered, resolvable by
`store_theme`, lazy-loaded and covered by the tests. For the engine to list it as a premium theme, give it the
catalogue fields, run `bun run themes:sync` and commit the engine's copy (see "One source for the engine and the
admin").

### The manifest (`theme.json`)

| Field | Now | Meaning |
|---|---|---|
| `id` | yes | Folder name and the engine's `store_theme` value. |
| `name`, `niche` | yes | As the engine's premium list shows them. |
| `kind` | yes | `layout`: structural CSS over the default theme, so every shared component and plugin keeps working. `store` (Garden Bazaar, Aurum): a theme of its own, `data-theme='<id>'`, whose parts replace core's header, footer and home page. `legacy` (Lime, Noor, Wine, Organic): the Litekart themes as they were, picked by the store record's theme name, tokens in `app.css`, styles inside their parts. |
| `full` | yes | Drawn on every page and only when the engine names it (`fullPremium`). |
| `signature` | yes | Four tokens that name the theme for stores that copied it into their home page before the engine named it. `null` for a full theme. |
| `options` | yes | Theme settings the theme decides for itself (Runway's filter drawer, Market Day's add buttons). |
| `components` | yes | Slots it replaces, each exported by `components.ts`. |
| `order`, `summary`, `tokens`, `fonts`, `home`, `previews` | phase 3 | The engine's catalogue: a theme the engine lists as premium has all six, any other theme none. `order` is its place in the panel's list; `summary` its card's sentence; `tokens` the theme settings laid over the store's own (faces apart); `fonts` its heading and body faces (the same key holds a store theme's own `stylesheet` and `inter`); `home` its home page, a category `look` and its sections (one of the look's four, `from`, with settings laid over it, or a new one with `id`, `type` and its settings); `previews.card` its card picture as a path on the admin panel. |
| `fonts`, `themeColor` | store themes | Its own faces (`stylesheet`, a font stylesheet the page links; `inter`, preload the self-hosted Inter) and its browser bar colour. |

### Rules the tests hold (`tests/theme-registry.test.ts`)

1. Every folder is registered under its own id, and every manifest keeps to `theme.schema.json`.
2. A full theme has no signature; no two themes share one.
3. Every rule in a theme's `styles.css` is under `[data-layout='<id>']`, or `[data-theme='<id>']` for a store theme
   (keyframes aside; an `@scope` whose root is under it counts). That is what makes loading
   only the active theme's CSS lose nothing.
4. `components.ts` exports exactly the slots the manifest lists; theme components carry no `<style>` of their own. A
   lazily imported component's own CSS would reach the page only after its script, so a theme's styles all live in
   `styles.css`, which is in the server's HTML.
5. Core code never imports from `src/themes`; only the registry does.

### Where the theme's CSS sits in the cascade

The layouts used to be bundled into the root stylesheet. That file has been over the 256 KB inline limit
(`inlineStyleThreshold`), so it was linked, and a linked stylesheet comes after every inlined one: in effect the
layouts came after the route styles and after the styles Svelte injects for the home sections and product cards
(`css: 'injected'`). Loaded per theme, the `<style id="theme-layout">` is written just before the shell, after every
stylesheet in the head, so rules of equal specificity go the same way as before.

Without the layouts the root stylesheet is about 225 KB and would be inlined again, which moves it before the route
styles and changes looks where two rules tie (the listing's "more" button went from 500 to 600 weight). The limit is
therefore 128 KB for now, which keeps today's order exactly; inlining the root stylesheet is a separate change to check
on its own (it would also save the render-blocking request the limit was set for).

What each theme replaces and honours, what it needs from the engine, and the contract version rules are in
[theme-compatibility.md](theme-compatibility.md); a test fails when a registered theme has no row there.

## Why not a separate repo yet

- The contract is still moving every day. Each new theme adds hook classes to the shared components (`site-brand`,
  `head-*`, `foot-*`, `cart-*`, `edp-*`, ...). In one repo that is one PR; across repos it is two PRs, a published
  version and a bump, for every hook.
- A theme is mostly CSS over core's markup, so it is only testable against a core build. One build, one test run
  (CI is down on billing; local tests stand in) and one deploy keep it cheap.
- Nothing outside this storefront consumes themes yet.

### How it moves out later

The folder is already the package: it imports only `$lib/theme/contract` and its own files. When the hook classes
are stable enough to version:

1. Publish the contract and the hook list as `@misiki/storefront-theme` (types + the schema).
2. Move `src/themes/<id>` to `packages/theme-<id>` (bun workspace), then to its own repo or npm package if wanted.
3. The registry's globs become a list of installed theme packages; nothing else in core changes.

## One source for the engine and the admin (phase 3)

**Built.** Before, the engine's `ext/layouts/premium.go` held the premium list (id, name, niche, summary, tokens, and
each home page as a Go `arrange` func) and `full_theme.go` held `fullPremium`; the storefront kept its own copies.
Now each theme's `theme.json` is the one record:

1. The catalogue fields (above) are in each manifest, kept by `theme.schema.json` and `tests/theme-registry.test.ts`:
   all six or none, orders unique, a signature equal to the theme's own tokens and faces, each of the look's four
   sections used once, and the card picture at `/_panel/images/themes/<id>.webp`.
2. `bun run themes:catalog` writes `themes.catalog.json`: every `src/themes/*/theme.json`, sorted by id, `$schema`
   left out. `bun run themes:check` (and the registry test) fails when it is out of date with the manifests.
3. GoCommerce embeds a copy, `ext/layouts/catalog/themes.catalog.json` (`go:embed`, `catalog.go`), and builds
   `premiumThemes` (sorted by `order`) and `fullPremium` (`full: true`) from it. A manifest without `order` is not a
   premium theme, so the store themes phase 2 brings (Garden Bazaar, Aurum, kind `store`) are skipped there: the
   engine keeps them as its own Go data (`componentThemes`) until it reads them too. A catalogue the engine could not
   draw (an unknown look, a section twice, a face in `tokens`) panics at start-up, so it fails every engine test;
   `catalog_test.go` pins the list, its order and the full themes, and checks each card picture is a panel file.
4. `bun run themes:sync [gocommerce dir]` copies the file into a GoCommerce checkout. Drift fails a check in each repo:
   `bun run themes:drift [gocommerce dir]` here (GoCommerce master through `gh api` when no dir is given), and
   `.\scripts\themes-catalog.ps1` there (this repo's gov2 from GitHub, or `-From <checkout>`).
5. The admin's Themes page keeps reading `/x/layouts/premium-themes`. Each theme now carries `preview`, its
   `previews.card`, and the card draws that picture (`ThemePicture`'s `path`).

The registry imports only the fields the storefront draws from (one glob per field), so the catalogue fields never
reach the shared bundle.

**Changing a premium theme**: edit its `theme.json`, run `bun run themes:sync`, and open the two PRs together; the
engine's tests fail if its copy and its pinned list disagree.

## Phases

1. **Built (this PR).** Contract, registry, loader; the nine layout themes (Heirloom, Runway, Market Day, Glow,
   Circuit, Hearth, Playground, Ribbon, Garnet) moved to `src/themes/<id>` with their manifests; Heirloom's missing page
   is the first replaceable part (`NotFound`); layout CSS no longer in every store's stylesheet. Looks unchanged.
2. **Store themes. Built**, but for the product page. Garden Bazaar and Aurum are `src/themes/garden-bazaar` and
   `src/themes/aurum`, `kind: 'store'`, each with its own fonts and browser bar colour in its `theme.json`, and Aurum's
   two options there too. Their parts are slots: `Nav`, `Footer`, `Home` (composer), `Homepage`, `NotFound`,
   `CategoryRail`, `BagHeading`, `CheckoutNav`; nav, footer, composer, listing, bag, checkout, two of the error pages
   and homepages.ts draw `themeParts`. What both themes share (the store's identity, the home sections) is
   `src/lib/theme/store-kit`. Their styles are scoped under `[data-theme='<id>']` and written into their own stores'
   pages only. Still to move, in a follow-up after the product page's open pull requests land: `DetailTools` and the
   product page's own missing page (`products/[slug]/+error.svelte`), which keep the old `src/lib/theme/aurum` and
   `src/lib/theme/garden-bazaar` files until then. Lime, Noor, Wine and Organic moved as they were (owner, 23 Dec
   2026: "Old lime, noor, wine, organic move") to `src/themes/<id>`, `kind: 'legacy'`: picked by the store record's
   theme name, their tokens still in `app.css`, their styles still inside their parts. Their `Nav`, `Footer`,
   `Homepage` and the new `ProductCard` slot load for their own stores only; homepages.ts keeps only the default
   theme's. The product page has no Litekart part to move.
3. **Built (23 Dec 2026).** Engine and admin from the manifest (above).
4. **Optional:** packages or a theme repo, when the hook contract is stable.

The default theme (with `street.css`) stays core: it is the base every layout draws over.

## Phase 1: how it was checked (21 Dec 2026)

- **Same looks.** The build before and after, side by side against the demo store through a read-only proxy that names
  each theme (`store_theme`) as the engine does. Home, listing, product, bag with one line, and a missing page, at 390
  and 1440, for all nine layouts, the default theme, Garden Bazaar and Aurum: the computed style and box of every
  element in the page compared, and full-page screenshots. No difference anywhere except elements caught at another
  frame of an animation that runs on its own (the home page's swaying pictures, loading pulses, the bouncing 404 icon).
- **Bundle.** The root stylesheet every store loads: 297,729 to 224,576 bytes (47.6 to 38.0 KB gzipped). Each layout's
  styles are now written into its own stores' pages only (1.1 to 3.3 KB gzipped), and the browser takes them from the
  page instead of downloading them again. A default-theme store fetches no theme file at all; a Heirloom store fetches
  one 1.4 KB script, its missing page.
- **Tests.** `tests/theme-registry.test.ts` (the rules above), the existing layout and theme tests unchanged, and the
  full unit suite, `bun run build` and `svelte-check` (94 errors, the same as before).

## Phase 2: how it was checked (23 Dec 2026)

- **Same looks.** The build before (`origin/gov2`) and after, side by side against a local engine with the demo
  catalogue, the theme named per visit by a cookie the test build alone read (as the engine's `store_theme` would).
  Home, listing, a category, a product, the bag with one line, checkout's address step, the missing page and a
  missing product, at 360 and 1440, for Aurum, Garden Bazaar, the default theme and Heirloom: full-page screenshots
  compared pixel by pixel, and the computed style and box of every element. All identical. The only difference seen,
  a product page's height at 1440, came and went between two runs of the same build: the related products under it
  load when the page is scrolled near them, and the local engine sometimes answered that request with an error.
- **Where the styles sit.** They used to be in the root stylesheet, before `street.css` and the components' styles;
  now they are written into the page after every stylesheet, like a layout's. Unscoped rules were put under the theme
  with `:where([data-theme='<id>'])` (and Garden Bazaar's `@scope` root likewise), so no selector's weight changed,
  and the comparison above found no rule that now wins where it used to lose.
- **Chunks.** A store theme's parts are not a manual chunk (`vite.config.ts`): a manual chunk takes in every module
  its modules import, and Aurum's import the product card, the newsletter form and the cart, so every page loaded
  those from Aurum's file, 45 KB gzipped more for every store (and the server build failed). Rollup chunks them as
  the dynamic imports they are; their styles stay a chunk of their own.
- **Bundle**, a default-theme store at 360 px, what the browser fetched (gzipped): the root stylesheet 42.4 to
  35.5 KB; the home page's scripts 489.4 to 479.6 KB and its HTML 179 to 140 KB raw (Garden Bazaar's styles were in
  its inline styles as well); the product page's scripts 565.5 to 563.7 KB; the listing's 514.1 to 520.1 KB, because
  Rollup's chunk merge (`experimentalMinChunkSize`) now folds a different set of small modules into a chunk the
  listing loads (some home-page sections, the blog post page and `store-kit`, where it used to fold in Aurum's and
  Garden Bazaar's headers and footers). With the stylesheet, every page is smaller: home 16.5 KB, listing 0.9 KB,
  product 7.9 KB. An Aurum store adds its parts (7.8 KB gzipped) and its styles in the page (39 KB, 8.1 KB
  gzipped); a Garden Bazaar store 10.3 KB and 38 KB (8.9 KB gzipped). No other store fetches either.
- **Tests.** `tests/theme-registry.test.ts` (the rules above, now for both kinds, and a store theme loading by the
  engine's name only), the full unit suite, `bun run build`, `svelte-check` (95 errors, the same as before: the moved
  files carry theirs), `premium-themes.spec.ts` and `heirloom-theme.spec.ts` (which wears Garden Bazaar) against a
  local engine, and the members flow. `home-first-screen.spec.ts` fails before and after alike on the demo catalogue,
  which has no product pictures.
- **The Litekart themes**, moved later the same day. The same captures for Lime, Noor, Wine and Organic, before
  (`origin/gov2`) and after, with the store record naming each: Noor and Organic identical. Lime differs only in the
  build time its footer prints. Wine differs only in its home page's floating hero shapes: they move on a timer,
  and two runs of the same build differ the same way. Aurum, Garden Bazaar, Heirloom and the default theme are still
  identical. Making them packages first kept Wine's and Organic's home pages on every store's pages, as the static
  imports had before: Rollup's small-chunk merge folded `consent-banner.svelte` into Wine's chunk (21 KB gzipped). A
  theme's parts entry now carries one side effect (`themePartsSideEffect` in `vite.config.ts`), because Rollup never
  merges into a chunk whose side effects would then run somewhere new. Against the store-theme step, on the same engine,
  a default store's scripts went 609.5 to 576.7 KB gzipped on the home page, 632.8 to 627.7 on the listing and 564.0
  to 558.7 on a product. Those totals include the product page's code, which the home page and the listing now fetch
  when idle (`preload-product.ts`). A Lime, Noor or Wine store adds its own parts, 7 to 14 KB gzipped.

> Known cost (merge of phase 2 into phase 3): the registry reads each manifest's `fonts` and `themeColor` for store and legacy themes, and a named glob import fails the build for a layout theme that lacks the key, so it imports the whole files. That puts the catalogue fields of the layout themes back into the shared bundle (about 21 KB, 5 KB gzipped). A build step that drops them would take it out again.

## Phase 3: how it was checked (23 Dec 2026)

- **Same premium list.** The engine's `GET /api/admin/x/layouts/premium-themes` answer captured from the code before
  the change and after it, in five states: a fresh store; a store that asked for Runway and Heirloom with Heirloom
  granted and active; an install with a theme price; a second store on that install; a store that paid for Heirloom and
  asked for Glow. Every field of every theme the same, in the same order, once the new `preview` field is set aside;
  each `preview` is the `/_panel/images/themes/<id>.webp` the panel used before.
- **Same pages.** `PremiumDocFor` for every theme id (the nine, the store themes, an unknown one) against every
  category look and none, `themeTokens`, `wearing`, `isFullPremium`, `activatable`, `previewNamable` and
  `requestable`: byte-identical JSON before and after.
- **Same Themes page.** The panel's Themes page on a local engine with demo data, at 390 and 1440 px: the same nine
  cards in the same order with the same pictures (the Premium themes section's screenshots pixel-identical), and no
  console errors.
- **Tests.** `tests/theme-registry.test.ts` and the full unit suite, `bun run build`, `bun run themes:check` and
  `bun run themes:drift` against the engine's branch; in GoCommerce `go test ./ext/layouts/...` and the three packages
  that import it. The full engine suite could not be judged locally that day (the shared test database ran out of
  connections); CI's run stands for it.
