# Theme layouts: a whole look for each premium theme

Owner, 20 Dec 2026 (Telegram): "Similar to garden bazaar theme, we must do the same redesign for all
other themes where changing the theme, changes the entire look and layout."

## What Garden Bazaar does, and what the others do today

**Garden Bazaar** (`src/themes/garden-bazaar`, engine `ext/layouts/store_theme.go`) is a real
storefront theme. The engine sends `store_theme: 'garden-bazaar'` in the published theme settings,
`resolveStorefrontTheme` sets `data-theme='garden-bazaar'`, and the shared components draw its parts
(`themeParts`, docs/theme-architecture.md): `nav.svelte` its `Nav`, `footer.svelte` its `Footer`,
`PageComposer` its `Home` (category sidebar, hero slider, side cards, benefits), and the
`+error.svelte` pages its `NotFound`; `product-card.svelte` changes its buttons. Its `styles.css` restyles
the product page, listing, bag and checkout through tokens under `[data-theme='garden-bazaar']`.
Only stores granted it, or served at its own domain, can activate it.

**The eight premium themes** (engine `ext/layouts/premium.go`, D417): Heirloom (jewellery),
Runway (fashion), Glow (beauty), Market Day (grocery), Circuit (electronics), Hearth (home decor),
Playground (kids), Ribbon (gifts). Each is only a home page document: a set of theme settings
(colours, faces, radius, density, card and listing options, PDP gallery) and its look's five home
sections in its own order. "Use" copies that into the home draft. The header, footer, listing,
product page, bag and phone bar are the default theme's for all eight, so they differ in colour,
type and card options, not in layout. The engine keeps no record of which one a store used: the
published document's `theme` stays `default`.

**Default** is the default theme with whatever tokens the store set.

**wine, organic, lime, noor** are legacy Litekart themes. The GoCommerce admin cannot select them
(`layout_store_theme` allows only `default` and `garden-bazaar`), and this repo's CLAUDE.md puts
them out of design scope. Not part of this work.

How many stores use each: not knowable from the code. A premium theme needs a grant from the owner
(D427), so likely few; the engine's `layout_premium_requests` table (granted_at) is where to count.

## The mechanism for the eight

A layout is structural CSS, not a component swap. The store stays on `data-theme='default'`, so its
tokens, palette, members-only prices, location bar, quantity pricing, bottom bar, chat buttons and
every plugin keep working with no second copy of their markup. The shell gets
`data-layout='<id>'` (`src/lib/theme/layouts/index.ts`), and the theme package's `src/themes/<id>/styles.css`
rearranges the shared components through hook classes they carry:

- header: `site-brand`, `site-menu`, `brand-wrap`, `brand-inner`, `head-start`, `head-search`,
  `head-wish`, `head-cart`, `head-account` (flattened with `display: contents` and reordered)
- footer: `foot-top`, `foot-brand`, `foot-cols`, `foot-bottom`
- bag: `cart-page`, `cart-grid`, `cart-lines`, `cart-line`, `cart-thumb`, `cart-side`, `cart-summary`
  (`cart-summary__title`), `cart-empty` (`__icon`, `__title`)
- search: `ed-plp--search` (the listing under `?search=`), `ed-empty`, `ed-plp__chip`, and the header's
  `search-dialog` (`__field`), which is portalled outside the shell, so a layout reaches it as
  `:root:has([data-layout='<id>']) .search-dialog`
- account: `acct`, `acct-nav`, `acct-nav__link` (`aria-current='page'` on the open one), `acct-drawer`,
  `acct-main`, `acct-page`, `acct-head`, `acct-card` (`acct-hello`, `acct-tile`, `acct-order`,
  `acct-address`, `acct-form`), `acct-empty`; sign-in and sign-up: `auth-panel` (`__title`), `auth-page`,
  `signin` (`__panel`)
- existing: `ed-lh*`, `ed-plp*`, `ed-df*` (listing), `dpc*` (cards), `edp-*` (product page),
  `cmp-*` (home sections), `bottom-bar*`

A component is swapped only where CSS cannot reach (none needed for Heirloom or Runway). Where a
layout needs markup that a theme option picks, `options` in its `theme.json` sets that option for the layout
(applied in `src/routes/+layout.server.ts`, over the default theme only).

