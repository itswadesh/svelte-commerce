import { describe, expect, it, vi } from 'vitest'

vi.mock('kitcommerce.config', () => ({ services: {} }))
vi.mock('$lib/server/gocommerce', () => ({ gocommerceEngineInside: () => 'http://engine:8080/', gocommerceStore: () => 'my-shop' }))

import { engineFor } from '../src/lib/server/affiliate'

// The storefront's own calls to the engine (warranty, delivery answers) carry the shopper's
// address, so the engine's per-address limits count the shopper and not this server.
describe('engineFor', () => {
	it('sends the shopper address as X-Forwarded-For', async () => {
		const fetchFn = vi.fn(async () => new Response('{}'))
		await engineFor('shop.example', fetchFn as unknown as typeof fetch, '198.51.100.7')!('/x/warranty/products')
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
		const headers = new Headers(init.headers)
		expect(url).toBe('http://engine:8080/x/warranty/products')
		expect(headers.get('x-forwarded-for')).toBe('198.51.100.7')
		expect(headers.get('x-store')).toBe('my-shop')
	})

	it('sends none when there is no shopper address', async () => {
		const fetchFn = vi.fn(async () => new Response('{}'))
		await engineFor('shop.example', fetchFn as unknown as typeof fetch)!('/x/delivery-issues/answers/t', { method: 'POST', body: '{}' })
		const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
		expect(new Headers(init.headers).has('x-forwarded-for')).toBe(false)
	})
})
