import { redirect } from '@sveltejs/kit'
import type { LayoutServerLoad } from './$types'
import { isCheckoutStep, isOpenPage, signInFirst, signInScreen } from '$lib/sign-in-first'
import { hasSession, pluginOn, shopAssistantOn, storeSwitches } from '$lib/server/store-plugins'

// Account surfaces that live in (www) instead of (my), so they never got the
// (my) group's session guard. Same redirect shape the core (my) layout uses.
const AUTHENTICATED_PATHS = ['/messages', '/profile']

export const load: LayoutServerLoad = async ({ cookies, setHeaders, url }) => {
	if (AUTHENTICATED_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`)) && !cookies.get('connect.sid')) {
		const searchParams = new URLSearchParams()
		searchParams.set('show_auth', 'true')
		searchParams.set('login', 'true')
		searchParams.set('redirect', `${url.pathname}?${url.searchParams.toString()}`)
		redirect(307, `/?${searchParams.toString()}`)
	}

	// The store's switches, read only for a visitor with no session: nothing below concerns anyone
	// signed in. Both gates sit here rather than on the pages, so SSR and client navigation both take them.
	const switches = hasSession(cookies) ? null : await storeSwitches()

	// A shop only signed-in customers may browse (GoCommerce D341): every page but signing in and the
	// policy, contact and content pages is the sign-in screen, which nothing should index.
	if (switches?.signInToShop?.active === true && !isOpenPage(url.pathname)) {
		setHeaders({ 'X-Robots-Tag': 'noindex' })
		redirect(303, signInScreen(url))
	}

	// A store with guest checkout off (GoCommerce D340) refuses a guest's order, so a guest is asked to
	// sign in at the bag, before the address step, and comes back here after.
	if (isCheckoutStep(url.pathname) && switches?.isGuestCheckout?.active === false) {
		redirect(303, signInFirst(url.pathname + url.search))
	}

	// /order-tracking opens an order from `?order=&key=` (the order emails' link), and /cart/<token> a
	// reminder's basket; the first prints the customer's
	// address and phone. Until that becomes a cookie/POST exchange, at least keep
	// the credential-bearing URL out of search indexes and outbound Referer headers.
	if (url.pathname === '/order-tracking' || url.pathname.startsWith('/cart/')) {
		setHeaders({
			'X-Robots-Tag': 'noindex, nofollow',
			'Referrer-Policy': 'no-referrer'
		})
	}

	// A draft opened through a preview key — the home page, or a product or collection page drawn in
	// its template's draft (D128): never stored by a cache, never indexed.
	const arranged = url.pathname === '/' || url.pathname.startsWith('/products/') || url.pathname.startsWith('/collections/')
	if (arranged && url.searchParams.has('preview')) {
		setHeaders({
			'Cache-Control': 'no-store',
			'X-Robots-Tag': 'noindex, nofollow'
		})
	}

	const [shopAssistant, bagDrawer] = await Promise.all([shopAssistantOn(), pluginOn('bag-drawer')])
	return { shopAssistant, bagDrawer }
}
