# Svelte Commerce UX system

This is the stable, project-wide UX and design-system contract for the storefront. It is layered
on purpose so that page work never restates the rules:

1. **Stable master prompt** (sections 3–8): permanent UX, design-system, accessibility and
   engineering rules. Change only when the product direction changes.
2. **Project context** (sections 1–2): brand, audience, stack and constraints. Update only when
   the product or stack changes.
3. **Page task**: one or two lines naming the route or component to improve. See section 9.

Do not repeat colours, spacing, component behaviour, accessibility rules or responsive rules in a
page task. Those belong here. Repository-level findings live in `docs/UX_AUDIT.md`.

**Active scope: the default theme.** The repository ships five themes, and the theming mechanism
must keep working, but design and audit work targets the default theme only. Do not design for
wine, organic, lime or noor, and do not spend a page task reconciling them. Shared files are still
shared: when you change one, keep it safe for the other themes without designing for them.

---

## 1. Project context

```text
Product: Svelte Commerce, an open-source headless storefront (SvelteKit), one codebase for many merchants.
Primary users: shoppers on a merchant's storefront, majority on mobile; merchants configure, they do not code.
Merchant types: multi-category by design. Design target: the default (editorial) theme.
                Also shipped, and out of scope for design work: wine, organic, lime, noor.
                The public demo (arialshop.com, Litekart) is a jewellery store; treat it as one merchant, not the product.
Primary business goal: conversion, with product discovery as the path to it.
Brand personality (system baseline, per-theme tokens on top): quiet, product-first, trustworthy, fast, compact.
Current stack: SvelteKit 2.17 · Svelte 5.19 (runes: $props/$state/$derived; no <svelte:component>)
               TypeScript 5.7 · Vite 6 · Bun for scripts
               Tailwind CSS 3.4 (+ tailwindcss-animate, @tailwindcss/typography, tailwind-scrollbar,
               tailwind-variants, tailwind-merge, clsx)
               shadcn-svelte 0.14 (style "new-york", base "slate") on bits-ui 1.0-next
               vaul-svelte (mobile drawers/sheets) · embla-carousel-svelte (carousels)
               @lucide/svelte (icons) · svelte-sonner (toasts) · sveltekit-superforms + formsnap + zod (forms)
               @misiki/kitcommerce-core (services, stores, composables, load functions, SEO/analytics plugins)
Supported backends: 26 connectors (@misiki/<platform>-connector). Exactly one is active, resolved from whichever
               package.json installs (currently Litekart); no file in the repo names a connector. App code
               never imports one by name; everything resolves through $lib/core/services.
Must preserve: backend-neutral components, SSR, SEO (SeoHeader/Canonical/structured data), analytics hooks,
               cart/checkout/auth logic, URL and query-parameter contracts, data-testid hooks used by tests,
               and runtime theme switching (data-theme on the root wrapper).
Primary locale/currency: store-driven at runtime. Defaults in src/lib/core/connectors/default-store.json are
               en / USD; the Litekart demo runs INR. Never hard-code either.
Accessibility target: WCAG 2.2 AA.
Performance target: fast, stable pages with visible loading states and no avoidable layout shift.
```

## 2. Codebase map for UX work

