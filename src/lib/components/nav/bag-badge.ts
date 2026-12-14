/**
 * The number on the header's bag icon: the bag's total quantity, or 0 for nothing to show.
 * It reads the quantity alone. The badge used to also need `cart.total` to be truthy, and a bag
 * whose prices the engine withholds from a request (a members-only shop, GoCommerce D449) or that
 * costs nothing has a total of null, NaN or 0, so the count vanished while items were in the bag.
 */
export function bagBadgeCount(cart: { qty?: number; lineItems?: unknown[] } | null | undefined): number {
	const qty = Number(cart?.qty)
	return Number.isFinite(qty) && qty > 0 && (cart?.lineItems?.length ?? 0) > 0 ? qty : 0
}
