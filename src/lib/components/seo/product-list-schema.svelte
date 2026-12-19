<script lang="ts">
	import { productHref } from '$lib/product/href'
	import { page } from '$app/state'
	import StructuredData from './structured-data.svelte'

	// ItemList JSON-LD for a list of products (listing pages, homepage featured grid).
	//
	// A summary list: each item is only a position and the product page's address, Google's
	// carousel pattern for summary pages. The full Product and Offer markup lives on
	// /products/[slug]. Full Products here made Google count every card as a merchant listing
	// and warn on each for the return policy, shipping and description that list data never has
	// (Search Console, 6 Dec 2026: 81 home-page items on 54 stores).
	const { products = [] }: { products?: any[] } = $props()

	const schema = $derived.by(() => {
		const listed = products?.filter((p: any) => p?.slug) ?? []
		if (!listed.length) return ''
		const origin = page.url.origin

		return {
			'@context': 'https://schema.org',
			'@type': 'ItemList',
			itemListElement: listed.map((p: any, index: number) => ({
				'@type': 'ListItem',
				position: index + 1,
				url: `${origin}${productHref(p.slug)}`
			}))
		}
	})
</script>

<StructuredData {schema} />
