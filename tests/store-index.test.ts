import { describe, expect, it } from 'vitest'
import { siteOrigin } from '$lib/components/seo/schema'
import { withNoindex } from '$lib/server/security-headers'

// GoCommerce D535: a store is indexed at its one address, and not while it has nothing on sale.
describe('siteOrigin', () => {
	const here = new URL('https://acme.shopnx.in/products/tee?page=2')
	it("takes the store's own address over the one the request came in at", () => {
		expect(siteOrigin({ storefrontUrl: 'https://acme.example.com' }, here)).toBe('https://acme.example.com')
	})
	it('keeps the request origin when the engine names none', () => {
		expect(siteOrigin({}, here)).toBe('https://acme.shopnx.in')
		expect(siteOrigin(undefined, here)).toBe('https://acme.shopnx.in')
	})
	it('never takes anything but an http(s) origin', () => {
		expect(siteOrigin({ storefrontUrl: 'javascript:alert(1)' }, here)).toBe('https://acme.shopnx.in')
		expect(siteOrigin({ storefrontUrl: 'not a url' }, here)).toBe('https://acme.shopnx.in')
	})
})

describe('withNoindex', () => {
	it('marks a page noindex, links still followed', () => {
		expect(withNoindex(new Response('x')).headers.get('x-robots-tag')).toBe('noindex, follow')
	})
	it("keeps a route's own stronger rule", () => {
		const own = new Response('x', { headers: { 'x-robots-tag': 'noindex, nofollow' } })
		expect(withNoindex(own).headers.get('x-robots-tag')).toBe('noindex, nofollow')
	})
})
