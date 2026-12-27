import { beforeEach, describe, expect, it } from 'vitest'
import { cachedPage, forgetPages, pageKey } from '$lib/server/html-cache'

const req = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers: { accept: 'text/html', ...headers } })
const page = (body: string, headers: Record<string, string> = {}, status = 200) =>
	new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } })

// A renderer that names which call drew the page, so a test can see whether it was asked.
function renderer(headers: Record<string, string> = {}) {
	let calls = 0
	const render = async () => page(`page ${++calls}`, headers)
	return { render, calls: () => calls }
}

describe('the page cache', () => {
	beforeEach(() => forgetPages())

	it('hands the same visitor-free page to the next visitor of that store', async () => {
		const r = renderer()
		const first = await cachedPage(req('https://a.shopnx.in/products/ring'), r.render, 1000)
		const second = await cachedPage(req('https://a.shopnx.in/products/ring', { cookie: '_ga=1' }), r.render, 2000)
		expect(await first.text()).toBe('page 1')
		expect(await second.text()).toBe('page 1')
		expect(second.headers.get('x-page-cache')).toBe('hit')
		expect(r.calls()).toBe(1)
	})

	it('never answers one store with another store’s page', async () => {
		const r = renderer()
		await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
		const other = await cachedPage(req('https://b.shopnx.in/'), r.render, 1000)
		const forged = await cachedPage(req('https://a.shopnx.in/', { cookie: 'litekart_store_id=b-store' }), r.render, 1000)
		expect(await other.text()).toBe('page 2')
		expect(await forged.text()).toBe('page 3')
		expect(pageKey(req('https://a.shopnx.in/', { host: 'b.shopnx.in' }))).toContain('b.shopnx.in')
	})

	it('renders afresh for a signed-in shopper, and keeps nothing of theirs', async () => {
		const r = renderer()
		await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
		const signedIn = await cachedPage(req('https://a.shopnx.in/', { cookie: 'connect.sid=tok; _ga=1' }), r.render, 1000)
		expect(await signedIn.text()).toBe('page 2')
		expect(signedIn.headers.get('x-page-cache')).toBeNull()
		forgetPages()
		const own = renderer()
		await cachedPage(req('https://a.shopnx.in/', { cookie: 'connect.sid=tok' }), own.render, 1000)
		expect(await (await cachedPage(req('https://a.shopnx.in/'), own.render, 1000)).text()).toBe('page 2')
		expect(pageKey(req('https://a.shopnx.in/', { authorization: 'Bearer x' }))).toBeNull()
		expect(pageKey(req('https://a.shopnx.in/', { cookie: 'cart=1' }))).toBeNull()
	})

	it('keeps no page that sets a cookie, is private, a preview or kept out of search', async () => {
		for (const headers of [
			{ 'set-cookie': 'ref=x; Path=/' },
			{ 'cache-control': 'no-store' },
			{ 'cache-control': 'private, max-age=0' },
			{ 'content-security-policy': 'frame-ancestors https://admin.shopnx.in' },
			{ 'x-robots-tag': 'noindex' }
		] as Record<string, string>[]) {
			forgetPages()
			const r = renderer(headers)
			await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
			await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
			expect(r.calls(), JSON.stringify(headers)).toBe(2)
		}
	})

	it('gives every copy of a kept page a nonce of its own', async () => {
		const policy = "script-src 'self' 'strict-dynamic' 'nonce-K33p+/x='"
		const body = '<script nonce="K33p+/x=">boot()</script><link nonce="K33p+/x=" rel="preload">'
		const render = () => new Response(body, { headers: { 'content-type': 'text/html', 'content-security-policy-report-only': policy } })
		let calls = 0
		const counted = () => (calls++, render())
		const first = await cachedPage(req('https://a.shopnx.in/'), counted, 1000)
		expect(await first.text()).toBe(body)
		const seen = new Set<string>()
		for (let i = 0; i < 3; i++) {
			const hit = await cachedPage(req('https://a.shopnx.in/'), counted, 1000)
			const nonce = /'nonce-([^']+)'/.exec(hit.headers.get('content-security-policy-report-only') ?? '')?.[1] ?? ''
			expect(nonce).not.toBe('K33p+/x=')
			expect(await hit.text()).toBe(`<script nonce="${nonce}">boot()</script><link nonce="${nonce}" rel="preload">`)
			seen.add(nonce)
		}
		expect(calls).toBe(1)
		expect(seen.size).toBe(3)
	})

	it('keeps no page whose nonce it cannot find in the page', async () => {
		const r = renderer({ 'content-security-policy-report-only': "script-src 'nonce-elsewhere'" })
		await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
		await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
		expect(r.calls()).toBe(2)
	})

	it('keeps a page that only sets the store cookie, without the cookie', async () => {
		const r = renderer({ 'set-cookie': 'litekart_store_id=s1; Path=/; HttpOnly' })
		const miss = await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
		expect(miss.headers.getSetCookie()).toHaveLength(1)
		const hit = await cachedPage(req('https://a.shopnx.in/'), r.render, 1000)
		expect(hit.headers.getSetCookie()).toHaveLength(0)
		expect(r.calls()).toBe(1)
	})

	it('only keeps the public page shapes, and lets a copy go after 30 seconds', async () => {
		for (const path of ['/order-tracking?order=1&key=k', '/cart/abc', '/checkout/address', '/profile', '/backend/api/x', '/?preview=k', '/?ref=me', '/products/x?utm=1', '/products/x/__data.json']) {
			expect(pageKey(req('https://a.shopnx.in' + path)), path).toBeNull()
		}
		expect(pageKey(new Request('https://a.shopnx.in/', { method: 'POST', headers: { accept: 'text/html' } }))).toBeNull()
		const r = renderer()
		await cachedPage(req('https://a.shopnx.in/collections/rings'), r.render, 1000)
		await cachedPage(req('https://a.shopnx.in/collections/rings'), r.render, 30_999)
		expect(r.calls()).toBe(1)
		await cachedPage(req('https://a.shopnx.in/collections/rings'), r.render, 31_000)
		expect(r.calls()).toBe(2)
	})

	it('keeps no error page', async () => {
		let calls = 0
		const render = async () => page('missing', {}, ++calls && 404)
		await cachedPage(req('https://a.shopnx.in/products/gone'), render, 1000)
		await cachedPage(req('https://a.shopnx.in/products/gone'), render, 1000)
		expect(calls).toBe(2)
	})
})
