import { error } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { pluginOn } from '$lib/server/store-plugins'

// Only while the jeweller has switched the old-gold form on (GoCommerce D575).
export const load: PageServerLoad = async () => {
	if (!(await pluginOn('old-gold'))) error(404, 'Not found')
}
