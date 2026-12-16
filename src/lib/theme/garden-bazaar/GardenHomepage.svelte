<script lang="ts">
	import type { ThemeHomepageProps } from '../homepages.js'
	import GardenHome from './GardenHome.svelte'

	// Even without a composed homepage the theme has a live product rail.
	let { featuredProducts, currencyCode }: ThemeHomepageProps = $props()
</script>

<GardenHome sections={[{ id: 'featured', type: 'product-grid', settings: {}, products: featuredProducts }]} currency={currencyCode} />
