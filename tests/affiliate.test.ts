import { describe, expect, it, vi } from 'vitest'

vi.mock('kitcommerce.config', () => ({ services: {} }))
vi.mock('$lib/server/gocommerce', () => ({ gocommerceEngineInside: () => undefined, gocommerceStore: () => undefined }))

import { REF_COOKIE, affiliateWindow, fromMinor, readRef, refCookieValue, refFromUrl } from '../src/lib/affiliate'
import { attachRef, captureRef } from '../src/lib/server/affiliate'

const NOW = new Date('2026-12-07T10:00:00Z')
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000)

function jar(init: Record<string, string> = {}) {
	const data: Record<string, { value: string; opts: Record<string, unknown> }> = {}
	for (const [k, v] of Object.entries(init)) data[k] = { value: v, opts: {} }
	return {
		data,
		get: (k: string) => data[k]?.value,
		set: (k: string, value: string, opts: Record<string, unknown>) => void (data[k] = { value, opts }),
		delete: (k: string) => void delete data[k]
	}
}

function engine() {
	const calls: { path: string; body: unknown }[] = []
	const fn = vi.fn(async (path: string, init?: RequestInit) => {
		calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null })
		return new Response(JSON.stringify({ data: { attached: true, counted: true } }), { status: 200 })
	})
	return { fn, calls }
}

describe('refFromUrl', () => {
	it('reads a creator slug from ?ref= on any page', () => {
		expect(refFromUrl(new URL('https://shop.test/products/tee?ref=Priya-K'))).toBe('priya-k')
		expect(refFromUrl(new URL('https://shop.test/?ref=priya'))).toBe('priya')
	})
	it('refuses what cannot be a slug', () => {
		expect(refFromUrl(new URL('https://shop.test/?ref=a'))).toBeNull()
		expect(refFromUrl(new URL('https://shop.test/?ref=<script>'))).toBeNull()
		expect(refFromUrl(new URL('https://shop.test/'))).toBeNull()
	})
})

describe('readRef', () => {
	it('keeps an arrival inside the window', () => {
		expect(readRef(refCookieValue('priya', daysAgo(29)), 30, NOW)).toEqual({
			ref: 'priya',
			at: new Date(Math.floor(daysAgo(29).getTime() / 1000) * 1000)
		})
	})
	it('drops one older than the window, and anything unreadable', () => {
		expect(readRef(refCookieValue('priya', daysAgo(31)), 30, NOW)).toBeNull()
		expect(readRef('priya', 30, NOW)).toBeNull()
		expect(readRef(undefined, 30, NOW)).toBeNull()
	})
})

describe('affiliateWindow', () => {
	it('is off when the engine lists no affiliates plugin', () => {
		expect(affiliateWindow([{ key: 'wishlist' }])).toBeNull()
		expect(affiliateWindow(undefined)).toBeNull()
	})
	it('is the store window when on, 30 days by default', () => {
		expect(affiliateWindow([{ key: 'affiliates', settings: { window_days: 7 } }])).toBe(7)
		expect(affiliateWindow([{ key: 'affiliates', settings: {} }])).toBe(30)
	})
})

describe('captureRef', () => {
	it('keeps the link for the store window and counts the click', async () => {
		const cookies = jar()
		const e = engine()
		await captureRef({ url: new URL('https://shop.test/p/x?ref=priya'), cookies } as never, { window: async () => 14, engine: e.fn, now: NOW })
		expect(readRef(cookies.get(REF_COOKIE), 14, NOW)?.ref).toBe('priya')
		expect(cookies.data[REF_COOKIE].opts.maxAge).toBe(14 * 86_400)
		expect(e.calls).toEqual([{ path: '/x/affiliates/clicks', body: { ref: 'priya' } }])
	})
	it('lets the last click win', async () => {
		const cookies = jar({ [REF_COOKIE]: refCookieValue('arjun', daysAgo(2)) })
		await captureRef({ url: new URL('https://shop.test/?ref=priya'), cookies } as never, { window: async () => 30, engine: null, now: NOW })
		expect(readRef(cookies.get(REF_COOKIE), 30, NOW)?.ref).toBe('priya')
	})
	it('ignores the ref while the programme is off', async () => {
		const cookies = jar()
		const e = engine()
		await captureRef({ url: new URL('https://shop.test/?ref=priya'), cookies } as never, { window: async () => null, engine: e.fn, now: NOW })
		expect(cookies.get(REF_COOKIE)).toBeUndefined()
		expect(e.calls).toEqual([])
	})
})

describe('attachRef', () => {
	it('sends the kept creator and click time with the cart', async () => {
		const e = engine()
		const at = daysAgo(3)
		const ok = await attachRef(jar({ [REF_COOKIE]: refCookieValue('priya', at) }), 'cart-token', e.fn, 30, NOW)
		expect(ok).toBe(true)
		expect(e.calls).toEqual([
			{
				path: '/x/affiliates/carts',
				body: { cart: 'cart-token', ref: 'priya', clicked_at: new Date(Math.floor(at.getTime() / 1000) * 1000).toISOString() }
			}
		])
	})
	it('sends nothing outside the window, while off, or with no link kept', async () => {
		const e = engine()
		expect(await attachRef(jar({ [REF_COOKIE]: refCookieValue('priya', daysAgo(40)) }), 'c', e.fn, 30, NOW)).toBe(false)
		expect(await attachRef(jar({ [REF_COOKIE]: refCookieValue('priya', daysAgo(1)) }), 'c', e.fn, null, NOW)).toBe(false)
		expect(await attachRef(jar(), 'c', e.fn, 30, NOW)).toBe(false)
		expect(e.calls).toEqual([])
	})
})

describe('fromMinor', () => {
	it('uses the currency’s own decimals', () => {
		expect(fromMinor(12345, 'INR')).toBe(123.45)
		expect(fromMinor(500, 'JPY')).toBe(500)
	})
})