Which layout (owner, 21 Dec 2026: "selecting/previewing a theme must transform the ENTIRE storefront"):
the engine names the theme on show as `store_theme` in the theme settings (GoCommerce
`ext/layouts/full_theme.go`, D616). Its order: a preview key's own theme first (every premium preview
key names its theme, and it wins over the active theme for that browser alone), then the store's
activated theme, then none. `resolveStorefrontTheme` (`src/lib/theme/index.ts`) is the one resolver:
Garden Bazaar and Aurum become `data-theme`; a built premium layout becomes `theme.layout` over the
default theme, whatever the store payload says. The shell, the product gallery and the error pages read
`theme.layout`; nothing else works a layout out.

**Full themes** (`full: true` in `theme.json`: Heirloom, then Runway, Hearth, Ribbon, Circuit, Garnet, Glow, Market Day and Playground from 28 Dec 2026) are drawn only when the engine names them, never guessed
from colours or faces. The engine activates them in the same store slot as Garden Bazaar and Aurum after
a granted request, lays the theme's own tokens over the store's while it is on show, and switches back to
Default. The other five still fall back to their token signature for stores that copied one into their
home page before the engine named them; each drops its `signature` and sets `full: true` in its `theme.json` (and joins
`fullPremium` in the engine) when its layout covers every page.

**Template contract for the next full theme** (package layout: docs/theme-architecture.md): (1) its `styles.css` covers header, phone drawer, home,
listing, product, bag and checkout, information and account pages, overlays, empty and loading states,
footer and phone bar, under `[data-layout='<id>']` only; (2) a `NotFound.svelte` exported by its `components.ts`
and listed in `components`, which the three `+error.svelte` pages draw; (3) set `signature: null` and `full: true`,
and add it to the engine's `fullPremium`; (4) screenshots of every route at 360, 390 and 1440 in
preview over Garden Bazaar and Aurum, and activated.

A preview lasts the visit through the `gc_theme_preview` cookie (`src/lib/server/theme-preview.ts`): any
deep link works, every page says `private, no-store` and `noindex`, the page cache never serves or keeps it,
and a key the engine refuses (expired, unknown) drops the cookie and shows the live store.

## The layouts

Every layout keeps: the announcement and hello bars, location bar, members-only prices and
sign-in prompt, quantity price tiers, the phone bottom bar when on, WhatsApp and chat buttons,
search, wishlist, cart drawer, the listing's phone app header, the product back arrow, and the
sticky buy bar. Motion: transform and opacity, 150-300 ms, removed under reduced motion.

### 1. Heirloom (jewellery) - built, the pattern

The jeweller's vitrine: a centred, spaced wordmark, gold hairlines instead of boxes.

```
 ----------- ENGRAVED ANNOUNCEMENT LINE -----------
 [Q]               S H O P   N A M E          [♡][⊡][o]
 ------------------------------------------------------
        HOME   RINGS v   NECKLACES v   CONTACT
```

- Header: search at the left edge, wordmark centred in the heading face, wishlist, bag and
  account at the right; the menu on its own ruled line in spaced capitals, with a gold rule that
  draws in under the link pointed at. Phone: menu and search left, wordmark centred, bag and
  account right.
- Home: the theme's sections as the engine arranges them; bands get gold hairlines, the benefits
  band sits on the quiet panel.
- Listing: centred title with a short gold rule, then a ruled line with the count left and sort
  right; filter headings in spaced capitals; cards with serif names, gold prices and a gold frame
  that fades in over the picture on hover.

```
              All products
                 ----
 11 PRODUCTS ------------------------- Sort [Recommended]
 [img] [img] [img] [img] [img]
```

- Product page: the gallery takes 7 of 12 columns and the details column sticks beside it;
  category in gold capitals, a large serif title, the price in gold between two hairlines, the
  stock and "only N left" lines readable on the dark ground.
- Bag: lines on hairlines; the price summary is a framed receipt with a double gold line and a
  centred serif heading; free delivery in gold.
- Footer: everything centred under the wordmark, description and social marks; newsletter and
  links on a ruled row; legal line centred.
- Phone bar: quiet panel, a gold mark over the current page.

### 2. Runway (fashion) - full, the second pattern

Full since 28 Dec 2026 (phase 2a): no signature, activated by the engine for a granted store, its own
missing page (`NotFound.svelte`, a lookbook page with the number in giant heavy capitals), and its
own dress for the product page (square size boxes that fill with ink, plain price and stock lines, a tall
black add button, ink hairlines on the accordions, the phone buy bar as a black band), the listing (square
quick filters, no box round the picture, the phone Sort / Filter bar as a black band) and the bag (ink free
delivery line, unboxed suggestions). A store that copied Runway's home page before then and has not
activated it no longer wears the layout from its colours alone.

