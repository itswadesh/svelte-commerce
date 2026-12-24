import { describe, expect, it } from 'vitest'
import {
	MAX_GUEST_ITEMS,
	guestWishlistKey,
	mergeGuestWishlist,
	readGuestWishlist,
	resolveGuestWishlist,
	toggleGuestWishlist,
	writeGuestWishlist
} from '$lib/wishlist/guest-list'

const memory = () => {
	const data = new Map<string, string>()
	return {
		data,
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k)
	}
}

describe('the guest wishlist in the browser', () => {
	it('adds on the first tap and removes on the second, newest first', () => {
		const store = memory()
		expect(toggleGuestWishlist('s1', { productId: 1, variantId: 11, slug: 'ring' }, { store, now: 1 }).active).toBe(true)
		expect(toggleGuestWishlist('s1', { productId: 2, slug: 'chain' }, { store, now: 2 }).active).toBe(true)
		expect(readGuestWishlist('s1', store).map((i) => i.productId)).toEqual(['2', '1'])
		expect(readGuestWishlist('s1', store)[1]).toEqual({ productId: '1', variantId: '11', slug: 'ring', at: 1 })

		const off = toggleGuestWishlist('s1', { productId: 1, variantId: 11 }, { store })
		expect(off.active).toBe(false)
		expect(off.items.map((i) => i.productId)).toEqual(['2'])
	})

	it('treats another variant of a saved product as the same entry, as the backends do', () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 1, variantId: 11 }, { store })
		expect(toggleGuestWishlist('s1', { productId: 1, variantId: 12 }, { store }).active).toBe(false)
		expect(readGuestWishlist('s1', store)).toEqual([])
	})

	it('persists: a fresh read (a reload) sees the same list', () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 7, slug: 'bangle' }, { store })
		const raw = store.data.get(guestWishlistKey('s1'))!
		const reloaded = memory()
		reloaded.setItem(guestWishlistKey('s1'), raw)
		expect(readGuestWishlist('s1', reloaded).map((i) => i.slug)).toEqual(['bangle'])
	})

	it('keeps one list per store', () => {
		const store = memory()
		toggleGuestWishlist('store-a', { productId: 1 }, { store })
		toggleGuestWishlist('store-b', { productId: 2 }, { store })
		expect(guestWishlistKey('store-a')).not.toBe(guestWishlistKey('store-b'))
		expect(readGuestWishlist('store-a', store).map((i) => i.productId)).toEqual(['1'])
		expect(readGuestWishlist('store-b', store).map((i) => i.productId)).toEqual(['2'])
	})

	it('reads garbage, duplicates and blocked storage as what can be trusted', () => {
		const store = memory()
		store.setItem(guestWishlistKey('s1'), '{not json')
		expect(readGuestWishlist('s1', store)).toEqual([])
		store.setItem(guestWishlistKey('s1'), JSON.stringify([{ productId: 1 }, { productId: 1 }, { nope: true }, null]))
		expect(readGuestWishlist('s1', store).map((i) => i.productId)).toEqual(['1'])
		const blocked = {
			getItem: () => {
				throw new Error('blocked')
			},
			setItem: () => {
				throw new Error('blocked')
			},
			removeItem: () => {}
		}
		expect(readGuestWishlist('s1', blocked)).toEqual([])
		expect(() => toggleGuestWishlist('s1', { productId: 1 }, { store: blocked })).not.toThrow()
	})

	it('holds at most as many items as the engine keeps on one list', () => {
		const store = memory()
		writeGuestWishlist(
			's1',
			Array.from({ length: MAX_GUEST_ITEMS + 5 }, (_, n) => ({ productId: String(n), at: n })),
			store
		)
		expect(readGuestWishlist('s1', store)).toHaveLength(MAX_GUEST_ITEMS)
	})
})

describe('the guest wishlist page', () => {
	it('shows each product as the store has it now, and drops one the store took down', async () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 1, slug: 'ring' }, { store, now: 1 })
		toggleGuestWishlist('s1', { productId: 2, slug: 'gone' }, { store, now: 2 })
		const asked: string[] = []
		const rows = await resolveGuestWishlist(
			's1',
			async (ref) => {
				asked.push(ref)
				if (ref === 'ring') return { id: 1, price: 900 }
				throw Object.assign(new Error('Not found'), { status: 404 })
			},
			store
		)
		expect(rows).toEqual([{ productId: '1', variantId: null, product: { id: 1, price: 900 } }])
		// The slug is tried, then the id (a renamed product keeps its id).
		expect([...asked].sort()).toEqual(['2', 'gone', 'ring'])
		expect(readGuestWishlist('s1', store).map((i) => i.productId)).toEqual(['1'])
	})

	it('finds a product by its id when its slug changed', async () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 5, slug: 'old-name' }, { store })
		const rows = await resolveGuestWishlist(
			's1',
			async (ref) => {
				if (ref === '5') return { id: 5 }
				throw Object.assign(new Error('Not found'), { status: 404 })
			},
			store
		)
		expect(rows.map((r) => r.productId)).toEqual(['5'])
	})

	it('keeps a product it could not read this time', async () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 3, slug: 'earring' }, { store })
		const rows = await resolveGuestWishlist(
			's1',
			async () => {
				throw Object.assign(new Error('Bad gateway'), { status: 502 })
			},
			store
		)
		expect(rows).toEqual([])
		expect(readGuestWishlist('s1', store).map((i) => i.productId)).toEqual(['3'])
	})
})

describe('moving the guest list into the account on sign-in', () => {
	it('saves each item once, oldest first, skips what the account has, and clears the list', async () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 1, variantId: 11 }, { store, now: 1 })
		toggleGuestWishlist('s1', { productId: 2 }, { store, now: 2 })
		toggleGuestWishlist('s1', { productId: 3 }, { store, now: 3 })
		const saved: string[] = []
		const result = await mergeGuestWishlist('s1', {
			store,
			isSaved: (id) => id === '2',
			save: async (item) => {
				saved.push(`${item.productId}:${item.variantId ?? ''}`)
				return true
			}
		})
		expect(saved).toEqual(['1:11', '3:'])
		expect(result).toMatchObject({ saved: 2, already: 1, kept: [] })
		expect(store.data.has(guestWishlistKey('s1'))).toBe(false)
	})

	it('keeps what failed to save, so the next sign-in tries again', async () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 1 }, { store, now: 1 })
		toggleGuestWishlist('s1', { productId: 2 }, { store, now: 2 })
		toggleGuestWishlist('s1', { productId: 3 }, { store, now: 3 })
		const result = await mergeGuestWishlist('s1', {
			store,
			isSaved: () => false,
			save: async (item) => {
				if (item.productId === '2') throw new Error('offline')
				return item.productId !== '3'
			}
		})
		expect(result.saved).toBe(1)
		expect(readGuestWishlist('s1', store).map((i) => i.productId)).toEqual(['3', '2'])
	})

	it('leaves another store’s list alone', async () => {
		const store = memory()
		toggleGuestWishlist('s1', { productId: 1 }, { store })
		toggleGuestWishlist('s2', { productId: 9 }, { store })
		await mergeGuestWishlist('s1', { store, isSaved: () => false, save: async () => true })
		expect(readGuestWishlist('s2', store).map((i) => i.productId)).toEqual(['9'])
	})
})
