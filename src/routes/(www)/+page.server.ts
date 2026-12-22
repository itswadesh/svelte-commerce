import { wwwLoad } from '$lib/core/load-functions/index.js'
import { CategoryService, PageService, ProductService } from '$lib/core/services/index.js'
import { services } from 'kitcommerce.config'
import { connectorName } from '$lib/core/connectors/active'
import { featuredAlongsideNewest } from '$lib/core/connectors/missing-shelves'
import type { ComposerLayout } from '$lib/composer/helpers.js'
import { LAYOUT_DEPENDENCY } from '$lib/composer/editor-bridge.js'
import { allowEditorFrame } from '$lib/composer/page-layout.js'
import { imageShape } from '$lib/composer/image-shape.js'
import { themePreviewFrom } from '$lib/server/theme-preview'
import { cardProducts, slimLayout } from '$lib/product/card-product.js'
import type { PageServerLoad } from './$types'

// The home page the merchant composed in the panel (GoCommerce's ext/layouts), when the connector
// can fetch one. Reached through a cast like every other connector-specific hook: other connectors,
// and GoCommerce connectors older than 0.6.0, have no layoutService, and a bare named import of it
// would fail the whole module.
type LayoutHook = { LayoutService?: new (fetch: typeof globalThis.fetch) => { getHomeLayout(args?: { preview?: string }): Promise<ComposerLayout | null> } }

/**
 * The composed layout, or null for the built-in home page. A GoCommerce home page never published
 * comes back as the engine's starting page (D140), so null covers the plugin being off, a bad or
 * expired preview key, a backend that answers 404 for an unpublished page, and a connector without
 * the service — and any failure too: the built-in page is always a better answer than an error page.
 */
async function homeLayout(fetch: typeof globalThis.fetch, preview: string | null): Promise<ComposerLayout | null> {
	// Reflect.get, not `services.layoutService`: Rollup turns a property read on an imported
	// namespace into a named import, which a connector without the service fails at load — the
	// very version skew this guard is for. Passing the namespace whole keeps it an object.
	const Layouts = Reflect.get(services as object, 'LayoutService') as LayoutHook['LayoutService']
	if (typeof Layouts !== 'function') return null
	try {
		const layout = await new Layouts(fetch).getHomeLayout(preview ? { preview } : {})
		// A preview keeps even an empty page: the theme editor is showing the draft, and a page with
		// every section hidden is a draft too, not the built-in page.
		// Its grids' products go into the page's data as cards (card-product.ts), not whole.
		return layout?.sections?.length || (preview && layout?.preview) ? slimLayout(layout) : null
	} catch {
		return null
	}
}

/**
 * The core home load asks the CMS for a page named "home", which few stores write. GoCommerce
 * answers 404, and the core logs that as an error on every visit. Where the connector can fetch the
 * home banners on their own, the page is asked for only when the store's page list names it.
 */
async function homePage(event: Parameters<PageServerLoad>[0]) {
	const { cmsPages } = (await event.parent()) as { cmsPages?: string[] }
	const pageService = new PageService(event.fetch)
	const banners = Reflect.get(pageService as object, 'homeBanners') as (() => Promise<object | null>) | undefined
	if (typeof banners !== 'function' || cmsPages?.includes('home')) return wwwLoad(event)
	return { page: (await banners.call(pageService).catch(() => null)) ?? {} }
}

// HomepageModule fetches the featured products in a `$effect` and the featured categories in an
// `onMount` — neither runs on the server. The homepage is the highest-authority page on the site
// and the entry point for every crawl, and it was server-rendering no product links, no category
// links and an empty ItemList: a crawler that does not execute JS saw an empty storefront.
// Fetching them here puts them in the SSR HTML. The module keeps owning the load-more accumulator
// and everything else it does on the client.
//
// Failures degrade to an empty list rather than taking the homepage down with them — the page
// already renders empty/loading states for both, and the theme sections around them are static.
//
// A server load, not a universal one: a universal load ran again in the browser while the page
// hydrated and fetched every list a second time (the server reaches the engine at its own address,
// the browser through /backend, so SvelteKit's inlined responses never matched). That doubled the
// home page's requests and held the main thread for half a second on a mid-range phone. Client-side
// navigation back home still loads fresh data, through __data.json. Each service gets event.fetch
// so a members-only store's signed-in prices (D449) survive the move to the server.
export const load: PageServerLoad = async (event) => {
	// The theme editor re-reads the draft after each save: its product grids are resolved here.
	event.depends(LAYOUT_DEPENDENCY)

	// The lists and the composed layout need nothing from the layouts above or from the banners, so
	// they go out first, alongside the parent loads, instead of waiting behind them and behind the
	// banner request: that was one to three engine round trips added to every home page's first byte.
	//
	// GoCommerce's featured shelf is a collection, with the newest products after a 404: both are asked
	// for at once (missing-shelves.ts). 24 is that connector's own page size, spelled out so the two
	// ask for the same page.
	const products = new ProductService(event.fetch)
	const featured = (
		connectorName === 'gocommerce'
			? featuredAlongsideNewest(products as never, { page: 1, sort: '-createdAt', limit: 24 })
			: products.listFeaturedProducts({ page: 1, sort: '-createdAt' })
	) as Promise<{ data?: unknown[] } | undefined>
	const lists = Promise.all([
		featured
			// Cards, not whole products: the shelf is serialized into the HTML (card-product.ts).
			.then((r: { data?: unknown[] } | undefined) => cardProducts(r?.data ?? []))
			.catch(() => []),
		new CategoryService(event.fetch)
			.fetchFeaturedCategories({ limit: 18 })
			.then((r: { data?: unknown[] } | undefined) => r?.data ?? [])
			.catch(() => []),
		// The editor's key, else a theme preview the panel opened in its own tab (theme-preview.ts).
		homeLayout(event.fetch, event.url.searchParams.get('preview') || themePreviewFrom(event.cookies))
	])
	const base = await homePage(event)

	// The banner slides take the shape of their first picture, wide and phone, so a banner with words
	// on it shows whole; the box is the right size before the picture arrives.
	const banners = (base as { page?: { desktopBanners?: { url?: string }[]; mobileBanners?: { url?: string }[] } }).page
	const wideUrl = banners?.desktopBanners?.find((b) => b?.url)?.url
	const phoneUrl = banners?.mobileBanners?.[0]?.url || wideUrl

	const [[featuredProducts, featuredCategories, layout], wideShape, phoneShape] = await Promise.all([
		lists,
		imageShape(wideUrl, event.fetch),
		phoneUrl === wideUrl ? '' : imageShape(phoneUrl, event.fetch)
	])
	const bannerShape = { wide: wideShape, phone: phoneShape || wideShape }

	// The panel's theme editor frames this page with ?editor=<its origin> (D126). Only a preview the
	// engine accepted turns that on: the page may then be framed by that one origin, and listens to
	// it. Without a valid key the parameter does nothing.
	const editor = allowEditorFrame(event, layout, event.url.searchParams.get('editor'))

	return { ...base, featuredProducts, featuredCategories, layout, bannerShape, editorOrigin: editor }
}