Editorial black and white; the picture is the page. Two of its parts need markup an option picks
(the filter drawer, the stacked gallery), so `options` in `src/themes/runway/theme.json`
sets `list_filters_desktop: 'drawer'` and `pdp_gallery: 'grid'` for it; the header gets `on-home` and
`is-scrolled`, and the footer `data-wordmark`. The size guide link shows only where the store set one.

```
 SHOP NAME   WOMEN MEN NEW SALE                [Q][♡][⊡]
 [ full-bleed picture, title bottom-left in heavy capitals ]
```

- Header: transparent over the home hero, solid white once scrolled; heavy capitals wordmark left,
  menu beside it, tools right; phone: wordmark left, menu button right.
- Home: hero full screen, product grid edge to edge with no gaps between pictures.
- Listing: filters in a drawer behind a "Filter" button on every width; tall pictures, four across,
  names on one line under them, no card boxes.
- Product page: pictures stacked full height on the left, details sticky on the right, sizes as a
  row of square buttons, size guide link beside them.
- Bag: a single column with large pictures; the total in a black band fixed at the foot on phones.
- Footer: black, four columns of small capitals, giant wordmark across the bottom.
- Phone bar: black, white icons, no labels; a white dot under the current page.

### 3. Glow (beauty) - full

Full since 28 Dec 2026: no signature, activated by the engine for a granted store, its own missing
page (`NotFound.svelte`, a pocket mirror: the number in the serif inside a round blush compact, a pill
search and the way back as three numbered pill steps), and its own dress for the product page (round
pills and stones that fill with plum, the stock line as a blush tag, a tall plum add pill on a soft
shadow, the phone buy bar as a white sheet with rounded top corners), the listing (white quick-filter
pills, the phone Sort / Filter bar as the same sheet) and the bag (a plum-to-rose free delivery pill,
suggestions as white rounded cards). A store that copied Glow's home page before then and has not
activated it no longer wears the layout from its colours alone.

Soft and rounded, made for routines. Not built, for want of markup: the product page's sections
stay accordions, drawn as rounded panels, rather than tabs; the phone carousel has no dots (it
swipes as before); the listing's chips are the store's quick filters, since there are no concern
or skin-type fields to make chips from.

```
 (  search products, routines, concerns  )   ( ⊡ 2 )
   SHOP NAME (serif, centred, blush ground)
```

- Header: wordmark centred over a wide pill search field; tools in round chips.
- Home: rounded inset hero, benefits as a gentle marquee, products in rounded cards.
- Listing: concern and skin-type chips above the grid; rounded cards with quick add.
- Product page: one rounded picture at a time with dots; "How to use" and ingredients as
  rounded tabs; quantity pricing shown as pill steps.
- Bag: rounded cards, a progress pill towards free delivery at the top.
- Footer: blush panel with rounded corners inset from the page edges.
- Phone bar: floating pill bar above the page edge, plum active icon.

### 4. Market Day (grocery) - full

Full since 28 Dec 2026: no signature, activated by the engine for a granted store, its own missing page
(`NotFound.svelte`, an empty shelf: the number on a shelf-edge price tag that swings in, a green shelf
rule, a full-width search and the aisles as big tiles), and its own dress for the product page (the price
on a shelf-edge tag with a green edge, the stock as a green tick, sizes as pills that go green, a big
green add button, each section a white tile, the specifications as a shelf label with striped rows), the
listing (quick filters as leaf pills that go green, the count as a tag, the phone Sort / Filter bar on the
leaf panel above the bottom bar) and the bag (a thick leaf free-delivery track, suggestions as white
tiles with a green outline add). A store that copied its home page before then and has not activated it
no longer wears the layout from its colours alone.

Quick lists and big add buttons. Its `options` turns on the card add button (filled), the phone
bar, and the Categories page's side list with round pictures on phones. Not built, for want of
markup or data: the location bar stays a strip under the header (it is a separate part, on the home
page only) rather than inside the header row; the phone menu stays in the drawer (the menu's
dropdowns cannot open from a scrolling strip); cards show "N sizes" rather than weight chips; the
bag is not grouped by delivery slot (the bag has no slots).

