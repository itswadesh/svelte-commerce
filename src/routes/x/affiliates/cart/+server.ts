import { json, type RequestHandler } from '@sveltejs/kit'
import { attachRef, engineFor, storeWindow } from '$lib/server/affiliate'

// Checkout names the creator whose link the shopper last followed against their cart (D431). The
// creator comes from this site's own cookie, never from the page; the engine checks it again.
export const POST: RequestHandler = async ({ request, cookies, url, fetch }) => {
	const body = (await request.json().catch(() => null)) as { cart?: unknown } | null
	const cart = typeof body?.cart === 'string' ? body.cart.slice(0, 200) : ''
	const attached = await attachRef(cookies, cart, engineFor(url.hostname, fetch), await storeWindow())
	return json({ attached })
}
