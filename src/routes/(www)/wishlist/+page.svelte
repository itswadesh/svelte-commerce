<script lang="ts">
	import { onMount } from 'svelte'
	import { goto } from '$app/navigation'
	import { page } from '$app/state'
	import { showAuthModal } from '@misiki/kitcommerce-core/components'
	import { productService } from '$lib/core/services/index.js'
	import { getUserState, getWishlistState } from '$lib/core/stores/index.js'
	import WishlistItems from '$lib/components/wishlist/wishlist-items.svelte'
	import { resolveGuestWishlist } from '$lib/wishlist/guest-list'
	import { guestWishlistMerged, refreshGuestWishlist } from '$lib/wishlist/guest-wishlist.svelte'

	const wishlistState = getWishlistState()
	const userState = getUserState()

	let loading = $state(true)
	let wishlistItems = $state<{ productId: string; variantId: string | null; product: any }[]>([])

	// Each product is asked for fresh, so the price and stock are today's and a product the store
	// has taken down drops out. The list itself is only in this browser, so this runs on mount.
	onMount(async () => {
		try {
			wishlistItems = await resolveGuestWishlist(page.data?.store?.id, (ref) => productService.getOne(ref))
			refreshGuestWishlist()
		} finally {
			loading = false
		}
	})

	// Signing in from here moves the list into the account; once it has, the account's wishlist
	// is the one to show.
	$effect(() => {
		if (!userState?.user?.userId) return
		guestWishlistMerged().then(() => goto('/my/wishlist', { replaceState: true }))
	})

	async function removeFromWishlist(productId: string, variantId: any) {
		await wishlistState?.toggleWishlistFromIds(productId, variantId)
		wishlistItems = wishlistItems.filter((item) => item.productId !== productId)
	}
</script>

<svelte:head>
	<title>Wishlist | {page.data?.store?.name || 'Store'}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page-width py-6 md:py-10">
	<WishlistItems {loading} {wishlistItems} {removeFromWishlist} heading="Wishlist">
		{#snippet hint()}
			<p class="mt-3 text-sm text-muted-foreground" data-testid="guest-wishlist-hint">
				Saved in this browser.
				<button
					type="button"
					class="motion-press font-medium text-foreground underline underline-offset-4 transition-colors duration-fast hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					onclick={() => showAuthModal('login')}
				>
					Sign in
				</button>
				to keep it with your account.
			</p>
		{/snippet}
	</WishlistItems>
</div>
