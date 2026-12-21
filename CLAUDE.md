# Svelte Commerce

Open-source headless storefront: SvelteKit 2 + Svelte 5 (runes) + TypeScript + Tailwind 3.4 +
shadcn-svelte/bits-ui, talking to any of 26 commerce backends through `@misiki/*-connector`
packages. Services, stores and load functions come from `@misiki/kitcommerce-core`; the UI lives here.

## UX and design system

Every storefront UI change follows the project UX system. Read it before touching a route or
component, and audit before redesigning:

@UX_SYSTEM.md

Owner decisions that still bind are one line each in `docs/decisions.md`; read it before proposing
a change. Finished plans, audits and reports are not kept in the tree: git history is the archive.

## Facts worth not rediscovering

These cost real effort to establish. Read them before exploring, and if you spawn subagents, put
the relevant ones in their prompts so each does not re-derive them.

**Verifying**

- **The members flow must pass before merging** any change to sign-in, prices, the bag or checkout:
  `bun run test:members-flow`. It walks a members-only-prices store (GoCommerce D449) at 360 px:
  guest prompt, email sign-in, prices on first load, reload, back and a new tab, add to bag, the
  badge count, drawer +/−, a typed quantity on the bag page, a size variant with its own price and
  stock reaching the bag with its quantity, then checkout to the payment step.
  The paths it guards are the `FLOW` list in `.github/workflows/members-flow.yml`, which runs it on
  every pull request into gov2 (the only copy of the list: change it there). Locally it needs an
  engine at or after D449 on `MEMBERS_FLOW_ENGINE` (default `http://127.0.0.1:8090`, admin token
  `dev-token`) and this app built and served against it on `MEMBERS_FLOW_STORE` (default
  `http://127.0.0.1:4173`). It turns switches on and adds a product and a shopper, so it refuses
  any engine that is not on loopback: never point it at a live store or demo.
- Types: `bun run check`. Baseline on 2026-12-21 is **95 errors, 80 warnings, 45 files**, all
  pre-existing. Compare against that number; do not treat it as your regression.
- Unit tests: `bunx vitest run`. Playwright specs expect the app on `http://localhost:3000`.
- Playwright: launch with `chromium.launch({ channel: 'chrome' })`. The bundled browser build is
  not installed. From Git Bash, prefix a route argument with `MSYS_NO_PATHCONV=1` or `/products`
  is rewritten into a Windows path.
- The theme comes from the store record (`store.theme`) when the backend has one, else it is the
  default theme. There is no env override (`docs/decisions.md`, 2026-10-27).

**The local backend**

- The active connector is Litekart (`kitcommerce.config.ts`), and `.env.example` points it at the
  hosted demo API: `PUBLIC_LITEKART_API_URL=https://api.litekart.in`, `PUBLIC_LITEKART_DOMAIN=arialshop.com`.
  Litekart reads store identity, menus and plugin toggles live from that API, so
  `src/lib/core/connectors/default-store.json` and `static-store.ts` are out of the picture here —
  they serve the connectors that have no store record of their own.
- Re-verify against the live backend before treating any absent control as configuration rather
  than a bug.
- A missing product image is demo data, not a defect. A component that collapses to zero height
  because the image is missing is a defect.

**Ownership: what you may not edit**

- `src/lib/core/**` and `node_modules/**` are package-owned (`@misiki/kitcommerce-core`, the
  connectors). Wrap behaviour at the call site, or in the active connector's module under
  `src/lib/core/connectors/`; never edit in place.
- `src/lib/theme/{wine,organic,lime,noor}/**` is out of design scope. Do not break it, do not
  design for it.
- `package.json` and `bun.lock` are often modified by a parallel session working in this same
  directory. Leave them alone unless the task is about dependencies.

## Conventions

- Backend: no file names a connector. `vite.config.ts` resolves whichever `@misiki/*-connector`
  `package.json` installs (override with `PUBLIC_CONNECTOR`) and exposes it as `$connector`;
  `src/lib/core/connectors/active.ts` is the single module wrapping it, for every backend. App
  code never imports a connector package by name; use `$lib/core/services`.
- Tokens: `src/app.css` (per `[data-theme]` HSL variables) mapped by `tailwind.config.ts`. Use the
  semantic utilities (`bg-background`, `text-muted-foreground`, `border`, `bg-primary`, …), the
  `--radius`-derived `rounded-*` scale and `.page-width`. No hard-coded hex colours or arbitrary
  `z-[…]` values in components.
- Themes: each premium theme is a package, `src/themes/<id>/` (theme.json, styles.css with every rule
  under `[data-layout='<id>']`, optional components.ts). Core reaches themes only through
  `src/lib/theme/registry.ts`; a new theme is a new folder, no core edit (`docs/theme-architecture.md`).
- Primitives: `src/lib/components/ui/*` (shadcn-svelte). Do not add another UI library.
- Svelte 5 only: `$props`, `$state`, `$derived`, snippets. No `<svelte:component>`, no legacy stores in new code.
- Formatting: Prettier (tabs, single quotes, no semicolons) — `bun run format`.
- Verify: `bun run check` for types, `bunx vitest run` for unit tests, `bun run test:e2e` for
  Playwright (expects the app on `http://localhost:3000`).
