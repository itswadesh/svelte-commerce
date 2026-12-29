<script lang="ts">
	import { productService } from '$lib/core/services/index.js'
	import type { Product } from '$lib/core/types'
	import { onMount } from 'svelte'
	import { Skeleton } from '$lib/components/ui/skeleton/index.js'
	import { Button } from '$lib/components/ui/button/index.js'
	import { toast } from '@misiki/kitcommerce-core'
	import ProductCard from '$lib/components/product-catalogue/product-card.svelte'

	const { block } = $props()

	let products: Product[] | null = $state(null)
	let loadingForProducts = $state(false)

	onMount(async () => {
		try {
			loadingForProducts = true
			const res = await productService.listFeaturedProducts({
				page: 1
			})
			// The connector declares `listFeaturedProducts` as `PaginatedResponse<[Product]>`, i.e. a
			// list of one-element tuples, while the API returns a flat product list. `flat()` is the
			// type-safe (and, on a flat list, runtime no-op) bridge between the two.
			products = res?.data?.flat()
		} catch (e: any) {
			toast.error(e?.message || 'Failed to load products')
		} finally {
			loadingForProducts = false
		}
	})
</script>

<div class="w-full py-8">
	{#if block.metadata.showHeader}
		<div class="mb-6 flex flex-col items-center justify-between gap-6 md:flex-row md:items-end">
			<div class="text-center md:text-left">
				{#if block.metadata.title}
					<h2 class="section-heading">{block.metadata.title}</h2>
					<div class="mx-auto mt-2 h-1 w-12 bg-primary-ink md:mx-0"></div>
				{/if}
				{#if block.metadata.subtitle}
					<p class="mt-4 text-sm font-medium text-muted-foreground">{block.metadata.subtitle}</p>
				{/if}
			</div>
			{#if block.metadata.showViewMore}
				<Button href={block.metadata.redirectsTo || "/products"} class="group">
					{block.metadata.viewMoreText}
					<svg xmlns="http://www.w3.org/2000/svg" class="ml-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
					</svg>
				</Button>
			{/if}
		</div>
	{/if}

	<div class="intra-gap grid" style="grid-template-columns: repeat({block.metadata.columnCount || 5}, 1fr); row-gap: {block.metadata.gridRowGap ?? 8}px; column-gap: {block.metadata.gridColumnGap ?? 8}px;">
		{#if loadingForProducts}
			{#each Array(12) as _}
				<div class="invisible space-y-4" aria-hidden="true">
					<Skeleton class="aspect-square w-full rounded-2xl" />
					<div class="space-y-2">
						<Skeleton class="h-4 w-3/4" />
						<Skeleton class="h-4 w-1/2" />
					</div>
				</div>
			{/each}
		{:else}
			{#each products || [] as p}
				<ProductCard product={p} hideVariations={true} hideCartControls={!block.metadata.showCartControls} />
			{/each}
		{/if}
	</div>
</div>
