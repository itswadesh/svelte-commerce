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

type Priced = { id?: unknown; quantityPriced?: boolean } | null | undefined

/**
 * The slabs that price this variant (D608): the merchant can leave some variants out, and the
 * connector says so as `quantityPriced: false`; such a variant keeps its own price at any quantity,
 * so it gets no table. With no variant chosen yet, the table shows while any variant takes it.
 * A connector that predates D608 sends no flag, which reads as priced, as before.
 */
export function quantityPricesFor(product: unknown, variant: Priced): QuantityPrice[] {
	const slabs = quantityPricesOf(product)
	if (!slabs.length) return slabs
	if (variant?.id) return variant.quantityPriced === false ? [] : slabs
	const variants = ((product as { variants?: Priced[] } | null | undefined)?.variants ?? []).filter(Boolean)
	return variants.length && variants.every((v) => v?.quantityPriced === false) ? [] : slabs
}

/** True when the merchant left at least one of the product's variants out of its slabs (D608). */
export function quantityPricesPartial(product: unknown): boolean {
	const variants = (product as { variants?: Priced[] } | null | undefined)?.variants ?? []
	return variants.some((v) => v?.quantityPriced === false)
}

/** The slab a quantity reaches, or null below the first, where the product's own price applies. */
export function slabFor(slabs: QuantityPrice[], qty: number): QuantityPrice | null {
	let hit: QuantityPrice | null = null
	for (const s of slabs) if (qty >= s.from) hit = s
	return hit
}

/** "1", "2–4", "5+": the quantities a slab covers, as its row says them. */
export const slabRange = (s: QuantityPrice) => (s.to === null ? `${s.from}+` : s.to === s.from ? `${s.from}` : `${s.from}–${s.to}`)