```
 [≡] SHOP NAME        [ deliver to 751001 v ]    [⊡ 3]
 [ search groceries............................ ][Q]
 FRUITS  VEG  DAIRY  STAPLES  SNACKS  >
```

- Header: location bar promoted into the header beside the logo; full-width search under it; a
  scrolling category strip.
- Home: compact inset hero, round category pictures three across on phones, product rows.
- Listing: category list down the left on phones (side list layout), compact cards with weight
  chips and a full-width add button that turns into minus/plus.
- Product page: picture and buy box side by side even on tablets; pack sizes as chips;
  quantity price tiers as a small table.
- Bag: grouped by delivery slot when the store has slots; sticky total bar on phones.
- Footer: compact, app-style links and contact first.
- Phone bar: on by default for this layout, with the bag count badge.

### 5. Circuit (electronics) - full

Full since 28 Dec 2026: no signature, activated by the engine for a granted store, its own missing page
(`NotFound.svelte`, a readout panel on a measuring grid). Phase 1 found it the closest to the default
look, so it now carries its own identity on every page: a dark menu rail across the window on computers,
every price and code in the system's monospaced face (nothing to download), section heads numbered like
a data sheet, cards with blue corner marks and pictures on a fine grid, a status light on the stock line,
sizes as square keys that turn dark when chosen, dark bands for the phone buy bar and Sort / Filter bar,
and a segmented meter for free delivery. A store that copied Circuit's home page before then and has not
activated it no longer wears the layout from its colours alone.

Spec-first and dense. Its `options` keeps the filters open beside the listing. The menu row
starts with a "Menu" button (the existing menu drawer), not "All categories", since that is what it
opens. Not built, for want of markup or data: compare (no compare feature), key specs on cards and
warranty lines (products carry neither), a deals strip, sticky section tabs and a full-width spec
table (the specification sits in the buy column), the bag as a table, and support hours in the
footer (no such store field).

```
 SHOP NAME [ search products ................ ] [⇄][⊡]
 ALL CATEGORIES v | LAPTOPS | PHONES | AUDIO | DEALS
```

- Header: logo, a wide search, compare and bag; an "All categories" mega menu button starts the
  menu row.
- Home: inset hero with a deals strip; products five across.
- Listing: sidebar filters always open on computers; cards show key specs as a short list; a
  compare tick on each card.
- Product page: gallery left, buy box right, a full-width specification table below with
  sticky section tabs (Overview, Specs, Reviews).
- Bag: a table layout on computers (item, price, quantity, total); warranty line under each item.
- Footer: five columns with support hours and service contacts first.
- Phone bar: square icons, blue active underline.

### 6. Hearth (home decor) - full

Full since 28 Dec 2026: no signature, activated by the engine for a granted store, its own missing
page (`NotFound.svelte`, an empty arched alcove drawn in a terracotta line with the number in a light
serif inside the arch), and its own dress for the product page (a serif price over a short terracotta
rule, soft tabs that take the sand ground when chosen, round fabric chips with a terracotta ring,
dotted leaders on the measurements, the phone buy bar as the sand panel), the listing (the title over
a short rule, soft sand quick filters, an empty sand frame for a product with no picture, the phone
Sort / Filter bar as the sand panel) and the bag (a terracotta free-delivery thread, paper-card
suggestions). Checkout and account kept their T103/T125 dress. A store that copied Hearth's home page
before then and has not activated it no longer wears the layout from its colours alone.

Warm, room-led, landscape pictures. Its `options` keeps cards three across and one picture at
a time on the product page. Not built, for want of markup or data: "shop the room" banner rows in
the listing (no room data), the details under the gallery split into story and buy columns (the
buy box is one column; it sits centred under the picture), care notes in the bag (products carry
none) and a story band with a picture in the footer (no such store field).

```
 SHOP NAME                          [Q] [♡] [⊡]
 LIVING   BEDROOM   KITCHEN   LIGHTING   STORIES
```

- Header: logo left, menu right of centre in a serif; a thin warm rule under it.
- Home: hero then image-with-text pairs alternating sides like a magazine spread.
- Listing: landscape pictures three across with generous room, "shop the room" banner rows
  between every nine products.
- Product page: a wide landscape gallery across the page first, details and buy box below in
  two columns (story left, buy right).
- Bag: items as wide rows with pictures left; care notes under each.
- Footer: a band of the store's story with a picture, then columns.
- Phone bar: warm panel, terracotta active icon.

