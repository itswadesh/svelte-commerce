/**
 * What the bag's wrapped items will add, for the bag's estimate (GoCommerce D433): the store's
 * price for each wrapped item, or null when none is wrapped. Only an estimate, like the rest of
 * the bag's total; checkout shows and charges the engine's own figure.
 */
export function giftWrapEstimate(cart: unknown, offer: unknown): number | null {
	const o = offer as { active?: boolean; byItem?: boolean; price?: unknown } | null | undefined
	if (!o?.active || !o.byItem) return null
	const lines = ((cart as { lineItems?: unknown[] } | null | undefined)?.lineItems ?? []) as { qty?: unknown; giftWrapQty?: unknown }[]
	const units = lines.reduce((n, l) => n + Math.min(Number(l?.giftWrapQty) || 0, Number(l?.qty) || 0), 0)
	return units > 0 ? units * (Number(o.price) || 0) : null
}

/**
 * What a line wrapped by item says (GoCommerce D433): "Gift wrap" for all of it, "Gift wrap 2 of 3"
 * for some, '' for none. A bag line's count is what the shopper asked for; an order line's is what
 * was wrapped and charged.
 */
export function giftWrapLabel(line: unknown): string {
	const l = line as { giftWrapQty?: unknown; qty?: unknown } | null | undefined
	const n = Number(l?.giftWrapQty) || 0
	const qty = Number(l?.qty) || 0
	if (n <= 0) return ''
	return n >= qty ? 'Gift wrap' : `Gift wrap ${n} of ${qty}`
}
