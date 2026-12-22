# Theme architecture: themes as packages, separate from core

Owner, 21 Dec 2026 (Telegram): "I think now it's a good time to separate themes from core because we are
building many themes". This is the spec, and phase 1 is built (see the end).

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
`store_theme`, lazy-loaded and covered by the tests. (The engine still has to list it; see "One source for the engine
and the admin".)

### The manifest (`theme.json`)

| Field | Now | Meaning |
|---|---|---|
| `id` | yes | Folder name and the engine's `store_theme` value. |
| `name`, `niche` | yes | As the engine's premium list shows them. |
| `kind` | `layout` | Structural CSS over the default theme, so every shared component and plugin keeps working. Phase 2 adds `store` (Garden Bazaar, Aurum: own `data-theme`). |
| `full` | yes | Drawn on every page and only when the engine names it (`fullPremium`). |
| `signature` | yes | Four tokens that name the theme for stores that copied it into their home page before the engine named it. `null` for a full theme. |
| `options` | yes | Theme settings the theme decides for itself (Runway's filter drawer, Market Day's add buttons). |
| `components` | yes | Slots it replaces, each exported by `components.ts`. |
| `tokens`, `fonts`, `summary`, `home` (section arrangement), `previews` (images), `grant` | phase 3 | The engine's catalogue data, moved here when the engine reads this file. |

### Rules the tests hold (`tests/theme-registry.test.ts`)

1. Every folder is registered under its own id, and every manifest keeps to `theme.schema.json`.
2. A full theme has no signature; no two themes share one.
3. Every rule in a theme's `styles.css` is under `[data-layout='<id>']` (keyframes aside). That is what makes loading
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

Today the engine's `ext/layouts/premium.go` holds the premium list (id, name, niche, summary, tokens, home sections)
and `full_theme.go` holds `fullPremium`; the storefront kept its own copies (`SIGNATURES`, `FULL_THEMES`,
`LAYOUT_OPTIONS`), now in `theme.json`. The admin's Themes page reads the engine's `/x/layouts/premium-themes`, so it
follows the engine.

The plan:

1. Move the catalogue fields (`summary`, `tokens`, `fonts`, `home` as data instead of a Go `arrange` func,
   `previews`) into each `theme.json`.
2. `bun run themes:catalog` writes `themes.catalog.json` (all manifests, sorted) from `src/themes/*/theme.json`.
3. GoCommerce embeds a copy (`ext/layouts/catalog/themes.catalog.json`, `go:embed`) and builds `premiumThemes` and
   `fullPremium` from it; a Go test fails if the copy and the code disagree. A sync script copies the file across;
   a check in each repo fails on drift.
4. The admin keeps reading the engine's list, which now comes from the same file; preview images come from the
   theme's `previews` paths.

Not in phase 1: an agent is changing `ext/layouts` for the paywall right now, and this would collide with it.

## Phases

1. **Built (this PR).** Contract, registry, loader; the nine layout themes (Heirloom, Runway, Market Day, Glow,
   Circuit, Hearth, Playground, Ribbon, Garnet) moved to `src/themes/<id>` with their manifests; Heirloom's missing page
   is the first replaceable part (`NotFound`); layout CSS no longer in every store's stylesheet. Looks unchanged.
2. **Store themes.** Garden Bazaar and Aurum move to `src/themes/garden-bazaar` and `src/themes/aurum` as
   `kind: 'store'`, with their own fonts. Their parts become slots: `Nav`, `Footer`, `Home` (composer), `Homepage`,
   `NotFound`, `CategoryRail`, `DetailTools`, `BagHeading`, `CheckoutNav`; their static imports in core components
   (nav, footer, composer, listing, product page, bag, checkout, the three error pages, homepages.ts) give way to
   `themeParts`. Their CSS (40 KB and 15 KB, not fully scoped today) gets scoped and lazy. Lime, Noor,
   Wine and Organic (legacy Litekart, out of design scope) move as they are or are retired, owner's call.
3. **Engine and admin from the manifest** (above), after the paywall work lands.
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