### 7. Playground (kids) - full

Full since 28 Dec 2026: no signature, activated by the engine for a granted store, its own missing page
(`NotFound.svelte`: three toy blocks that tumble in, a sticker "Oops!", a fat pill search and pill links
that hop), and its own dress for the product page (the price on a tilted sunny sticker, sizes and the add
button as ink-outlined pills with a hard shadow that a press pushes in, the chevrons in sunny buttons,
dashed spec rows, the phone buy bar as a cream band with the wavy edge), the listing (quick filters as
chunky pills that turn sunny, the count on a sticker, confetti dots where a card has no photo) and the bag
(a candy-striped free-delivery track, suggestions as chunky cards). A store that copied its home page
before then and has not activated it no longer wears the layout from its colours alone.

Bold, friendly, chunky targets. Its `options` gives every card a filled add button. The menu
chips are the store's own menu links. Not built, for want of markup or data: age chips and the
age range badge (products carry no age field), sticky chips over the listing, colourful
category tiles on the home page (the theme's home has no category section), and a special empty
bag (the shared one stays).

```
 (≡)  SHOP NAME (rounded, bold)            (Q) (⊡ 1)
 ( Age 0-2 )( 3-5 )( 6-8 )( 9-12 )( Toys )( Clothes )
```

- Header: rounded bold wordmark, round tool buttons; age chips as the menu row.
- Home: inset hero with a wavy edge, colourful category tiles two across on phones.
- Listing: age and type chips sticky at the top; rounded cards with a bold add button.
- Product page: picture in a rounded frame with a soft colour backdrop; age range badge by the
  title; sizes as big round buttons.
- Bag: cheerful empty state, rounded line cards, gift-wrap line kept where the store offers it.
- Footer: coloured top edge with a wave, simple centred links.
- Phone bar: large icons with labels, orange active pill behind the icon.

### 8. Ribbon (gifts) - full

Full since 28 Dec 2026: no signature, activated by the engine for a granted store, its own missing page
(`NotFound.svelte`, a gift tag hung on a string with the number in the serif). The product page, listing
and bag are dressed as a wrapped present: double ribbon rules in place of boxes, sizes and quick filters
as rounded tags with an eyelet, every price in the serif, the add button with a ribbon's inner edge, the
free-delivery bar drawn as a ribbon, and a product with no photo shown as a box crossed by a ribbon. A
store that copied Ribbon's home page before then and has not activated it no longer wears the layout
from its colours alone.

Not built, for want of markup or data: occasion and price-band chips (the menu and quick filters
are the store's own), a separate framed card for the gift message and delivery date (the buy box
is framed as a whole instead), the gift message on each bag line (lines carry none), and a "send
a gift" panel in the footer (no such store field).

Occasion-led, a gift-box feel.

```
 ~~~~~~~~ SHOP NAME (serif, centred) ~~~~~~~~
 BIRTHDAY  ANNIVERSARY  FOR HER  FOR HIM  UNDER ₹999
```

- Header: centred serif wordmark between two thin ribbon lines; occasions as the menu.
- Home: full hero, products then occasion collections as tall overlay tiles.
- Listing: occasion and price-band chips; portrait cards with a small ribbon badge.
- Product page: gallery left with the gift message and delivery date fields given their own
  framed card in the buy box when the store collects them.
- Bag: each line shows its gift message; the summary framed like a gift tag.
- Footer: a centred "send a gift" panel, then columns.
- Phone bar: burgundy active icon on a cream panel.

### 9. Garnet (jewellery) - full

Full since 28 Dec 2026: no signature, activated by the engine for a granted store, a drawn opening
with no picture (theme audit quick fixes), its own missing page (`NotFound.svelte`, an open ring box:
the wine panel with facet lines and an inset hairline, the number in cream capitals over a gold rule),
and its own dress for the product page (square settings that fill with wine and take a gold foot,
stones in a wine frame with a gold inner line, a tall wine add block, the phone buy bar as the wine
band), the listing (square wine-edged quick filters, the phone Sort / Filter bar as the wine band) and
the bag (a wine free delivery fill tipped in gold, square suggestions). A store that copied Garnet's
home page before then and has not activated it no longer wears the layout from its colours alone.

Owner, 21 Dec 2026 (Telegram): "Build this new theme", with the Garnet design preview. A bold
boutique: deep wine (#520d12), cream (#fbf4e6) and a gold focus mark; Oswald capitals over DM Sans.

```
 ======= DISCOVER OUR NEW COLLECTION (wine strip) =======
 SHOP NAME   BRACELETS  RINGS  EARRINGS  CUSTOM     [Q][♡][⊡][o]
 [ full-bleed picture, HUGE CAPITALS bottom-left, [SHOP NOW] ]
 SHOP BY CATEGORY ------------------------------- VIEW ALL
 [tile][tile][tile][tile]   (4px gaps, capitals on a dark fade)
```

- Header: white bar, wordmark left in a serif, the menu beside it in spaced capitals with a gold
  rule that slides in under the link pointed at; tools right. Phone: menu, wordmark, search, bag.
- Home: the spotlight as a full-screen hero with very large condensed capitals; section heads
  left with an underlined "View all" right; collection tiles four across (two on phones) with
  4px gaps; the story band on the cream panel; benefits on cream.
- Buttons: square wine blocks, spaced capitals, darker wine on hover; on the hero, white.
- Listing and cards: no boxes, a warm picture ground, a slight zoom on hover, wine prices, the
  count in wine capitals, square chips.
- Product page: wine category and price, the price in the heading face, picked options on cream
  with a wine edge.
- Bag: square lines, the summary on cream under a wine rule.
- Footer: the wine block with white words and ruled rows.
- Not in this pass (the preview shows them, the shared components have no hook yet): a header
  that floats transparent over the hero (Runway needs the same hook), a "Special orders" tile
  in the collection grid, and the "Shop by shape" row (store-specific; a store can add it as a
  collection list).

### Default

Owner, 21 Dec 2026 (Telegram): the default theme follows India's big youth-fashion stores. A quick,
phone-first shop: bold sans headings, the menu beside the logo in the shop's own lettering (owner, 22 Dec 2026: not in capitals), a filled search field
from md up (the same search dialog), the card tag over the picture's top corner and the rating over
its bottom one, price, MRP and an uppercase saving, square size chips, a heavy uppercase add-to-bag,
a framed bag summary, uppercase footer column heads on the store's quiet panel, and a large-number
not-found page. `src/lib/theme/default/street.css`, scoped to
`div.theme-default:not([data-layout])`, so the premium layouts above, which draw over the same
components, render exactly as before. Everything stays the store's: colours, faces, radius, card
and listing options. The footer stays light because a store's logo image is usually drawn for a
light ground.

Second pass (owner, 21 Dec 2026: "Make default theme exactly same as bewakoof.com"): the
reference's measured sizes and weights, in Montserrat (SIL OFL) for stores that set no font
(`street-faces.ts`, through the theme editor's font path); a 60px header with LOGIN in words after
a hairline and the search field first; phones show search, wishlist and bag (the account is in the
menu drawer); 8px picture corners; the sort as one "Sort by : <order>" box; the product name in
grey under a brand line; the delivery check as one field with Check inside it; a dark footer
(the store's ink) with the logo image shown light; on phones, home product grids, picture tiles
and related products swipe sideways. Not copied: the reference's logo, name, yellow, pictures,
illustrations, icons and words.

Phone listing pass (owner, 21 Dec 2026): the theme announcement line shows on the home page only,
whatever its "every page" choice (`announcementOnPage`; premium layouts keep the choice); the
product count sits under the title in the top bar; the grid is 8px from the edges; chips use 12px
labels; cards show name and price only (sizes and colour dots wait for the product page); the Sort /
Filter bar is 52px with a short divider. The whole product name
stays (card_title_lines, 12 Nov 2026 decision); the store can choose one line.

## Build order

1. Heirloom - done (PR on gov2). The pattern: detection, hooks, one CSS file.
2. Engine: name the premium id (`store_theme`) so detection does not rely on the signature.
3. Runway - header over the hero needs one more hook.
4. Market Day - the location bar in the header and the side-list listing.
5. Circuit - spec table tabs and compare tick (small component additions).
6. Glow, 7. Hearth, 8. Ribbon, 9. Playground - mostly CSS over the same hooks.
10. Garnet - done (owner's design, 21 Dec 2026): a ninth premium theme, `oswald` added to the
    font list on both sides; the engine lists it in `premium.go`.

Each: screenshots at 360 and 1440 before and after through a local proxy that swaps the demo
store's tokens (nothing published), unit tests for detection, build, and the members flow on a
local engine before merging.
