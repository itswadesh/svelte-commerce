import { json, type RequestHandler } from '@sveltejs/kit'
import { attachRef, engineFor, storeWindow } from '$lib/server/affiliate'
import { clientAddress } from '$lib/server/api-proxy'
import { refuseCrossSite } from '$lib/server/same-origin'

// Checkout names the creator whose link the shopper last followed against their cart (D432). The
// creator comes from this site's own cookie, never from the page; the engine checks it again.
export const POST: RequestHandler = async (event) => {
	const { request, cookies, url, fetch } = event
	refuseCrossSite(request)
	const body = (await request.json().catch(() => null)) as { cart?: unknown } | null
	const cart = typeof body?.cart === 'string' ? body.cart.slice(0, 200) : ''
	const attached = await attachRef(cookies, cart, engineFor(url.hostname, fetch, clientAddress(event)), await storeWindow())
	return json({ attached })
}
