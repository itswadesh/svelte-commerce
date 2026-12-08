import { error } from '@sveltejs/kit'
import type { PageLoad } from './$types'

/** The quick-order page exists only while the store has "Order again and quick order" on (GoCommerce D484). */
export const load: PageLoad = async ({ parent }) => {
	const { store } = (await parent()) as { store?: { plugins?: { quickOrder?: { active?: boolean } } } }
	if (!store?.plugins?.quickOrder?.active) error(404, 'Not found')
	return {}
}
