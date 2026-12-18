// The most a shopper can type into a quantity box. The engine still refuses more than the stock
// or an offer's limit, with its own message; this only stops a slip like 1000 for 100.
export const MAX_QTY = 999

/** A typed quantity as a whole number from 1 to MAX_QTY, or null when it is anything else. */
export function parseQty(raw: string): number | null {
	const t = raw.trim()
	if (!/^\d+$/.test(t)) return null
	const n = Number(t)
	return n >= 1 && n <= MAX_QTY ? n : null
}

/**
 * A number typed into a product page stepper, held to the limits its + and - use: a whole number
 * is clamped to min..max, anything else puts the last value back.
 */
export function typedStep(raw: string, min: number, max: number, last: number): number {
	const t = raw.trim()
	if (!/^\d+$/.test(t) || max < min) return last
	return Math.min(max, Math.max(min, Number(t)))
}

type Line = { id?: unknown; productId?: unknown; qty?: unknown; minQuantity?: unknown; variantMinQuantity?: unknown }

function wholeMin(raw: unknown): number {
	const n = Number(raw)
	return Number.isInteger(n) && n > 1 ? n : 1
}

/** A product's or bag line's minimum order quantity (GoCommerce D436): 1 when there is none. */
export function minQtyOf(x: { minQuantity?: unknown } | null | undefined): number {
	return wholeMin(x?.minQuantity)
}

/**
 * A variant's own minimum (GoCommerce D592), counted over that variant alone: the 6 g sachet sold in
 * twos beside a 20 g pack sold singly. Takes a product's variant: its `minQuantity`, or its metadata
 * from a connector that does not map it yet. 1 when none. A bag line carries `variantMinQuantity`.
 */
export function variantMinOf(v: { minQuantity?: unknown; metadata?: unknown } | null | undefined): number {
	const meta = v?.metadata as { min_quantity?: unknown } | null | undefined
	return Math.max(wholeMin(v?.minQuantity), wholeMin(meta?.min_quantity))
}

/**
 * The lowest a bag line can be set to while it stays in the bag. The product's minimum counts every
 * variant of the product, as checkout does, so a line beside another size of the same product can go
 * lower; the variant's own minimum (D592) holds for this line whatever the others hold.
 */
export function lineFloor(line: Line, lines: Line[] = []): number {
	const own = wholeMin(line?.variantMinQuantity)
	const min = minQtyOf(line)
	if (min === 1) return own
	const others = lines
		.filter((l) => l?.id !== line.id && String(l?.productId) === String(line.productId))
		.reduce((n, l) => n + (Number(l?.qty) || 0), 0)
	return Math.max(1, own, min - others)
}

/** What a bag line says under its title: the larger of the product's and the variant's minimum. */
export function lineMinLabel(line: Line & { minQuantityMixed?: unknown }): string {
	const product = minQtyOf(line)
	const own = wholeMin(line?.variantMinQuantity)
	if (own >= product) return own > 1 ? `Minimum order: ${own}` : ''
	return `Minimum order: ${product}${line?.minQuantityMixed === true ? ', in any mix' : ''}`
}

export type MixVariant = {
	id: string
	title?: string
	price?: number | string | null
	active?: boolean
	stock?: number
	manageInventory?: boolean
	allowBackorder?: boolean
}
type MixProduct = { minQuantity?: unknown; minQuantityMixed?: unknown; variants?: unknown }

/**
 * The variants a product page sells as a mix (GoCommerce D554): a stepper for each when the store
 * counts the minimum across variants in any mix. Empty when the product is not sold that way, or has
 * fewer than two live variants, so the page keeps its single quantity box.
 */
export function mixVariants(product: MixProduct | null | undefined): MixVariant[] {
	if (product?.minQuantityMixed !== true || minQtyOf(product) === 1) return []
	const live = (Array.isArray(product.variants) ? (product.variants as MixVariant[]) : []).filter(
		(v) => v?.active !== false && v?.title !== 'default'
	)
	return live.length >= 2 ? live : []
}

/** The most of a variant one stepper can ask for: its stock when it is tracked and not sold past zero. */
export function variantCap(v: MixVariant | null | undefined): number {
	if (!v || v.active === false) return 0
	if (v.manageInventory === false || v.allowBackorder === true) return MAX_QTY
	return Math.min(MAX_QTY, Math.max(0, Math.floor(Number(v.stock) || 0)))
}

/** The units a mix adds up to. */
export function mixTotal(qty: Record<string, number>): number {
	return Object.values(qty).reduce((n, q) => n + (Number(q) > 0 ? Number(q) : 0), 0)
}
