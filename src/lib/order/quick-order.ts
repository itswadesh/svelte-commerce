// Order again and quick order (GoCommerce D484): reading a pasted list, and saying in plain words
// why a line did not go into the bag. The engine adds what it can and reports the rest.

export type QuickLine = { sku: string; quantity: number }

/** What the connector answers for a line it could not add (connector 0.84.0 `LineProblem`). */
export type LineProblem = {
	sku: string
	variantId?: string | null
	quantity: number
	reason: string
	message: string
}

/** The engine takes at most this many lines at a time. */
export const MAX_QUICK_LINES = 50

/** SKUs are matched without regard to case, as a shopper types them. */
export const skuKey = (sku: string) => sku.trim().toUpperCase()

/**
 * A pasted list, one item a line: "SKU, 2", "SKU 2", "SKU<tab>2" (a spreadsheet's two columns) or a
 * bare "SKU" for one. A quantity that is not a whole number is kept as 0, so the engine reports the
 * line rather than this dropping it quietly. Blank lines are skipped.
 */
export function parseQuickOrder(text: string): QuickLine[] {
	const out: QuickLine[] = []
	for (const raw of String(text ?? '').split(/\r?\n/)) {
		const line = raw.trim()
		if (!line) continue
		const m = /^(.+?)(?:\s*[,;\t]\s*|\s+)(\S+)$/.exec(line)
		const sku = (m ? m[1] : line).trim().replace(/^["']|["']$/g, '')
		const qty = m ? m[2] : '1'
		out.push({ sku, quantity: /^\d+$/.test(qty) ? Number(qty) : 0 })
	}
	return out
}

/** The lines to send: blank SKUs left out, and the same SKU twice added up into one line. */
export function mergeLines(lines: QuickLine[]): QuickLine[] {
	const out = new Map<string, QuickLine>()
	for (const l of lines) {
		const sku = l.sku.trim()
		if (!sku) continue
		const quantity = Number.isInteger(Number(l.quantity)) && Number(l.quantity) > 0 ? Number(l.quantity) : 0
		const seen = out.get(skuKey(sku))
		if (seen) seen.quantity = seen.quantity && quantity ? seen.quantity + quantity : 0
		else out.set(skuKey(sku), { sku, quantity })
	}
	return [...out.values()]
}

/** Why a line is not in the bag, for the shopper. */
export function problemText(p: LineProblem): string {
	const name = p.sku || 'An item'
	switch (p.reason) {
		case 'not_found':
			return `${name}: we could not find this code. Check it and try again.`
		case 'inactive':
			return `${name} is no longer sold.`
		case 'insufficient_stock':
			return `${name}: ${p.message || 'not enough in stock'}. Lower the quantity and add it again.`
		case 'gift_card':
			return `${name} is a gift card. Choose it again on its own page.`
		case 'invalid':
			return p.quantity < 1 ? `${name}: the quantity must be 1 or more.` : `${name}: ${p.message}.`
		default:
			return `${name}: ${p.message || 'could not be added'}.`
	}
}
