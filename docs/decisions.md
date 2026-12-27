# Decisions

Owner decisions for the storefront, newest first. Read before proposing a change; changing a settled
decision needs the owner.

One line per decision that still binds: the date, the rule, the reason in a few words. A newer
decision replaces the line it supersedes. The full write-ups are in git history (before 2026-12-21).

- 2026-12-27: A store's pasted header code (D527) splits: inert `<meta>`/`<link>`/`<style>`/`<title>` stay in the server's HTML (site verification needs them); scripts, `<noscript>`, iframes and the rest run only after a yes to Marketing, and thank-you page code only if that yes was already given. Merchants paste pixels there.
- 2026-12-27: Tags, pixels and Klaviyo wait for a yes in the cookie banner everywhere, India included (no time-zone split); the banner offers Analytics and Marketing separately, with "Required only" and "Accept all" equally weighted. Google fonts are served from the store's own address and YouTube plays on youtube-nocookie only after a tap. Owner: "GDPR gaps: fix them now" (DPDP opt-in).
- 2026-12-24: A signed-out heart saves to this browser's wishlist (one list per store, `src/lib/wishlist/`), never a sign-in prompt; `/wishlist` shows it fresh from the store, and signing in moves it into the account (failed saves stay). Owner approved.
- 2026-12-21: Themes are packages separate from core: `src/themes/<id>/` (theme.json, styles.css, components.ts), reached only through `src/lib/theme/registry.ts` and loaded only for the stores that show them; a new theme edits no core file. Same repo until the hook classes stop changing with every theme (`docs/theme-architecture.md`).
- 2026-12-21: Default theme follows India's big youth-fashion stores (patterns only, no assets, copy or brand colour): Montserrat (when the store sets no font, `street-faces.ts`) at 400-700, heavy uppercase add-to-bag, the theme announcement line on the home page only (owner, 21 Dec 2026), the rest in `docs/theme-layouts.md` › Default (`street.css`, scoped to `div.theme-default:not([data-layout])`). Store settings still win.
- 2026-12-20: Quantity pricing can leave variants out (`quantityPriced: false`, engine D608); the "Buy more, pay less" table and add-to-bag price follow the chosen variant.
- 2026-12-18: Garden Bazaar's home page keeps its design exactly but every word, picture and link is the store's (`garden-bazaar/garden-home.ts`); a part with no data is not drawn.
- 2026-12-15: Phone sign-in works like bewakoof's: one phone field, one code step, a returning shopper is signed straight in and returned to their page; a new shopper gets one "Complete your profile" step.
- 2026-12-12: Default look (still current where 2026-12-21 does not replace it): heading sizes 36/32/28 px on desktop, phones keep compact sizes; home sections 56 px apart desktop, 34 px phone (1.4x section gap, capped); buttons 10 px corners and 500 labels, cards and dialogs 8 px.
- 2026-12-11: The News Ticker scrolls even under prefers-reduced-motion (owner: a still strip read as broken). The only exception to the reduced-motion rule.
- 2026-12-09: On phones (<640 px) the product page's Add to bag bar is always shown, from the start; wider screens have none.
- 2026-11-27: No /reels page: it 301s to /products until a backend serves reels.
- 2026-11-27: Closing an account is a request to the store (email or contact page); no delete button, no 30-day promise.
- 2026-11-27: The first 8 pictures of a page are in the server's HTML and show without fading; the rest load as they near the screen (200 px) and fade in, with no placeholder box (2026-11-25).
- 2026-11-27: Desktop mega menu (from 1024 px, like Myntra) only for a top item whose second level has links of its own; plain two-level menus open a compact dropdown.
- 2026-11-25: Size is chosen, never preselected; Add to bag without one opens a Select size sheet. One-size products add in one tap.
- 2026-11-25: Phones get quick chips above listings: Size, Colour (open the filter sheet) and New (sort).
- 2026-11-25: Below `md` and in the installed app, listings, search results, All products and the product page use the app-style header: back arrow in place of the menu, name, search, cart. Back goes up a level (listings) or back in history only when the previous page was this store's.
- 2026-11-24: Search results show "Back to <main category>" on phones and in the app.
- 2026-11-24: Umami and Plausible load with the page without waiting for consent (no cookies); every other tag waits.
- 2026-11-22: Part-paid cash on delivery shows "Pay X now · Y in cash on delivery" and the refund rule; never preselected, hidden where checkout would refuse it.
- 2026-11-20: Banner slides take their picture's own shape (read from the file header), never a fixed crop.
- 2026-11-13: Sold-out sizes offer "Notify me" with an email field only while the store's wishlist email setting is on.
- 2026-11-13: The product page states delivery, returns and cash on delivery only from store data (its published pages and settings), never invented.
- 2026-11-13: The bag page and the payment step are highly compact; quantity is one "Qty: n" chip over a real 44 px select.
- 2026-11-12: Phones are compact (Flipkart/Ajio/Myntra reference): under 640 px every store takes compact density whatever its setting.
- 2026-11-12: A card shows the product's whole name by default (`card_title_lines: full`); a row's cards share the tallest name's height.
- 2026-11-12: `/order` is a one-page order form (menu list by category), and checkout offers Order on WhatsApp (GoCommerce D255).
- 2026-11-09: A basket of only downloads asks name, email, phone, state and country, no street address; no cash on delivery.
- 2026-11-07: Home sections read theme tokens so a shop's colours, type and rounding restyle them; words over photos are white over a shade (`--on-photo`, `--photo-shade`).
- 2026-11-06: The order success page reads `paymentStatus`: thanks and counts a purchase only for paid, cash on delivery or no payment state; pending waits and rechecks, failed says so.
- 2026-11-06: A GoCommerce store's trade portal opens on the store's own host via an explicit forward list (`src/lib/server/trade-portal.ts`); `/api/admin` and `/internal` are never forwarded.
- 2026-10-31: A closed store shows its message on every page, and its password lets a visitor in (engine D170).
- 2026-10-31: The payment step shows what checkout will charge: the automatic code, cash on delivery's extra charge beside the option and in the total, and "Total before tax" where the store adds tax on top.
- 2026-10-31: Sections can be parted by `divider` (line/band), the hero can `fade`, benefits can scroll, columns can be `captioned` tiles, collections titled on the picture, phone shelves scroll sideways; a store can set an eyebrow line in capitals. All set in the CMS first.
- 2026-10-31: The filter's categories are a tree in the store's order; a parent's count is its subtree's and links to its own page.
- 2026-10-31: A store's own fonts (theme editor) override the default faces, and Inter is then not downloaded.
- 2026-10-30: A designable product is never added plain; its page's one action is "Design yours", and the bag shows the design.
- 2026-10-30: Every ad and analytics tag (Meta, Clarity, Hotjar, TikTok, Pinterest, Snap, Criteo, GA4, Ads, Tag Manager) is the store's own ID from the engine, never hard-coded, loads on first interaction and only where the cookie choice allows. "Cookie settings" is in every footer.
- 2026-10-30: Google reviews are fetched live from Google when the section nears the screen and never stored (Google's terms).
- 2026-10-30: The strip above the header is one 30 px line at every width; long text ends in an ellipsis.
- 2026-10-30: No personal data (email, phone, token, name) in a URL.
- 2026-10-30: The app writes its own head tags (`src/lib/components/seo/seo-header.svelte`): full-URL pictures, correct og:type, robots, locale and price tags.
- 2026-10-29: Default theme defaults follow Bewakoof's patterns (no assets): white canvas, yellow `--primary` with dark text, accent lines and text in `--primary-ink`, green `--sale`. Every choice is a GoCommerce theme key (`sale`, `type_scale`, `heading_weight`, `density`, `card_*`, `list_*`, `pdp_*`) and the storefront value applies only when unset: keep as much as possible configurable in the admin.
- 2026-10-29: A product's own badge (`badge` metadata, `card_badge: product_badge`) is the label on its picture; none means no label.
- 2026-10-29: Prices drop ".00", keep paise, and group digits per currency (Indian grouping for rupees), via `src/lib/utils/price.ts`.
- 2026-10-29: The contact page shows only what the store published; the map loads only on a tap.
- 2026-10-29: One type and spacing scale on the default theme: the role table in UX_SYSTEM section 4, held as tokens in `src/app.css`.
- 2026-10-28: A new store's footer links its six standard pages, each hidden until published.
- 2026-10-28: The composed home page is "Bold and bright" (engine D140), drawn from theme tokens.
- 2026-10-28: Categories come from the Shopify taxonomy, switched on per store; no starter lists.
- 2026-10-27: Product picture shape and fit come from GoCommerce theme settings (`--product-image-ratio`, `--product-image-fit`) and win over any caller's ratio.
- 2026-10-27: The backend picks the theme through the store record, else the default theme; no env override (`PUBLIC_STOREFRONT_THEME` removed).
- 2026-10-26: Sentence case on the default theme (no `uppercase`, checked by `scripts/check-tokens.mjs`), except the 2026-12-21 `street.css` items and a store-set eyebrow. wine, organic, lime and noor keep their own type.
