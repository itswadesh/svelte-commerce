import { collectionService, productService } from '$lib/core/services/index.js'
import { themeOptions } from '$lib/composer/theme-options'
import type { PageLoad } from './$types'

// ponytail: the first eight top-level categories get a row; a store with more has the tiles above.
const ROWS = 8
const PER_ROW = 4
// Featured, popular and latest: two rows of four on a computer, four of two on a phone.
const PER_SHELF = 8

/**
 * The first products of the collection the store picked, by its id (GoCommerce D555). The engine
 * opens a collection by slug, so its slug is found in the list first. Empty when none was picked,
 * when it is gone or empty, or on any failure: the section is then left out.
 */
async function shelf(id: string): Promise<{ slug: string; products: any[] }> {
	const none = { slug: '', products: [] }
	if (!id) return none
	try {
		// ponytail: the first hundred collections; one past them shows nothing. An engine lookup by id if a store has more.
		const list = await collectionService.list({ page: 1, limit: 100 })
		const slug = (list?.data ?? []).find((c: { id?: string }) => c?.id === id)?.slug
		if (!slug) return none
		const res = await collectionService.getOne(slug, { page: 1, limit: PER_SHELF })
		return { slug, products: (res?.products ?? []).slice(0, PER_SHELF) }
	} catch {
		return none
	}
}

/**
 * A row of each top-level category's first products under the tiles, so a shopper can buy from
 * this page instead of opening every category to see what is in it. A category whose products
 * cannot be fetched, or that has none, gets no row. Then, on a Pro store that chose them (the engine
 * sends these settings to no other), featured, popular and latest products.
 */
export const load: PageLoad = async ({ data, parent }) => {
	const { themeSettings } = (await parent()) as { themeSettings?: Record<string, unknown> }
	const options = themeOptions(themeSettings)
	// Off unless the store turns it on (GoCommerce D538): a store asked for pictures and names only,
	// with products after a category is chosen. Off fetches nothing.
	const categories = ((data as any)?.categories ?? []) as { slug?: string; name?: string }[]
	const rowsLoad = options.categories_show_products
		? Promise.all(
				categories
					.filter((c) => c?.slug)
					.slice(0, ROWS)
					.map(async (c) => {
						const res = await productService.list({ page: 1, limit: PER_ROW, categories: c.slug } as any).catch(() => null)
						return { slug: c.slug!, name: c.name ?? '', count: Number(res?.count) || 0, products: (res?.data ?? []).slice(0, PER_ROW) }
					})
			)
		: Promise.resolve([])
	const [rows, featured, popular, latest] = await Promise.all([
		rowsLoad,
		shelf(options.categories_featured),
		shelf(options.categories_popular_products),
		options.categories_latest
			? productService
					.list({ page: 1, limit: PER_SHELF, sort: '-updatedAt' } as any)
					.then((r: { data?: any[] } | undefined) => (r?.data ?? []).slice(0, PER_SHELF))
					.catch(() => [])
			: []
	])
	return { ...data, rows: rows.filter((r) => r.products.length), featured, popular, latest }
}
