import { sameOriginActions } from '$lib/server/same-origin'
import { error, fail } from '@sveltejs/kit'
import type { Actions, PageServerLoad } from './$types'
import { engineFor } from '$lib/server/affiliate'
import { clientAddress } from '$lib/server/api-proxy'
import { gocommerceEngineInside, gocommerceStore } from '$lib/server/gocommerce'
import { engineMessage, registrationBody, warrantySettings } from '$lib/server/warranty'

type Product = { id: number; title: string }

export const load: PageServerLoad = async () => {
	const settings = await warrantySettings()
	if (!settings) error(404, 'Not found')
	return { allowSerial: settings.allowSerial }
}

export const actions = sameOriginActions<Actions>({
	// Step one: the products the shopper can register, from their order or, for a product bought
	// elsewhere, a search of the shop's range.
	find: async (event) => {
		const { request, url, fetch } = event
		const form = await request.formData()
		const mode = form.get('mode') === 'serial' ? 'serial' : 'order'
		const order = String(form.get('order_number') ?? '').trim()
		const contact = String(form.get('contact') ?? '').trim()
		const q = String(form.get('q') ?? '').trim()
		const values = { mode, order_number: order, contact, q, serial_number: String(form.get('serial_number') ?? '').trim() }
		if (mode === 'order' && (!order || !contact))
			return fail(400, { values, error: 'Give your order number and the email or phone you ordered with.' })
		if (mode === 'serial' && (!values.serial_number || q.length < 2))
			return fail(400, { values, error: 'Give the serial number and at least two letters of the product name.' })
		const engine = engineFor(url.hostname, fetch, clientAddress(event))
		const params = mode === 'order' ? new URLSearchParams({ order, contact }) : new URLSearchParams({ q })
		const res = engine ? await engine(`/x/warranty/products?${params}`).catch(() => null) : null
		if (!res?.ok) return fail(res?.status === 404 ? 404 : 400, { values, error: await engineMessage(res) })
		const d = (await res.json())?.data as { products: Product[]; purchased_on?: string }
		if (!d?.products?.length)
			return fail(404, { values, error: mode === 'order' ? 'That order has no products to register.' : 'No product matches that name.' })
		return { values, products: d.products, purchased_on: d.purchased_on ?? '' }
	},

	// Step two: the registration itself, invoice and all, passed on as it came.
	register: async (event) => {
		const { request, url, fetch } = event
		const form = await request.formData()
		const engine = gocommerceEngineInside()
		if (!engine) return fail(503, { registerError: 'Warranty registration is not available on this shop.' })
		const headers = new Headers({ accept: 'application/json' })
		const store = gocommerceStore(url.hostname)
		if (store) headers.set('x-store', store)
		// The shopper's address, so the engine's per-address limit is theirs and not this server's.
		const client = clientAddress(event)
		if (client) headers.set('x-forwarded-for', client)
		const res = await fetch(`${engine.replace(/\/+$/, '')}/x/warranty/registrations`, {
			method: 'POST',
			headers,
			body: registrationBody(form),
			// An invoice of a few megabytes on a slow line takes longer than a page does.
			signal: AbortSignal.timeout(30_000)
		}).catch(() => null)
		if (!res?.ok) return fail(res?.status ?? 503, { registerError: await engineMessage(res) })
		const d = (await res.json())?.data as { product: string }
		return { registered: d?.product ?? 'your product' }
	}
})
