<script lang="ts">
	import type { ThemeHomepageProps } from '$lib/theme/homepages.js'
	import { withBanners } from '$lib/composer/banner-sections.js'
	import GardenHome from './Home.svelte'

	// Without a composed homepage the theme still shows the store's own banners (Themes › Banners),
	// categories and featured products: the same data the default home page draws.
	let { featuredProducts, featuredCategories, desktopBanners, mobileBanners, pageSections, currencyCode }: ThemeHomepageProps = $props()

	const sections = $derived(
		withBanners(
			{ page: 'home', sections: [{ id: 'featured', type: 'product-grid', settings: {}, products: featuredProducts ?? [] }] },
			{ desktopBanners: desktopBanners as never, mobileBanners: mobileBanners as never, sections: pageSections as never }
		).sections
	)
</script>

<GardenHome {sections} categories={featuredCategories as never} currency={currencyCode} />
