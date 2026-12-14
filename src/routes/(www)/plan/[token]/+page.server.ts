import { error } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { pluginOn } from '$lib/server/store-plugins'

// Only while the store has Delivery plans switched on (GoCommerce D579). The link is the only key to
// a shopper's plan, so the page is kept out of caches and search.
export const load: PageServerLoad = async ({ setHeaders }) => {
	if (!(await pluginOn('delivery-plans'))) error(404, 'Not found')
	setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' })
}
