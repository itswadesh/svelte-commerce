import { describe, expect, it } from 'vitest'
import { isSameOrigin, refuseCrossSite, sameOriginActions } from '$lib/server/same-origin'

// Behind Traefik the storefront hears http on an internal address; the Host (and X-Forwarded-Host)
// is what the shopper asked for.
const post = (headers: Record<string, string>, url = 'http://storefront:3000/warranty') => new Request(url, { method: 'POST', headers })

describe('isSameOrigin', () => {
	it("accepts a post from the store's own page, whatever scheme the server heard", () => {
		expect(isSameOrigin(post({ origin: 'https://acme.shopnx.in', host: 'acme.shopnx.in' }))).toBe(true)
		expect(isSameOrigin(post({ origin: 'https://acme.shopnx.in', 'x-forwarded-host': 'acme.shopnx.in', host: 'storefront:3000' }))).toBe(true)
		expect(isSameOrigin(post({ origin: 'https://Shop.Example.com', host: 'shop.example.com' }))).toBe(true)
	})

	it("refuses one from another site, another store's subdomain, or a sandboxed frame", () => {
		expect(isSameOrigin(post({ origin: 'https://evil.example', host: 'acme.shopnx.in' }))).toBe(false)
		expect(isSameOrigin(post({ origin: 'https://other.shopnx.in', 'x-forwarded-host': 'acme.shopnx.in' }))).toBe(false)
		expect(isSameOrigin(post({ origin: 'null', host: 'acme.shopnx.in' }))).toBe(false)
	})

	it('lets through a request no browser page sent (no Origin)', () => {
		expect(isSameOrigin(post({ host: 'acme.shopnx.in' }))).toBe(true)
	})
})

describe('the guards', () => {
	it('throws 403 for a cross-site write', () => {
		expect(() => refuseCrossSite(post({ origin: 'https://evil.example', host: 'acme.shopnx.in' }))).toThrow(expect.objectContaining({ status: 403 }))
	})

	it('wraps every form action', async () => {
		const actions = sameOriginActions({ find: async (_e: { request: Request }) => 'found', register: async (_e: { request: Request }) => 'registered' })
		expect(await actions.find({ request: post({ origin: 'https://acme.shopnx.in', host: 'acme.shopnx.in' }) })).toBe('found')
		expect(() => actions.register({ request: post({ origin: 'https://evil.example', host: 'acme.shopnx.in' }) })).toThrow(expect.objectContaining({ status: 403 }))
	})
})
