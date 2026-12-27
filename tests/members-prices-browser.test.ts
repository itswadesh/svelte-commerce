import { afterEach, describe, expect, it } from 'vitest'
import * as connector from '@misiki/gocommerce-connector/services'
import * as connectorRoot from '@misiki/gocommerce-connector'
import { carryMembersPrices } from '$lib/core/utils/session-cookie'

// GoCommerce D449 in the browser: a signed-in shopper's Add to bag in a shop that hides prices from
// guests must carry their session, or the engine refuses it as a guest's (All In One Store, 14 Dec).
const membersShop = { plugins: { pricesForMembers: { active: true } } }

async function addToBagHeaders(): Promise<Record<string, string>> {
	let sent: Record<string, string> = {}
	const fetchFn = async (_url: unknown, init?: { headers?: Record<string, string> }) => {
		sent = init?.headers ?? {}
		return new Response(JSON.stringify({ data: { id: 'c1', line_items: [] } }), { headers: { 'Content-Type': 'application/json' } })
	}
	connector.BaseService.setCredentials({ apiUrl: 'http://engine.test' })
	await new connector.CartService(fetchFn as typeof fetch).addToCart({ cartId: 'c1', variantId: '7', qty: 1 }).catch(() => {})
	return sent
}

afterEach(() => {
	localStorage.clear()
	carryMembersPrices(connector, null)
})

describe('a signed-in shopper of a shop that hides its prices', () => {
	it('adds to the bag with their session once the store record is passed on', async () => {
		localStorage.setItem('gocommerce_token', 'shopper-token')
		carryMembersPrices(connector, membersShop)
		expect((await addToBagHeaders()).Authorization).toBe('Bearer shopper-token')
	})

	it('sends no session to a store open to all', async () => {
		localStorage.setItem('gocommerce_token', 'shopper-token')
		carryMembersPrices(connector, { plugins: { pricesForMembers: { active: false } } })
		expect((await addToBagHeaders()).Authorization).toBeUndefined()
	})

	// The connector learned it in 0.122.0; until the storefront installs that, there is nothing to ask.
	it.skipIf(!('SESSION_HEADER' in connectorRoot))("asks this server's proxy to attach the session it keeps, when the page holds no token", async () => {
		document.cookie = `me=${encodeURIComponent(JSON.stringify({ userId: '9', role: 'USER' }))}; path=/`
		carryMembersPrices(connector, membersShop)
		try {
			const sent = await addToBagHeaders()
			expect(sent['X-Session-Cookie']).toBe('1')
			expect(sent.Authorization).toBeUndefined()
		} finally {
			document.cookie = 'me=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'
		}
	})

	it('leaves a connector without the hook alone', () => {
		expect(() => carryMembersPrices({}, membersShop)).not.toThrow()
	})
})
