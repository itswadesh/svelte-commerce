// A restaurant's table (GoCommerce D573). The QR code on a table opens /order?table=4; the table is
// kept for the rest of the visit in this tab and goes with the order as `metadata.table`, which
// the shop's kitchen screen and order page show. sessionStorage, not a cookie: the next diner at
// another table opens their own tab from their own scan.

const KEY = 'gocommerce_table'
const MAX = 40

/** Remembers the table a link names, and answers the table this visit is at. */
export function tableFrom(url: URL): string {
	const named = url.searchParams.get('table')?.trim().slice(0, MAX)
	try {
		if (named) sessionStorage.setItem(KEY, named)
		return named || sessionStorage.getItem(KEY) || ''
	} catch {
		return named || ''
	}
}

/** The checkout's metadata for the table this visit is at, or nothing. */
export function tableMetadata(): { table: string } | undefined {
	try {
		const table = sessionStorage.getItem(KEY)
		return table ? { table } : undefined
	} catch {
		return undefined
	}
}

/**
 * Card gateways and cash on delivery go through core, which checks out with the cart alone, so
 * the table is kept on the cart's checkout choices, and the connector (0.103.0) sends it with every method.
 */
export async function keepTableOnCart(cartId: string | undefined, save: (args: { cartId: string; table: string }) => Promise<unknown>) {
	const table = tableMetadata()?.table
	if (cartId && table) await save({ cartId, table })
}