| Concern | Where it lives | Notes |
| :-- | :-- | :-- |
| Design tokens (source of truth) | `src/app.css` | HSL triplets on `:root` and one `[data-theme='…']` block per theme; `--radius`, `--container-max`, `--container-gutter`, `--font-heading`, `--font-body`. |
| Token → utility mapping | `tailwind.config.ts` | `bg-background`, `text-foreground`, `text-muted-foreground`, `border`, `bg-primary`, `bg-muted`, `bg-card`, `bg-popover`, `bg-success`, `bg-destructive`, `ring`; radius scale derived from `--radius`; shadows `shadow-xs`, `shadow-z-1/z-2/z-10`. |
| Page container | `.page-width` in `src/app.css` | The single content rail: `min(--container-max, 100% - 2 × --container-gutter)`. Use it; do not add another max-width. |
| Headless/accessible primitives | `src/lib/components/ui/*` | shadcn-svelte on bits-ui: button, input, select, dialog, sheet, drawer, popover, dropdown-menu, tabs, collapsible, skeleton, tooltip, checkbox, radio-group, switch, pagination, table, sonner. |
| Storefront components | `src/lib/components/*` | nav (header, mega-menu, search, cart drawer, bottom nav), product-catalogue (listing, filters, product card), home, cart, checkout, address, auth, common (footer, pagination, modal). |
| Theme-specific surfaces | `src/lib/theme/<theme>/*` | The default theme owns `src/lib/theme/default` (homepage and product card). The other four are out of scope; leave their files alone. |
| Routes | `src/routes/(www)`, `(my)`, `(legal)` | Product page UI is in `src/routes/(www)/products/[slug]/components`. Listing routes: `/products`, `/categories/[slug]`, `/collections/[slug]`, `/[slug]`. Checkout: `/checkout/{cart,address,payment,success,failed}`. |
| Core (from the npm package) | `@misiki/kitcommerce-core` via `$lib/core/*` | Services, stores (cart/wishlist/user/product), composables, load functions, SEO and analytics plugins, `LazyImg`, `getImageCDNUrl`. Not editable here; the UI is. |
| Tests | `tests/*.test.ts` (vitest + testing-library), `tests/*.spec.ts` (Playwright, baseURL `http://localhost:3000`) | Keep `data-testid` hooks stable. |

Commands: `bun run dev` · `bun run check` (svelte-check) · `bun run test:unit` · `bun run test` (Playwright) · `bun run format` · `node scripts/check-tokens.mjs` (fails on any colour outside the tokens).

The semantic token names used in this document map onto the existing variables. Do not add a
second token vocabulary; extend `src/app.css` and `tailwind.config.ts` when a primitive is
genuinely missing.

