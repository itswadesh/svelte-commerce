// Infinite scroll asks for page N+1 by offset. If the merchant adds, deletes or reorders products
// while a shopper scrolls, the offsets shift and the next page repeats a card already shown.
// Keep the list in order and take only what is new. A page that is all repeats adds nothing but
// still counts as fetched: callers decide "more pages remain" from the page count, not from how
// much a page added, so scrolling carries on to the pages after it.
export function appendUnique<T extends { id?: string | number | null }>(existing: T[], incoming: T[] | null | undefined): T[] {
	if (!incoming?.length) return existing
	const seen = new Set<string | number>()
	for (const item of existing) if (item?.id != null) seen.add(item.id)
	const fresh: T[] = []
	for (const item of incoming) {
		// Without an id there is nothing to compare, so keep it rather than lose a product.
		if (item?.id != null) {
			if (seen.has(item.id)) continue
			seen.add(item.id)
		}
		fresh.push(item)
	}
	return fresh.length ? [...existing, ...fresh] : existing
}
