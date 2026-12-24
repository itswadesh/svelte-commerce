import { browser } from '$app/environment'
import { page } from '$app/state'
import { untrack } from 'svelte'
import { getUserState, getWishlistState } from '@misiki/kitcommerce-core/stores'
import { toast } from '$lib/core/utils/index.js'
import { hasSessionCookie } from '$lib/core/utils/session-cookie'
import { guestWishlistKey, mergeGuestWishlist, readGuestWishlist, toggleGuestWishlist } from './guest-list'

// The core WishlistState only knows the account's wishlist, and every heart in core sends a
// signed-out shopper to sign-in. This teaches the one state object a second source: while nobody
// is signed in, its hearts, `isWishlisted` and `count` come from the browser's guest list
// (./guest-list.ts), and the moment someone signs in that list is moved into their account.
// Nothing here reaches past the state's public members, so core keeps working unchanged for a
// signed-in shopper.

const key = (productId: unknown, variantId: unknown) => `${productId}-${variantId}`

type CoreWishlistState = {
	isWishlisted: Record<string, boolean>
	count: number
	setState: () => Promise<unknown>
	onSignIn: () => Promise<unknown>
	toggleWishlistFromIds: (productId: string, variantId: string, slug?: string | null) => Promise<boolean>
	toggleWishlist: (product: any) => Promise<boolean>
}

const storeId = () => page.data?.store?.id

// The sign-in that is moving the guest list into the account, so the guest page can wait for it
// before it sends the shopper on to the account's wishlist.
let merging: Promise<void> = Promise.resolve()
export const guestWishlistMerged = () => merging
// How many guest items sign-in has moved into the account in this tab. The account's wishlist page
// reads its list once, on mount, and may have done so while the move was still going: it redraws
// when this changes.
const moved = $state({ count: 0 })
export const guestItemsMoved = () => moved.count

// Redraws the hearts and the count from the guest list, after a page changed it (a product the
// store no longer has was taken off).
let redraw = () => {}
export const refreshGuestWishlist = () => redraw()

/** Whether this item is in a wishlist map, by product: hearts key by product and first variant. */
const holds = (map: Record<string, boolean>, productId: string) => Object.entries(map).some(([k, on]) => on && k.startsWith(`${productId}-`))

export function installGuestWishlist<T>(state: T): T {
	const s = state as unknown as CoreWishlistState
	const userState = getUserState()
	const signedIn = () => !!userState?.user?.userId
	const accountToggle = s.toggleWishlistFromIds
	const accountSignIn = s.onSignIn

	const showGuestList = () => {
		const items = readGuestWishlist(storeId())
		s.isWishlisted = Object.fromEntries(items.map((i) => [key(i.productId, i.variantId ?? undefined), true]))
		s.count = items.length
	}
	redraw = () => {
		if (!signedIn()) showGuestList()
	}

	s.toggleWishlistFromIds = async (productId, variantId, slug) => {
		if (signedIn()) return accountToggle(productId, variantId)
		const { active, items } = toggleGuestWishlist(storeId(), { productId, variantId, slug })
		const next = Object.fromEntries(Object.entries(s.isWishlisted).filter(([k]) => !k.startsWith(`${productId}-`)))
		if (active) next[key(productId, variantId)] = true
		s.isWishlisted = next
		s.count = items.length
		return active
	}
	s.toggleWishlist = (product) => s.toggleWishlistFromIds(product?.id, product?.variants?.[0]?.id, product?.slug)

	s.onSignIn = () => {
		// One move at a time, across every wishlist state in the tab: going from a (www) page to a
		// (my) page makes a second state, which signs in again while the first is still moving the
		// list. Run side by side, the second saw the list half-moved and its toggles took items off.
		const before = merging
		merging = (async () => {
			await before
			await accountSignIn()
			if (!readGuestWishlist(storeId()).length) return
			const { saved } = await mergeGuestWishlist(storeId(), {
				isSaved: (productId) => holds(s.isWishlisted, productId),
				save: (item) => accountToggle(item.productId, item.variantId as string)
			})
			moved.count += saved
			if (saved) toast(saved === 1 ? 'Your saved item is now in your wishlist' : `Your ${saved} saved items are now in your wishlist`, 'success')
		})().catch(() => {})
		return merging
	}

	if (browser) {
		// Signed out — on load, or after signing out without a reload — shows the guest list. A
		// signed-in visitor's user is filled on mount, so until then the cookie says who this is.
		$effect(() => {
			if (userState?.user?.userId || hasSessionCookie(document.cookie)) return
			untrack(showGuestList)
		})
		// Another tab saved or removed something.
		$effect(() => {
			const onStorage = (e: StorageEvent) => {
				if (e.key === guestWishlistKey(storeId()) && !signedIn()) showGuestList()
			}
			window.addEventListener('storage', onStorage)
			return () => window.removeEventListener('storage', onStorage)
		})
	}
	return state
}

/**
 * The heart's tap for a card or a product page. Signed in, core's own handler runs (it checks the
 * role and shows its errors). Signed out, the product goes on the guest list: no sign-in prompt.
 * Call during component init.
 */
export function useWishlistTap() {
	const userState = getUserState()
	const state = getWishlistState()
	return (product: any, signedInTap: () => unknown) => {
		if (userState?.user?.userId || !state) return signedInTap()
		return state.toggleWishlist(product)
	}
}
