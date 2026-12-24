// The wishlist of a shopper who has not signed in: kept in this browser, one list per store, and
// moved into their account's wishlist when they sign in.
//
// localStorage, not sessionStorage: a shortlist is meant to outlive the tab. Keyed by store, so
// two stores served from one origin (a preview, the dev server) do not share a list. Only ids and
// the slug are kept, never a price or a stock level: the wishlist page asks the store for each
// product fresh, so what it shows is today's price and a removed product simply drops out.
//
// Storage can be missing or throw (private windows, blocked site data), so every access is wrapped
// and a failure reads as an empty list. Kept free of $app imports so vitest can load it.

export interface GuestWishlistItem {
	productId: string
	variantId?: string | null
	slug?: string | null
	/** When it was saved, newest first on the page. */
	at: number
}

/** The engine's own bound on one list (ext/wishlist maxItems). Beyond it the oldest go. */
export const MAX_GUEST_ITEMS = 200

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const guestWishlistKey = (storeId: unknown) => `guestWishlist:${String(storeId ?? '') || 'store'}`

const local = (): Store | undefined => {
	try {
		return globalThis.localStorage
	} catch {
		return undefined
	}
}

const clean = (raw: any): GuestWishlistItem | null => {
	const productId = raw?.productId == null ? '' : String(raw.productId)
	if (!productId) return null
	return {
		productId,
		variantId: raw.variantId == null || raw.variantId === '' ? null : String(raw.variantId),
		slug: raw.slug ? String(raw.slug) : null,
		at: Number(raw.at) || 0
	}
}

export function readGuestWishlist(storeId: unknown, store: Store | undefined = local()): GuestWishlistItem[] {
	let raw: string | null | undefined
	try {
		raw = store?.getItem(guestWishlistKey(storeId))
	} catch {
		return []
	}
	if (!raw) return []
	try {
		const parsed = JSON.parse(raw)
		if (!Array.isArray(parsed)) return []
		const seen = new Set<string>()
		const items: GuestWishlistItem[] = []
		for (const entry of parsed) {
			const item = clean(entry)
			if (!item || seen.has(item.productId)) continue
			seen.add(item.productId)
			items.push(item)
		}
		return items
	} catch {
		return []
	}
}

export function writeGuestWishlist(storeId: unknown, items: GuestWishlistItem[], store: Store | undefined = local()) {
	try {
		if (!items.length) store?.removeItem(guestWishlistKey(storeId))
		else store?.setItem(guestWishlistKey(storeId), JSON.stringify(items.slice(0, MAX_GUEST_ITEMS)))
	} catch {
		// Storage full or blocked: the heart still shows for this page, the list just does not keep.
	}
}

/**
 * Saved → removed, removed → saved, by product: the backends save and unsave by product, so a
 * second variant of a saved product is the same entry. Returns the state after the tap.
 */
export function toggleGuestWishlist(
	storeId: unknown,
	item: { productId: unknown; variantId?: unknown; slug?: unknown },
	{ store = local(), now = Date.now() }: { store?: Store; now?: number } = {}
): { active: boolean; items: GuestWishlistItem[] } {
	const entry = clean({ ...item, at: now })
	const items = readGuestWishlist(storeId, store)
	if (!entry) return { active: false, items }
	const held = items.some((i) => i.productId === entry.productId)
	const next = held ? items.filter((i) => i.productId !== entry.productId) : [entry, ...items]
	writeGuestWishlist(storeId, next, store)
	return { active: !held, items: next }
}

export function removeFromGuestWishlist(storeId: unknown, productIds: unknown[], store: Store | undefined = local()) {
	const gone = new Set(productIds.map(String))
	const items = readGuestWishlist(storeId, store)
	const next = items.filter((i) => !gone.has(i.productId))
	if (next.length !== items.length) writeGuestWishlist(storeId, next, store)
	return next
}

/**
 * Moves the guest list into the account's wishlist after sign-in. An item the account already has
 * is not saved again (a toggle would take it off). An item whose save fails stays in the browser,
 * so the next sign-in, or the next page a signed-in shopper opens, tries it again. Saves run one at
 * a time: the first one may be what creates the account's list.
 */
export async function mergeGuestWishlist(
	storeId: unknown,
	{
		isSaved,
		save,
		store = local()
	}: {
		isSaved: (productId: string) => boolean
		save: (item: GuestWishlistItem) => Promise<boolean>
		store?: Store
	}
): Promise<{ saved: number; already: number; kept: GuestWishlistItem[] }> {
	const items = readGuestWishlist(storeId, store)
	const kept: GuestWishlistItem[] = []
	let saved = 0
	let already = 0
	// Oldest first, so the account's list ends up in the order the shopper saved them.
	for (const item of [...items].reverse()) {
		if (isSaved(item.productId)) {
			already++
			continue
		}
		let ok = false
		try {
			ok = await save(item)
		} catch {
			ok = false
		}
		if (ok) saved++
		else kept.unshift(item)
	}
	if (items.length) writeGuestWishlist(storeId, kept, store)
	return { saved, already, kept }
}

const notFound = (e: any) => e?.status === 404 || e?.statusCode === 404

/**
 * The guest list with each product as the store has it now, newest first. A product the store no
 * longer has (it answers 404 by slug and by id) is taken off the list; one that could not be read
 * this time (offline, a 500) is left out of this page but kept.
 */
export async function resolveGuestWishlist<P>(
	storeId: unknown,
	getProduct: (slugOrId: string) => Promise<P | null | undefined>,
	store: Store | undefined = local()
): Promise<{ productId: string; variantId: string | null; product: P }[]> {
	const items = readGuestWishlist(storeId, store)
	const gone: string[] = []
	const rows = await Promise.all(
		items.map(async (item) => {
			for (const ref of [item.slug, item.productId]) {
				if (!ref) continue
				try {
					const product = await getProduct(ref)
					if (product) return { productId: item.productId, variantId: item.variantId ?? null, product }
				} catch (e) {
					if (!notFound(e)) return null
				}
			}
			gone.push(item.productId)
			return null
		})
	)
	if (gone.length) removeFromGuestWishlist(storeId, gone, store)
	return rows.filter((r): r is NonNullable<typeof r> => r !== null)
}
