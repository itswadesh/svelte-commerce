import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'

// The core WishlistState is stood in for by an object with the same public members, so the test
// pins what the guest layer does with them, not core's internals.
const env = vi.hoisted(() => ({
	user: { user: null as null | { userId: string; role: string } },
	toasts: [] as string[],
	wishlist: undefined as undefined | { toggleWishlist: (product: any) => Promise<unknown> }
}))
vi.mock('$app/environment', () => ({ browser: true }))
vi.mock('$app/state', () => ({ page: { data: { store: { id: 'store-1' } } } }))
vi.mock('@misiki/kitcommerce-core/stores', () => ({ getUserState: () => env.user, getWishlistState: () => env.wishlist }))
vi.mock('$lib/core/utils/index.js', () => ({ toast: (message: string) => env.toasts.push(message) }))

const { installGuestWishlist, useWishlistTap, guestWishlistMerged, guestItemsMoved } = await import('$lib/wishlist/guest-wishlist.svelte')
const { guestWishlistKey, readGuestWishlist, toggleGuestWishlist } = await import('$lib/wishlist/guest-list')

function fakeCore(account: { saved: Set<string>; fails?: Set<string> }) {
	const calls: string[] = []
	const state = $state({
		isWishlisted: {} as Record<string, boolean>,
		count: 0,
		setState: async () => {
			state.isWishlisted = Object.fromEntries([...account.saved].map((id) => [`${id}-v${id}`, true]))
			state.count = account.saved.size
		},
		onSignIn: async () => {
			await state.setState()
		},
		toggleWishlistFromIds: async (productId: string, variantId: string) => {
			calls.push(`${productId}:${variantId ?? ''}`)
			if (account.fails?.has(String(productId))) return false
			if (account.saved.has(String(productId))) account.saved.delete(String(productId))
			else account.saved.add(String(productId))
			state.count = account.saved.size
			return account.saved.has(String(productId))
		},
		toggleWishlist: async (_product: any) => false
	})
	return { state, calls }
}

const product = (id: number) => ({ id: String(id), slug: `p-${id}`, variants: [{ id: `v${id}` }] })

function mount<T>(make: () => T): T {
	let out!: T
	$effect.root(() => {
		out = make()
	})
	flushSync()
	return out
}

beforeEach(() => {
	localStorage.clear()
	env.user.user = null
	env.toasts.length = 0
})

describe('a signed-out shopper’s heart', () => {
	it('saves to the browser and lights the heart and the count, with no account call', async () => {
		const { state, calls } = mount(() => fakeCore({ saved: new Set() }))
		mount(() => installGuestWishlist(state))

		expect(await state.toggleWishlist(product(1))).toBe(true)
		expect(state.isWishlisted['1-v1']).toBe(true)
		expect(state.count).toBe(1)
		expect(readGuestWishlist('store-1')).toMatchObject([{ productId: '1', variantId: 'v1', slug: 'p-1' }])

		expect(await state.toggleWishlist(product(1))).toBe(false)
		expect(state.isWishlisted['1-v1']).toBeFalsy()
		expect(state.count).toBe(0)
		expect(calls).toEqual([])
	})

	it('shows the saved list again on the next page load', () => {
		toggleGuestWishlist('store-1', { productId: '4', variantId: 'v4' })
		const { state } = mount(() => fakeCore({ saved: new Set() }))
		mount(() => installGuestWishlist(state))
		expect(state.isWishlisted['4-v4']).toBe(true)
		expect(state.count).toBe(1)
	})

	it('is saved under this store only', async () => {
		const { state } = mount(() => fakeCore({ saved: new Set() }))
		mount(() => installGuestWishlist(state))
		await state.toggleWishlist(product(2))
		expect(localStorage.getItem(guestWishlistKey('store-1'))).toContain('"2"')
		expect(localStorage.getItem(guestWishlistKey('store-2'))).toBeNull()
	})

	it('taps through to core once signed in, and to the guest list before', async () => {
		const state = { toggleWishlist: vi.fn(async () => true) }
		env.wishlist = state
		const tap = mount(() => useWishlistTap())
		const signedInTap = vi.fn()
		await tap(product(1), signedInTap)
		expect(state.toggleWishlist).toHaveBeenCalledOnce()
		expect(signedInTap).not.toHaveBeenCalled()

		env.user.user = { userId: 'u1', role: 'USER' }
		await tap(product(1), signedInTap)
		expect(signedInTap).toHaveBeenCalledOnce()
		expect(state.toggleWishlist).toHaveBeenCalledOnce()
	})
})

describe('signing in', () => {
	it('moves the guest list into the account, skipping what it already has, then clears it', async () => {
		toggleGuestWishlist('store-1', { productId: '1', variantId: 'v1' }, { now: 1 })
		toggleGuestWishlist('store-1', { productId: '2', variantId: 'v2' }, { now: 2 })
		const account = { saved: new Set(['2']) }
		const { state, calls } = mount(() => fakeCore(account))
		mount(() => installGuestWishlist(state))

		env.user.user = { userId: 'u1', role: 'USER' }
		await state.onSignIn()
		await guestWishlistMerged()

		// Product 2 was already in the account: toggling it would have taken it off.
		expect(calls).toEqual(['1:v1'])
		expect([...account.saved].sort()).toEqual(['1', '2'])
		expect(readGuestWishlist('store-1')).toEqual([])
		expect(env.toasts).toEqual(['Your saved item is now in your wishlist'])
		expect(guestItemsMoved()).toBe(1)
	})

	it('keeps an item whose save failed, and says nothing about it as saved', async () => {
		toggleGuestWishlist('store-1', { productId: '1', variantId: 'v1' }, { now: 1 })
		toggleGuestWishlist('store-1', { productId: '3', variantId: 'v3' }, { now: 2 })
		const account = { saved: new Set<string>(), fails: new Set(['3']) }
		const { state } = mount(() => fakeCore(account))
		mount(() => installGuestWishlist(state))

		env.user.user = { userId: 'u1', role: 'USER' }
		await state.onSignIn()

		expect([...account.saved]).toEqual(['1'])
		expect(readGuestWishlist('store-1').map((i) => i.productId)).toEqual(['3'])
		expect(env.toasts).toEqual(['Your saved item is now in your wishlist'])
	})

	it('moves the list once when a second wishlist state signs in while the first is moving it', async () => {
		toggleGuestWishlist('store-1', { productId: '1', variantId: 'v1' }, { now: 1 })
		toggleGuestWishlist('store-1', { productId: '2', variantId: 'v2' }, { now: 2 })
		const account = { saved: new Set<string>() }
		const first = mount(() => fakeCore(account))
		mount(() => installGuestWishlist(first.state))
		const second = mount(() => fakeCore(account))
		mount(() => installGuestWishlist(second.state))

		env.user.user = { userId: 'u1', role: 'USER' }
		const a = first.state.onSignIn()
		const b = second.state.onSignIn()
		await Promise.all([a, b])

		expect([...account.saved].sort()).toEqual(['1', '2'])
		expect([...first.calls, ...second.calls]).toEqual(['1:v1', '2:v2'])
		expect(readGuestWishlist('store-1')).toEqual([])
	})

	it('saves through the account once signed in, leaving the guest list alone', async () => {
		const { state, calls } = mount(() => fakeCore({ saved: new Set() }))
		mount(() => installGuestWishlist(state))
		env.user.user = { userId: 'u1', role: 'USER' }
		await state.toggleWishlistFromIds('5', 'v5')
		expect(calls).toEqual(['5:v5'])
		expect(readGuestWishlist('store-1')).toEqual([])
	})
})
