import { takesSellerApplications } from '$lib/utils/sellers'
import { error } from '@sveltejs/kit'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ parent }) => {
	// Seller applications belong to the marketplace plugin; a single-brand store has no such page.
	const { store } = await parent()
	if (!takesSellerApplications(store)) error(404, 'Page not found')
	return {}
}
