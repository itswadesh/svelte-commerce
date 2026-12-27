import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('kitcommerce.config', () => ({
	services: { pluginsService: { list: async () => ({ data: [{ key: 'affiliates', settings: { window_days: 30 } }] }) } }
}))
vi.mock('$lib/server/gocommerce', () => ({ gocommerceEngineInside: () => 'http://engine:8080', gocommerceStore: () => 'my-shop' }))

import { REF_COOKIE, refCookieValue } from '../src/lib/affiliate'
import { captureRef } from '../src/lib/server/affiliate'
import { load as myWarranty } from '../src/routes/(my)/my/warranty/+page.server'
import { load as creator } from '../src/routes/(www)/creator/[token]/+page.server'
import { POST as cartRef } from '../src/routes/x/affiliates/cart/+server'

// Every call the storefront makes to the engine on a shopper's behalf says who the shopper is, so
// the engine's per-address limits count the shopper and not this server.
const SHOPPER = '198.51.100.7'
const getClientAddress = () => SHOPPER

function spy(data: unknown = {}) {
	return vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ data }), { headers: { 'content-type': 'application/json' } }))
}
const forwarded = (f: ReturnType<typeof spy>) => new Headers(f.mock.calls[0]?.[1]?.headers).get('x-forwarded-for')

afterEach(() => vi.unstubAllGlobals())

describe('engine callers send the shopper address', () => {
	it('the click a creator link brings', async () => {
		const f = spy()
		vi.stubGlobal('fetch', f)
		const cookies = { set: vi.fn(), get: () => undefined }
		await captureRef({ url: new URL('https://shop.test/?ref=priya'), cookies, getClientAddress, request: new Request('https://shop.test/') } as never)
		await vi.waitFor(() => expect(f).toHaveBeenCalled())
		expect(f.mock.calls[0][0]).toBe('http://engine:8080/x/affiliates/clicks')
		expect(forwarded(f)).toBe(SHOPPER)
	})

	it('My warranty', async () => {
		const f = spy({ registrations: [] })
		await myWarranty({ cookies: { get: () => 'token' }, url: new URL('https://shop.test/my/warranty'), fetch: f, getClientAddress, request: new Request('https://shop.test/my/warranty') } as never)
		expect(forwarded(f)).toBe(SHOPPER)
	})

	it("a creator's dashboard", async () => {
		const f = spy({ clicks: 0 })
		await Promise.resolve(creator({ params: { token: 't' }, url: new URL('https://shop.test/creator/t'), fetch: f, getClientAddress, request: new Request('https://shop.test/creator/t') } as never)).catch(() => undefined)
		expect(f).toHaveBeenCalled()
		expect(forwarded(f)).toBe(SHOPPER)
	})

	it('naming the creator against a cart', async () => {
		const f = spy({ attached: true })
		const request = new Request('https://shop.test/x/affiliates/cart', { method: 'POST', body: JSON.stringify({ cart: 'c1' }) })
		const cookies = { get: (name: string) => (name === REF_COOKIE ? refCookieValue('priya', new Date()) : undefined) }
		await cartRef({ request, cookies, url: new URL('https://shop.test/x/affiliates/cart'), fetch: f, getClientAddress } as never)
		expect(f.mock.calls[0][0]).toBe('http://engine:8080/x/affiliates/carts')
		expect(forwarded(f)).toBe(SHOPPER)
	})
})
