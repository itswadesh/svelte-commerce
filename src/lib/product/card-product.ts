/**
 * A product as a card draws it, for lists that go into the page's serialized data (the home page's
 * shelves and the product grids of a composed page). The connector maps the full product
 * everywhere, so a shelf of 24 products with 20 variants each shipped every variant's SKU,
 * barcode, weight, dimensions, pictures, dates and metadata, plus each product's description and
 * size chart: on one store's home page that was 600 KB of an 822 KB document, for cards that read
 * a handful of fields.
 *
 * Fields are dropped, not picked. Cards across the themes, and the helpers they call (stock.ts,
 * colour.ts, badge.ts, designable.ts, the package's card renderer and wishlist), read a long tail
 * of top-level fields; keeping all but the known-heavy ones means a card never loses one it reads.
 * Variants are the bulk, so they are picked: what the card's price range, stock rule, add button,
 * wishlist key, pack chips (Garden Bazaar) and a look's size picker read.
 *
 * Values are copied as they are. A null price is a members-only shop hiding it from a guest
 * (GoCommerce D449) and must reach the card as null, so it still says "Sign in to see prices".
 */

/** Top-level fields no card reads: the product page's own (it loads the product whole). */
const PAGE_ONLY = [
	'description',
	'sizeChart',
	'sections',
	'quantityPrices',
	'categoryHierarchy',
	'collections',
	'keywords',
	'metaTitle',
	'metaDescription',
	'barcode',
	'originCountry',
	'freeGift',
	'soldAtLeast',
	'minQuantityMixed'
] as const

/** What a card, a look's picker or a pack chip reads from a variant. */
const VARIANT_FIELDS = ['id', 'title', 'name', 'price', 'mrp', 'stock', 'manageInventory', 'allowBackorder', 'active', 'options', 'image'] as const

type AnyRecord = Record<string, unknown>

const isRecord = (v: unknown): v is AnyRecord => !!v && typeof v === 'object' && !Array.isArray(v)

function cardVariant(v: unknown): unknown {
	if (!isRecord(v)) return v
	const out: AnyRecord = {}
	for (const k of VARIANT_FIELDS) if (k in v) out[k] = v[k]
	// A variant's options are {optionId, value}; nothing else on them is read.
	if (Array.isArray(out.options)) out.options = out.options.map((o) => (isRecord(o) ? { optionId: o.optionId, value: o.value } : o))
	return out
}

/** The product with only what a card reads. Anything that is not a product object is returned as it is. */
export function cardProduct<T>(product: T): T {
	if (!isRecord(product)) return product
	const out: AnyRecord = { ...product }
	for (const k of PAGE_ONLY) delete out[k]
	if (Array.isArray(out.variants)) out.variants = out.variants.map(cardVariant)
	return out as T
}

export function cardProducts<T>(list: T[] | null | undefined): T[] {
	return Array.isArray(list) ? list.map(cardProduct) : (list as unknown as T[])
}

/** Sections whose products are drawn as cards or bought from a look's picker. */
const CARD_SECTIONS = new Set(['product-grid', 'shop-the-look'])

/**
 * A composed layout with its product grids' and looks' products slimmed. Shoppable videos keep
 * theirs whole: the reel viewer is a small buy sheet of its own, and only products with videos go
 * in it.
 */
export function slimLayout<L extends { sections?: unknown } | null | undefined>(layout: L): L {
	if (!layout || !Array.isArray(layout.sections)) return layout
	const sections = layout.sections.map((s) =>
		isRecord(s) && CARD_SECTIONS.has(String(s.type)) && Array.isArray(s.products) ? { ...s, products: cardProducts(s.products) } : s
	)
	return { ...layout, sections }
}
