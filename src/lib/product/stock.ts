// One availability rule for a product or variant record, shared by the Add to bag button and the
// product schema so the page and its structured data never disagree about whether it can be bought.

type StockSource = { manageInventory?: boolean | null; allowBackorder?: boolean | null; stock?: unknown } | null | undefined

/** Tracked stock with none left and no backorders. Untracked stock is always sellable. */
export const isOutOfStock = (source: StockSource): boolean =>
	!!source && source.manageInventory !== false && !source.allowBackorder && Number(source.stock ?? 0) <= 0

type CardProduct = (NonNullable<StockSource> & { hasStock?: boolean | null; variants?: unknown }) | null | undefined
type CardVariant = NonNullable<StockSource> & { id?: unknown; active?: boolean | null }

/**
 * What a product card's add button puts in the bag: the first live variant that can be bought, or
 * null when none can, and the card says "Out of stock" with no add button (owner, 16 Dec 2026:
 * "When there is no stock it must display Out of stock and no add to Cart"). The first variant
 * alone used to decide, so a card offered Add to bag for a sold-out product, and for one whose
 * first size was gone the engine refused the line ("only 0 left in stock") with nothing shown.
 * A product the connector sends without variants answers for itself.
 */
export function cardVariant(product: CardProduct): { variant: CardVariant | null; outOfStock: boolean } {
	if (!product) return { variant: null, outOfStock: false }
	if (product.hasStock === false) return { variant: null, outOfStock: true }
	const all = Array.isArray(product.variants) ? product.variants : []
	const variants = all.filter((v): v is CardVariant => !!v && typeof v === 'object' && (v as CardVariant).active !== false)
	if (!variants.length) {
		// Every variant switched off is nothing to sell. With no variants listed (a search hit, or a
		// connector without them) the product's own figure decides, and no figure is not judged.
		const counted = product.stock !== undefined && product.stock !== null
		return { variant: null, outOfStock: all.length > 0 || (counted && isOutOfStock(product)) }
	}
	const variant = variants.find((v) => !isOutOfStock(v)) ?? null
	return { variant, outOfStock: !variant }
}

/**
 * The product as the card's add handler takes it. That handler (package-owned) adds the first
 * variant, so when another variant is the buyable one it goes first; otherwise the product is
 * passed unchanged.
 */
export function withVariant<P extends { variants?: unknown }>(product: P, variant: CardVariant | null): P {
	const variants = Array.isArray(product?.variants) ? product.variants : []
	if (!variant || variants[0] === variant) return product
	return { ...product, variants: [variant, ...variants.filter((v) => v !== variant)] }
}

/**
 * What a saved wishlist line can do. The saved variant is the shopper's choice, so another one is
 * never put in the bag for it: 'choose' sends them to the product page while something else is left,
 * and 'out' is the card's own rule, nothing at all can be bought.
 */
export function wishlistStock(product: CardProduct, variantId?: unknown): { state: 'add' | 'choose' | 'out'; variantId: string | null } {
	const { variant, outOfStock } = cardVariant(product)
	if (outOfStock) return { state: 'out', variantId: null }
	if (!variantId) return { state: 'add', variantId: variant?.id == null ? null : String(variant.id) }
	const id = String(variantId)
	const all = (Array.isArray(product?.variants) ? product.variants : []) as CardVariant[]
	const saved = all.find((v) => String(v?.id) === id)
	const gone = saved ? saved.active === false || isOutOfStock(saved) : all.length > 0
	return { state: gone ? 'choose' : 'add', variantId: id }
}

/** Sellable only as a backorder: tracked stock with none left, backorders allowed. */
export const isBackorder = (source: StockSource): boolean =>
	!!source && source.manageInventory !== false && !!source.allowBackorder && Number(source.stock ?? 0) <= 0
