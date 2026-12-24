<script lang="ts">
	import { MyWishlistRenderer } from '$lib/core/composables/index.js'
	import WishlistItems from '$lib/components/wishlist/wishlist-items.svelte'
</script>

<svelte:head>
	<title>My Wishlist | Svelte Commerce</title>
</svelte:head>

<MyWishlistRenderer>
	{#snippet content({ loading, wishlistItems, removeFromWishlist })}
		<WishlistItems {loading} {wishlistItems} {removeFromWishlist} />
	{/snippet}
</MyWishlistRenderer>
