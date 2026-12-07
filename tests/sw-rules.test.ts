import { describe, expect, it } from 'vitest'
import { OFFLINE_PAGE, swRoute } from '$lib/pwa/sw-rules'

const origin = 'https://demo.example.com'
const asset = '/_app/immutable/entry/start.abc123.js'
const precached = new Set([asset, OFFLINE_PAGE])

const req = (path: string, init: { method?: string; mode?: string; auth?: boolean } = {}) => ({
	method: init.method ?? 'GET',
	mode: init.mode ?? 'cors',
	url: path.startsWith('http') ? path : origin + path,
	headers: new Headers(init.auth ? { authorization: 'Bearer x' } : {})
})

describe('swRoute', () => {
	it('serves only what the worker precached from the cache', () => {
		expect(swRoute(req(asset), origin, precached)).toBe('asset')
		expect(swRoute(req(OFFLINE_PAGE), origin, precached)).toBe('asset')
	})

	it('sends every page load to the network (offline page only on failure), the bag and checkout included', () => {
		for (const path of ['/', '/products/ring', '/cart', '/checkout/address', '/my/orders', '/auth/login'])
			expect(swRoute(req(path, { mode: 'navigate' }), origin, precached)).toBe('page')
	})

	it('never touches the API, the bag, account data, writes, credentials or another host', () => {
		const passes = [
			req('/backend/api/cart'),
			req('/api/store'),
			req('/cart/__data.json'),
			req('/my/orders/__data.json'),
			req('/manifest.webmanifest'),
			req('/_app/version.json'),
			req(asset, { method: 'POST' }),
			req(asset, { auth: true }),
			req(`${asset}?v=2`),
			req(`https://other-store.example.com${asset}`),
			req('https://other-store.example.com/', { mode: 'navigate' }),
			req('/cart', { mode: 'navigate', method: 'POST' })
		]
		for (const r of passes) expect(swRoute(r, origin, precached), `${r.method} ${r.url}`).toBe('pass')
	})
})
