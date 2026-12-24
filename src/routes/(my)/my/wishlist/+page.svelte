<script lang="ts">
	import { MyWishlistRenderer } from '$lib/core/composables/index.js'
	import WishlistItems from '$lib/components/wishlist/wishlist-items.svelte'
	import { guestItemsMoved } from '$lib/wishlist/guest-wishlist.svelte'
</script>

<svelte:head>
	<title>My Wishlist | Svelte Commerce</title>
</svelte:head>

<!-- Read again once items saved before signing in have moved in. -->
{#key guestItemsMoved()}
	<MyWishlistRenderer>
		{#snippet content({ loading, wishlistItems, removeFromWishlist })}
			<WishlistItems {loading} {wishlistItems} {removeFromWishlist} />
		{/snippet}
	</MyWishlistRenderer>
{/key}
