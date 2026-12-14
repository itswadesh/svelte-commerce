import type { Component } from 'svelte'

/**
 * The section types a composed page can use, each a trusted component of this storefront. The
 * keys are the engine's section types (ext/layouts registry.go): a type the engine adds later is
 * skipped here until a component is registered for it.
 *
 * Each section is its own chunk. All 23 were in the code of every page, a product page's too, though
 * a store's home page uses a handful (2026-12-14: 76 KB of script, 25 KB gzipped). The server loads
 * them all once at start (hooks.server.ts); the browser loads the ones a page uses before it hydrates
 * it (hooks.client.ts) and, after a client-side navigation, as a page needs them (PageComposer).
 */
const LOADERS: Record<string, () => Promise<{ default: Component<any> }>> = {
	'announcement-bar': () => import('./sections/AnnouncementBar.svelte'),
	hero: () => import('./sections/Hero.svelte'),
	slideshow: () => import('./sections/Slideshow.svelte'),
	'product-grid': () => import('./sections/ProductGrid.svelte'),
	'collection-list': () => import('./sections/CollectionList.svelte'),
	'image-with-text': () => import('./sections/ImageWithText.svelte'),
	'rich-text': () => import('./sections/RichText.svelte'),
	'multi-column': () => import('./sections/MultiColumn.svelte'),
	video: () => import('./sections/Video.svelte'),
	faq: () => import('./sections/Faq.svelte'),
	newsletter: () => import('./sections/Newsletter.svelte'),
	'google-reviews': () => import('./sections/GoogleReviews.svelte'),
	benefits: () => import('./sections/Benefits.svelte'),
	spotlight: () => import('./sections/Spotlight.svelte'),
	'bento-grid': () => import('./sections/BentoGrid.svelte'),
	testimonials: () => import('./sections/Testimonials.svelte'),
	stats: () => import('./sections/Stats.svelte'),
	'logo-cloud': () => import('./sections/LogoCloud.svelte'),
	'scrolling-text': () => import('./sections/ScrollingText.svelte'),
	countdown: () => import('./sections/Countdown.svelte'),
	'shop-the-look': () => import('./sections/ShopTheLook.svelte'),
	'fitting-room': () => import('./sections/FittingRoom.svelte'),
	'shoppable-videos': () => import('./sections/ShoppableVideos.svelte')
}

/** Every section type this storefront draws, whether its code is loaded yet or not. */
export const SECTION_TYPES: Record<string, true> = Object.fromEntries(Object.keys(LOADERS).map((type) => [type, true]))

/** The section components loaded so far, by type. */
export const SECTIONS: Record<string, Component<any>> = {}

/** Loads the components of these section types. A type already loaded, or unknown, costs nothing. */
export async function loadSections(types: Iterable<string>): Promise<void> {
	const missing = [...new Set(types)].filter((type) => Object.hasOwn(LOADERS, type) && !SECTIONS[type])
	await Promise.all(
		missing.map(async (type) => {
			SECTIONS[type] = (await LOADERS[type]()).default
		})
	)
}
