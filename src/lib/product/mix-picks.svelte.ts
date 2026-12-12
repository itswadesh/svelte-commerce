import { mixTotal } from '$lib/utils/qty'

/**
 * How many of each variant the shopper has chosen for a product sold as a mix (GoCommerce D554),
 * shared between the steppers and the add button, which sit in different components (and the add
 * button twice: in the buy box and in the phone's sticky bar). Keyed by product, so another
 * product's page starts empty.
 */
export const mixPicks = $state<{ productId: string; qty: Record<string, number> }>({ productId: '', qty: {} })

/** The chosen quantity of a variant on this product's page. */
export function mixQty(productId: string, variantId: string): number {
	return mixPicks.productId === productId ? mixPicks.qty[variantId] || 0 : 0
}

export function setMixQty(productId: string, variantId: string, qty: number) {
	if (mixPicks.productId !== productId) {
		mixPicks.productId = productId
		mixPicks.qty = {}
	}
	mixPicks.qty = { ...mixPicks.qty, [variantId]: Math.max(0, qty) }
}

/** The units chosen on this product's page. */
export function mixCount(productId: string): number {
	return mixPicks.productId === productId ? mixTotal(mixPicks.qty) : 0
}

/** The chosen lines, for cartService.addMix. */
export function mixLines(productId: string): { variantId: string; qty: number }[] {
	if (mixPicks.productId !== productId) return []
	return Object.entries(mixPicks.qty)
		.filter(([, qty]) => qty > 0)
		.map(([variantId, qty]) => ({ variantId, qty }))
}

/** Empties the picks once they are in the bag. */
export function clearMix(productId: string) {
	if (mixPicks.productId === productId) mixPicks.qty = {}
}
