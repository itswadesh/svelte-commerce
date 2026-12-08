import type { PageServerLoad } from './$types'
import { pluginOn } from '$lib/server/store-plugins'

// The Warranties tile shows only while the store takes registrations (GoCommerce D462).
export const load: PageServerLoad = async () => ({ warranty: await pluginOn('warranty') })
