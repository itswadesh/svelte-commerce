/**
 * Quantity pricing (GoCommerce D566, Pro): the price per unit falls as a shopper buys more, such as
 * 1 at 30, 2 to 4 at 28 and 5 or more at 25. The connector sends it as `product.quantityPrices`,
 * `[{ from, to, price }]` in quantity order with `to` null on the last; none while the product has
 * none or its store is not on Pro. The engine prices the bag line itself, so this only shows it.
 */

export type QuantityPrice = { from: number; to: number | null; price: number }

export function quantityPricesOf(product: unknown): QuantityPrice[] {
	const raw = (product as { quantityPrices?: unknown } | null | undefined)?.quantityPrices
	if (!Array.isArray(raw)) return []
	return raw.filter((s): s is QuantityPrice => Number(s?.from) >= 1 && Number(s?.price) > 0)
}

/** The slab a quantity reaches, or null below the first, where the product's own price applies. */
export function slabFor(slabs: QuantityPrice[], qty: number): QuantityPrice | null {
	let hit: QuantityPrice | null = null
	for (const s of slabs) if (qty >= s.from) hit = s
	return hit
}

/** "1", "2–4", "5+": the quantities a slab covers, as its row says them. */
export const slabRange = (s: QuantityPrice) => (s.to === null ? `${s.from}+` : s.to === s.from ? `${s.from}` : `${s.from}–${s.to}`)
