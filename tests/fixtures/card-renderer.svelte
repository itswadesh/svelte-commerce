<script lang="ts">
	// ProductCardRenderer for card tests: hands the card an add handler the test can watch.
	let { content }: any = $props()
	const added: any[] = (globalThis as any).__cardAdds ?? ((globalThis as any).__cardAdds = [])
</script>

{@render content({
	isWishlisted: false,
	toggleWishlist: () => {},
	changeQuantity: () => {},
	addToCart: (p: any) => added.push({ productId: p.id, variantId: p.variants?.[0]?.id })
})}
