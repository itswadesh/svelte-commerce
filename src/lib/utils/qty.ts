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
