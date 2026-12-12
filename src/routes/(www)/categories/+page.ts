import { productService } from '$lib/core/services/index.js'
import { themeOptions } from '$lib/composer/theme-options'
import type { PageLoad } from './$types'

// ponytail: the first eight top-level categories get a row; a store with more has the tiles above.
const ROWS = 8
const PER_ROW = 4

/**
 * A row of each top-level category's first products under the tiles, so a shopper can buy from
 * this page instead of opening every category to see what is in it. A category whose products
 * cannot be fetched, or that has none, gets no row.
 */
export const load: PageLoad = async ({ data, parent }) => {
	// Off unless the store turns it on (GoCommerce D538): a store asked for pictures and names only,
	// with products after a category is chosen. Off fetches nothing.
	const { themeSettings } = (await parent()) as { themeSettings?: Record<string, unknown> }
	if (!themeOptions(themeSettings).categories_show_products) return { ...data, rows: [] }
	const categories = ((data as any)?.categories ?? []) as { slug?: string; name?: string }[]
	const rows = await Promise.all(
		categories
			.filter((c) => c?.slug)
			.slice(0, ROWS)
			.map(async (c) => {
				const res = await productService.list({ page: 1, limit: PER_ROW, categories: c.slug } as any).catch(() => null)
				return { slug: c.slug!, name: c.name ?? '', count: Number(res?.count) || 0, products: (res?.data ?? []).slice(0, PER_ROW) }
			})
	)
	return { ...data, rows: rows.filter((r) => r.products.length) }
}
