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
