import { redirect } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
import { liveSession, storeSwitches } from '$lib/server/store-plugins'

// The screen a shop only signed-in customers may browse shows in place of its pages (GoCommerce
// D341). Somebody signed in, or a store that is open to all, has nothing to do here and goes on to
// where they were headed. Only an address on this site is followed. "Signed in" is the same engine
// check the (www) gate makes, so a cookie the gate turns away is never sent back to it from here.
export const load: PageServerLoad = async ({ cookies, url, setHeaders }) => {
	const to = url.searchParams.get('redirect') ?? ''
	// Never back to this screen: that would send a signed-in shopper round in a circle.
	const next = to.startsWith('/') && !to.startsWith('//') && !/^\/sign-in(?:[/?#]|$)/.test(to) ? to : '/'
	if ((await storeSwitches()).signInToShop?.active !== true || (await liveSession(cookies))) redirect(303, next)
	setHeaders({ 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' })
	return { next }
}
