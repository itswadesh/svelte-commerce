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

type Line = { id?: unknown; productId?: unknown; qty?: unknown; minQuantity?: unknown }

/** A product's or bag line's minimum order quantity (GoCommerce D436): 1 when there is none. */
export function minQtyOf(x: { minQuantity?: unknown } | null | undefined): number {
	const n = Number(x?.minQuantity)
	return Number.isInteger(n) && n > 1 ? n : 1
}

/**
 * The lowest a bag line can be set to while it stays in the bag. The minimum counts every variant
 * of the product, as checkout does, so a line beside another size of the same product can go lower.
 */
export function lineFloor(line: Line, lines: Line[] = []): number {
	const min = minQtyOf(line)
	if (min === 1) return 1
	const others = lines
		.filter((l) => l?.id !== line.id && String(l?.productId) === String(line.productId))
		.reduce((n, l) => n + (Number(l?.qty) || 0), 0)
	return Math.max(1, min - others)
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