| Semantic name | Existing variable / utility |
| :-- | :-- |
| canvas | `--background` · `bg-background` |
| surface | `--card` / `--popover` · `bg-card`, `bg-popover` |
| surface-muted | `--muted` · `bg-muted` |
| text | `--foreground` · `text-foreground` |
| text-muted | `--muted-foreground` · `text-muted-foreground` |
| border | `--border` · `border` (default border colour) |
| primary / primary-hover | `--primary` · `bg-primary` (the action colour as a fill); `--primary-hover` · `bg-primary-hover` |
| primary ink | `--primary-ink` · `text-primary`, `border-primary`, `ring-primary`, and `bg-primary-ink` for a line, bar or dot (the action colour as ink; the text colour where the fill does not read on the canvas, as the default theme's yellow does not) |
| accent | `--accent` · `bg-accent` |
| success | `--success` · `bg-success` |
| sale | `--sale` · `text-sale` (savings: "% off", offer lines) |
| info | `--info` · `bg-info`, `text-info` |
| warning | not defined yet; add `--warning` / `--warning-foreground` in `src/app.css` and `tailwind.config.ts` before first use |
| danger | `--destructive` · `bg-destructive` |
| focus | `--ring` · global `:focus-visible` ring in `src/app.css` |

Known foundation gaps to close through the design system, not inside pages: no `warning` token,
no `primary-hover` token, no named z-index scale (arbitrary `z-[…]` values compete),
`dark:` utilities are emitted without a dark token set, and
`src/routes/styles.css` is an unused SvelteKit starter stylesheet. `docs/UX_AUDIT.md` holds the
current state and priorities.

---

## 3. Product direction

Use a **quiet, product-first commerce system**: modern, compact, trustworthy, fast, and easy to
scan. The product and its decision-making information carry the page, not decoration.

Compact is a conversion goal, not a taste. A shopper who can see fifteen products without
scrolling compares more of them than one who can see eight, and every pixel a page spends on a
display heading, a wide filter rail or a generous gutter is a pixel not spent on merchandise.
When a rule in section 4 and a page's appetite for whitespace disagree, the rule wins.

Use these products as references for principles, not as layouts to copy:

- **Shopify:** efficient commerce patterns, clear actions, predictable system behaviour.
- **Apple:** strong hierarchy, disciplined typography, product-led presentation.
- **Stripe:** clear information grouping, polished states, restrained visual depth.
- **Linear:** compact density, consistent spacing, minimal interaction noise.
- **Baymard research:** product discovery, filtering, product-page, cart and checkout behaviour.
- **Bewakoof:** the default theme's merchandising patterns and density (owner, 2026-10-29): the
  card's label, rating pill, brand line and one-line price; round sub-category pictures, filter
  chips and the Sort | Filter bar on listings; the edge-to-edge picture, low-size hints and Key
  highlights on the product page. Patterns only, never its brand, copy or imagery, and the owner's
  settled decisions (sentence case, Inter, honest data) win where it differs.

The store chooses each of those patterns in its GoCommerce theme settings (`card_*`, `list_*`,
`pdp_*`, `type_scale`, `heading_weight`, `density`, `sale`); the defaults in
`src/lib/composer/theme-options.ts` and `src/app.css` apply only where a store left a key unset.
A new default-theme choice a merchant could reasonably want different is added as a setting, not
hard-coded. `docs/decisions.md` (2026-10-29) lists them.

The storefront must remain themeable for different merchants. Brand identity is expressed through
tokens, media, typography and limited accent treatments, not page-specific CSS rewrites.

## 4. Implementation architecture

Build on the small design system that already exists:

- CSS custom properties in `src/app.css` are the source of truth for tokens.
- Tailwind utilities mapped to semantic tokens in `tailwind.config.ts`.
- The accessible headless primitives already in use: shadcn-svelte on bits-ui, vaul-svelte for sheets.
- Reusable Svelte 5 components with documented sizes, variants, states and responsive behaviour.
- A dedicated internal `/design-system` route (or Storybook) for component review once components are shared.

Do not introduce a second competing UI library. Preserve working commerce logic and replace visual
structure incrementally.

### Foundation tokens

- Colours: `canvas`, `surface`, `surface-muted`, `text`, `text-muted`, `border`, `primary`,
  `primary-hover`, `accent`, `success`, `warning`, `danger`, `focus` (mapped in section 2).
- Typography: on the default theme, headings are bold Inter (`--font-heading`, weight 700) and
  body text is Inter (`--font-body`) (owner, 2026-12-21, `docs/decisions.md`; replaces the serif of
  2026-12-12). A store's chosen font or heading weight replaces either. `font-serif` is the heading face.
- Spacing: a 4px base scale of 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 (Tailwind 1–16). Live in the
  4–24 range; 32 and above separate page regions, not elements. The page-level steps are tokens in
  `src/app.css`: `--space-section` (24–40px) between page sections, inside a full-bleed band and
  above the footer, and `--space-home` (1.4 times that, 34–56px, never under the section spacing) between home-page sections; `--space-head` (16–24px) from a section heading to its content;
  `--grid-gap-x` / `--grid-gap-y` (10–16px / 14–20px) between product cards wherever they appear
  (`.product-grid`).
- Radius: 8px for controls, 12px for cards, 16px for large surfaces, expressed through the
  `--radius`-derived scale (`rounded-sm/md/lg/xl`) so square themes stay square. No arbitrary radii.
- Elevation: borders for normal grouping; shadows only for floating layers (dialogs, menus,
  drawers, sticky controls).
- Motion: `duration-fast` 150ms (feedback), `duration-panel` 220ms (panels, route crossfade),
  `duration-emphasis` 300ms (product morph, success, card-image hover), `duration-exit` 160ms
  (panel exits); `ease-standard` / `ease-exit`. Move with `transform` and `opacity` only. Script
  transitions come from `$lib/motion`, never `svelte/transition`. Under reduced motion nothing
  moves and nothing snaps: movement becomes a fade of the same length. Contract:
  `docs/superpowers/specs/2026-10-01-motion-layer-design.md`.

### Density rules

Compact is the default, not a variant. Every number below is a ceiling: if a page can do its job
in less space, it should. Density is bought from chrome — headings, gutters, rails, padding —
never from the product, the information a shopper decides on, or a touch target.

- Controls: 36–40px on desktop for primary actions; 28–32px for dense secondary controls
  (filter chips, rail rows, sort triggers, table rows). Never below the WCAG 2.2 24px target
  minimum.
- Mobile: important actions stay at least 44px. A control that only ever renders above 768px is
  not a mobile target and takes the desktop sizes.
- Secondary navigation keeps the WCAG 24px floor rather than 44px: breadcrumbs, carousel dot
  indicators (44px dots overflow a phone row at nine slides) and the 30px announcement strip
  (marked `data-target="secondary"` for the audit). A link that repeats a bigger link to
  the same place in the same card, such as a card title beside its image, is covered by that bigger
  target. Inputs and text areas are 16px on phones, or iOS zooms the page when they take focus.
  `scripts/audit-pro-max.mjs` checks all of this per route at 390px (touch) and 1280px.
- Gutters: 16px mobile, 24px tablet, 32–48px desktop (the `--container-gutter` clamp).
- One content container, 1240–1440px. No second max-width.
- Vertical rhythm, one value per scope and never two at once: 8px inside a component, 12–16px
  between components in a column, 24–40px between major page regions. Past 40px only for a
  deliberate editorial band. A component that sets its own margin inside a `gap` column is
  setting the space twice.
- Prefer fewer, better-grouped surfaces over cards inside cards.
- Avoid oversized headings, excessive vertical gaps, pill-shaped styling everywhere, heavy
  gradients, glassmorphism and decorative animation.

### Type scale

One size per role, as `--type-*` tokens in `src/app.css` (with `--leading-*`, `--tracking-*` and
`--weight-heading`); a component reads the token for its role rather than restating a size. Fluid
steps hold their phone size on phones and reach the desktop size near the 1240px rail. The tokens
are declared on the default theme only; the composer's sections, which every theme shares, read
them with their old values as the fallback, so another theme's composed page keeps its look.

The store's GoCommerce theme settings move this one ladder; unset, the table below applies.
`type_scale` moves every step together: `standard` is the table, a 16px body (owner, 2026-10-29);
`compact` is a step smaller, a 14px body; `large` a step larger, an 18px body. `heading_weight` is
`--weight-heading`, the weight of every heading but the hero (500 unset). `density` moves the
spacing tokens and the gutter: `compact` is the spacing bullet above, and `comfortable` and
`spacious` widen each. The values are in `src/lib/composer/theme-tokens.ts`, and a test holds
`src/app.css` to its `standard` and `compact` sets.

| Role | Token | Phone → desktop | Weight | Line height | Used for |
| :-- | :-- | :-- | :-- | :-- | :-- |
| Display | `--type-display` | 34 → 68px | 800 | 1.02, −0.025em | The hero headline only (D140) |
| Section title | `--type-section-title` | 26 → 36px | heading | 1.15, −0.015em | A heading over a band: home shelves, customer ratings, related products |
| Product title | `--type-product-title` | 26 → 32px | heading | 1.15, −0.015em | The product page h1, in its half-width column |
| Page title | `--type-page-title` | 22 → 28px | heading | 1.15, −0.015em | Listing, account and checkout titles (`.page-heading`), empty states, the product price (600) |
| Heading | `--type-heading` | 16 → 18px | heading | 1.3 | h3: tiles, columns, benefits; the contact page's panel headings (600); also the hero's lead line (400, 1.5) |
| Body | `--type-body` | 16px | 400 | 1.5 | Paragraphs a shopper reads: section copy, product description; the product card's price (700) and the footer's column headings (600) |
| UI | `--type-ui` | 14px | 400–700 | 1.4 | Links, buttons (500, 10px corners: `--weight-button`, `--radius-button`), controls, specs, supporting lines, the phone menu, filter chips; the brand line (700) and name on a product card and the product page |
| Dense | `--type-dense` | 13px | 500–600 | 1.35 | A listing's description, sub-category names, the card's was-price, saving and rating, the announcement strip, the contact page's captions |
| Label | `--type-label` | 12px | 500–700 | 1.3–1.5 | Eyebrows (the hero's pill at 700), counts, captions, the header's one-row navigation, the card's quick-add button; the floor |

- A heading that only labels a panel or a control — the cart's "Price summary", an option's name
  on the product page — takes the UI or label step, not a title step.
- 11px is for a badge only, never for a sentence. Nothing a shopper reads goes below 12px. Still
  under it, in markup every theme shares: the filter sheet's section names, the phone pagination
  count, labels on the checkout address and payment steps, and the search key hint.
- Supporting text is never low-contrast merely to appear elegant.
- A listing, account or checkout title sits at the bottom of the page-title band — it labels the
  content, it is not the page's message. Only the hero is display-sized.
- Product price: prominent, one step under the product title.
- Weights: 400 body, 500 UI text and buttons, 600 labels, `--weight-heading` (500 unset) headings,
  800 the hero alone.
- Headings carry no positive tracking; large titles tighten slightly (`--tracking-title`).
- Sentence case everywhere, buttons and labels included. No all-caps styling (`uppercase`,
  `text-transform: uppercase`) on the default theme; owner decision, `docs/decisions.md`. The one
  exception is a store's own choice: `eyebrow_case: upper` draws the small line above a section
  heading in spaced capitals, through `--eyebrow-case`, never a class.

---

## 5. Permanent UX rules

### Global navigation

- Keep the desktop header to a compact utility row plus a clearly organised category row, only
  when both are necessary.
- The announcement strip above the header is one 30px line at every width (owner, 2026-10-30):
  dense text, an ellipsis rather than a second line, and a link that fills the bar.
- Make search immediately visible on desktop and reachable in one tap on mobile.
- Use distinct category names. Merge overlapping items such as "Custom" and "Custom Design".
- Keep wishlist, account and cart icons consistent, labelled for assistive technology, and large
  enough to operate.
- Use a focused mega-menu with grouped categories, clear hover/focus behaviour, a backdrop and
  keyboard navigation.
- Preserve user context when returning from a product page to a list: filters, sort, pagination
  and scroll position.

### Homepage

- One primary story and one primary action above the fold.
- Then category discovery, a focused product collection, concise trust evidence, and only the
  highest-value editorial content.
- Limit repeated carousels. Prefer a stable grid when users need to compare products.
- Remove duplicated content and low-value sections. A compact homepage leads to products quickly.
- Match every headline and CTA to the imagery shown.
- A section's heading may carry a small line above it (label step, 500, muted), a line under it
  (UI step on a phone, body step from 640px, muted, 36rem wide at most) and a "View all" link
  beside it; `src/lib/composer/SectionHead.svelte` draws all three, and a section without them
  draws its heading alone.

### Search and product listing

- Useful autocomplete: query suggestions, categories, recent searches, and a few products. A
  suggestion row carries enough of the product name to tell it apart from the row above it, and
  a product with no image gets the same quiet placeholder the card uses — never a derived mark
  (an initial, an index) that reads as data.
- Result counts accurate and synchronised with filters; counts share the query/filter scope. The
  count belongs on the title's line, not stacked above it as a second heading.
- Hide zero-result filter values unless they explain an already-selected state.
- Active filters as removable chips above the grid, with "Clear all".
- Sticky mobile toolbar for **Filter** and **Sort**; filters open in a bottom sheet or full-height drawer.
- Desktop filters easy to scan with counts, sensible defaults, and collapsed low-priority groups.
- The filter rail is sized by the facets it holds, not as a fraction of the viewport. Cap it near
  232px and floor it near 180px; the width a percentage rail would take on a wide screen belongs
  to the grid.
- Add columns rather than widening cards. Hold the card between roughly 150px and 200px at every
  viewport: 2 on a phone, 3 from 768px, 4 from 1024px, 5 from 1280px. Grid gaps 10–16px across,
  14–20px down.
- Product cards prioritise image, product name, price, meaningful variant information,
  availability and wishlist. No repeated merchant name in a single-brand shop.
- The card caption is one tight block, not three spaced rows: 8px below the media, 2–4px between
  title and price, price and saving on a single line. Reserve the title at its clamped height so
  every price in a row shares one baseline — a ragged price column is what makes a dense grid
  hard to scan.
- Do not hide the meaningful difference between similar products through aggressive truncation.
  Two clamped lines beat one truncated line whenever names differ in the tail; the store picks
  one or two (`card_title_lines`, one by default, as the owner's reference does).
- Reserve image dimensions and show skeletons to prevent layout shift.

### Product page

- Balanced gallery/purchase layout; keep the purchase panel visible on desktop when practical.
- Name, price, selected variant, availability, delivery/returns summary and primary CTA visible
  without unnecessary scrolling.
- Variant selection unambiguous: selected, available, unavailable, loading and error states look different.
- Many sizes or variants: progressive disclosure, a select/popover, or grouped options, not a wall of pills.
- Update price, media, SKU and availability together when variants change.
- Sticky mobile Add to Cart bar only after the primary CTA scrolls out of view.
- Zoomable images and an accessible non-WebGL fallback for 3D/AR media. Purchasing never depends on 3D support.
- Specifications, care, shipping and returns in clear accordions below the purchasing decision.
- Reviews, recommendations and recently viewed products useful and restrained.

### Cart and checkout

- Cart drawer for quick confirmation; cart page for review and editing.
- Quantity, remove, save-for-later, variant, price, discount, shipping estimate and subtotal understandable.
- One unmistakable checkout CTA; no competing primary buttons.
- Guest checkout allowed; delay account creation until it offers a clear benefit.
- Persistent labels, inline validation, correct input types and autocomplete; never clear valid
  fields after an error.
- Order summary visible on desktop; collapsible but discoverable on mobile.

## 6. States and feedback

Every component defines: default, hover, active/pressed, focus-visible, disabled, loading, empty,
error, success. Never show a blank page or region while data loads: stable skeletons for first
load, subtle progress for later updates.

## 7. Accessibility and performance

- WCAG 2.2 AA. Semantic HTML first; ARIA only when native semantics are insufficient.
- Visible keyboard focus, logical focus order, dialog focus trapping, Escape-to-close.
- Sufficient text, icon, border and focus contrast.
- Pointer targets meet WCAG minimums; about 44px for important mobile actions.
- Keyboard-only, screen reader, 200% zoom, reduced motion and forced-colours support where practical.
- Optimise images, fonts, API waterfalls and hydration. Reserve dimensions to prevent layout shift.
- Do not sacrifice usability for Lighthouse scores, but treat slow LCP, CLS and interaction
  latency as UX defects.

---

## 8. Stable master prompt

> You are the senior product designer and Svelte/SvelteKit frontend engineer responsible for Svelte Commerce. Your job is to improve the storefront as a cohesive commerce product, not redesign isolated screens.
>
> Work in this order:
>
> 1. Inspect the existing route, related components, data states, responsive behavior, and existing design tokens before proposing changes.
> 2. Audit UX first. List issues by Critical, High, Medium, and Low priority. For each issue, state the evidence, user impact, and recommended correction.
> 3. Preserve working commerce behavior, API contracts, SEO, analytics, and accessibility. Do not remove features simply to make the page cleaner.
> 4. Apply the shared Svelte Commerce design system. Reuse semantic tokens and existing components. Do not add one-off colors, spacing, typography, radii, shadows, or component variants inside a page unless the design system genuinely lacks the required primitive.
> 5. Make the experience modern, compact, product-first, and calm. Treat the density rules and type scale in section 4 as binding limits, not suggestions: a page ships denser than the one it replaces, or you say why. Use strong hierarchy, disciplined spacing, clear content, restrained motion, and minimal decorative noise. Do not use excessive gradients, glassmorphism, oversized text, nested cards, or pills for every control.
> 6. Use Shopify for commerce clarity, Apple for hierarchy, Stripe for polished information grouping, Linear for compact density, and Baymard research for e-commerce behavior. Borrow principles only; do not copy another product's brand or layout.
> 7. Design mobile-first, then verify at 360px, 390px, 768px, 1024px, 1280px, and 1440px. Important mobile actions should have approximately 44px touch targets. Desktop may look compact without making the interaction area difficult to use.
> 8. Meet WCAG 2.2 AA: semantic HTML, visible focus, keyboard operation, adequate contrast, understandable labels, meaningful alt text, accessible dialogs/drawers, and reduced-motion support.
> 9. Define and implement loading, empty, error, disabled, success, hover, active, and focus-visible states. Never leave blank areas while waiting for data. Reserve media dimensions to prevent layout shift.
> 10. Prefer existing Svelte and headless UI primitives. Do not introduce another UI library without a clear project-wide reason. Keep components reusable, typed, and backend-agnostic.
> 11. Keep content concise and helpful. Use plain language, sentence case, descriptive labels, and one clear primary action per decision area.
> 12. Before implementation, show a short design plan covering hierarchy, components, responsive behavior, and states. Then implement the smallest complete vertical slice.
> 13. After implementation, verify functionality, keyboard navigation, responsive layout, console errors, loading behavior, and visual consistency. Summarize what changed, what remains, and any assumptions.
>
> Storefront-specific UX rules:
>
> - Navigation and search must make product discovery immediate.
> - Filter counts must be accurate; hide irrelevant zero-result values; show removable active-filter chips and Clear all.
> - Product cards prioritize image, meaningful name, price, important variant/availability information, and wishlist. Avoid repeated single-brand labels.
> - Product pages prioritize media, price, variant selection, availability, delivery/returns confidence, and Add to Cart. Large option sets require progressive disclosure. 3D/AR must always have a usable fallback.
> - Cart and checkout must minimize distraction, preserve valid input, explain errors next to fields, support guest checkout, and make totals transparent.
>
> When requirements are incomplete, infer sensible defaults from the existing product and design system. Ask a question only when the answer would materially change the architecture, brand direction, or purchasing flow.

---

## 9. Page task template

This is the only part that changes regularly:

```text
Apply the Svelte Commerce UX master prompt to [route/component].
Audit the current experience first, then improve it using the shared design system.
Preserve all existing functionality and API behavior.
Focus this iteration on: [optional page-specific goal].
```

Example:

```text
Apply the Svelte Commerce UX master prompt to the product-list route.
Audit first, then improve filter usability, product-card scanability, loading states, and mobile filter/sort behavior.
Preserve current URLs, query parameters, analytics, and backend adapters.
```

## 10. Definition of done for every redesign task

- UX audit completed before visual changes.
- Uses shared tokens and reusable components; no unexplained one-off styling.
- Denser than what it replaced: page height and the count of products or rows visible above the
  fold both moved the right way, and nothing dropped below its control, type or target minimum.
- Works at all defined breakpoints without clipping or horizontal scrolling.
- All data states are designed and implemented.
- Keyboard and screen-reader-critical flows work.
- Main actions have clear labels and adequate target sizes.
- Product data, counts, prices, variants, totals and availability are consistent.
- No new console errors or broken navigation (`bun run check` clean for touched files).
- Loading feedback appears immediately and layout remains stable.
- The page feels like the same product as every other Svelte Commerce page on the default theme,
  and nothing done for it breaks the other shipped themes.
