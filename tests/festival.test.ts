import { beforeEach, describe, expect, it } from 'vitest'
import {
	FESTIVAL_PREVIEW_COOKIE,
	festivalLook,
	festivalManifest,
	festivalPreview,
	festivalPreviewFrom,
	forgetFestivalLooks
} from '$lib/server/festival'
import { cachedPage, forgetPages } from '$lib/server/html-cache'
import { FESTIVAL_EXCLUDED } from '$lib/components/festival/festival-band.svelte'

const live = (over: Record<string, unknown> = {}) => ({
	data: {
		active: true,
		pack: 'christmas',
		version: 1,
		campaign: 'a:christmas:2027',
		revision: 4,
		tokens: { band_bg: '#14452F', band_fg: '#F7F3E8', accent: '#C8102E', accent_fg: '#FFFFFF', motif: '#E8C15A' },
		motion: 'subtle',
		locale: 'en',
		slots: { band: { greeting: 'Merry Christmas', cta: 'Explore the festive collection', href: '/collections/gifts' } },
		starts_at: '2027-12-23T18:30:00Z',
		ends_at: '2027-12-25T18:30:00Z',
		next_transition: '2027-12-25T18:30:00Z',
		...over
	}
})

const answering = (status: number, body: unknown) => {
	const calls: string[] = []
	const fetchFn = (async (url: string) => {
		calls.push(url)
		return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
	}) as unknown as typeof fetch
	return { fetchFn, calls }
}

describe('the festival manifest', () => {
	it('takes a live look as the band draws it', () => {
		const m = festivalManifest(live())
		expect(m?.pack).toBe('christmas')
		expect(m?.greeting).toBe('Merry Christmas')
		expect(m?.href).toBe('/collections/gifts')
		expect(m?.endsAt).toBe(Date.parse('2027-12-25T18:30:00Z'))
	})

	it('draws nothing for an inactive answer or a pack this storefront has no artwork for', () => {
		expect(festivalManifest({ data: { active: false, next_transition: '2027-12-23T18:30:00Z' } })).toBeNull()
		expect(festivalManifest(live({ pack: 'holi' }))).toBeNull()
		expect(festivalManifest(live({ version: 2 }))).toBeNull()
	})

	it('trusts no markup, colour or address from the engine', () => {
		expect(festivalManifest(live({ tokens: { band_bg: 'red', band_fg: '#fff', accent: '#000000', accent_fg: '#FFFFFF', motif: '#000000' } }))).toBeNull()
		expect(festivalManifest(live({ slots: { band: { greeting: '<img src=x onerror=alert(1)>' } } }))).toBeNull()
		const offsite = festivalManifest(live({ slots: { band: { greeting: 'Hi', cta: 'Go', href: 'https://evil.example/' } } }))
		expect(offsite?.href).toBeNull()
		expect(offsite?.cta).toBeNull()
		const scheme = festivalManifest(live({ slots: { band: { greeting: 'Hi', cta: 'Go', href: 'javascript:alert(1)' } } }))
		expect(scheme?.href).toBeNull()
	})
})

describe('reading the live look', () => {
	beforeEach(() => forgetFestivalLooks())

	it('remembers a store’s answer, but never past the next start or end', async () => {
		const start = Date.parse('2027-12-23T18:30:00Z')
		const { fetchFn, calls } = answering(200, { data: { active: false, revision: 1, next_transition: new Date(start).toISOString() } })
		expect(await festivalLook('https://engine', 'a', fetchFn, start - 10_000)).toBeNull()
		await festivalLook('https://engine', 'a', fetchFn, start - 5_000)
		expect(calls.length).toBe(1)
		// At the start the remembered "nothing live" is no longer used.
		await festivalLook('https://engine', 'a', fetchFn, start)
		expect(calls.length).toBe(2)
		expect(calls[0]).toBe('https://engine/x/festival')
	})

	it('keeps one store’s look apart from another’s', async () => {
		const { fetchFn, calls } = answering(200, live())
		await festivalLook('https://engine', 'a', fetchFn, 0)
		await festivalLook('https://engine', 'b', fetchFn, 0)
		expect(calls.length).toBe(2)
	})

	it('shows the plain theme when the engine is off or down', async () => {
		expect(await festivalLook('https://engine', 'a', answering(404, {}).fetchFn, 0)).toBeNull()
		forgetFestivalLooks()
		const down = (async () => {
			throw new Error('down')
		}) as unknown as typeof fetch
		expect(await festivalLook('https://engine', 'a', down, 0)).toBeNull()
	})
})

describe('the private preview', () => {
	const cookieJar = () => {
		const jar = new Map<string, string>()
		const set: Array<[string, string, Record<string, unknown>]> = []
		return {
			jar,
			set,
			cookies: {
				get: (n: string) => jar.get(n),
				set: (n: string, v: string, o: Record<string, unknown>) => {
					jar.set(n, v)
					set.push([n, v, o])
				},
				delete: (n: string) => {
					jar.delete(n)
				}
			}
		}
	}
	const key = 'abcdefghijklmnopqrstuvwxyz012345'

	it('keeps a key from the address for the visit, partitioned under the panel’s frame', () => {
		const c = cookieJar()
		const url = new URL(`https://a.shopnx.in/?festival_preview=${key}&editor=https://admin.example`)
		expect(festivalPreviewFrom({ url, request: new Request(url), cookies: c.cookies as never })).toBe(key)
		expect(c.set[0][0]).toBe(FESTIVAL_PREVIEW_COOKIE)
		expect(c.set[0][2]).toMatchObject({ httpOnly: true, secure: true, sameSite: 'none', partitioned: true })
		const next = new URL('https://a.shopnx.in/cart')
		expect(festivalPreviewFrom({ url: next, request: new Request(next), cookies: c.cookies as never })).toBe(key)
	})

	it('ends on off, and refuses a key that is not shaped like the engine’s', () => {
		const c = cookieJar()
		c.jar.set(FESTIVAL_PREVIEW_COOKIE, key)
		const off = new URL('https://a.shopnx.in/?festival_preview=off')
		expect(festivalPreviewFrom({ url: off, request: new Request(off), cookies: c.cookies as never })).toBeNull()
		expect(c.jar.has(FESTIVAL_PREVIEW_COOKIE)).toBe(false)
		const bad = new URL('https://a.shopnx.in/?festival_preview=%3Cscript%3E')
		expect(festivalPreviewFrom({ url: bad, request: new Request(bad), cookies: c.cookies as never })).toBeNull()
	})

	it('asks the engine with the key every time, and reports a refused key', async () => {
		const ok = answering(200, live({ preview: true }))
		expect((await festivalPreview('https://engine', 'a', key, ok.fetchFn)) || null).toMatchObject({ preview: true })
		await festivalPreview('https://engine', 'a', key, ok.fetchFn)
		expect(ok.calls.length).toBe(2)
		expect(ok.calls[0]).toContain('preview=' + key)
		expect(await festivalPreview('https://engine', 'b', key, answering(404, {}).fetchFn)).toBe(false)
	})

	it('is never served from or kept in the page cache', async () => {
		forgetPages()
		let calls = 0
		const render = async () => new Response(`page ${++calls}`, { headers: { 'content-type': 'text/html' } })
		const req = (cookie = '') => new Request('https://a.shopnx.in/', { headers: { accept: 'text/html', ...(cookie ? { cookie } : {}) } })
		await cachedPage(req(), render, 1000)
		const previewing = await cachedPage(req(`${FESTIVAL_PREVIEW_COOKIE}=${key}`), render, 1500)
		expect(await previewing.text()).toBe('page 2')
	})
})

describe('the page cache and a festival boundary', () => {
	beforeEach(() => forgetPages())

	it('drops a kept page at the moment it said it goes stale', async () => {
		let calls = 0
		const render = async () => new Response(`page ${++calls}`, { headers: { 'content-type': 'text/html', 'x-page-expires': '5000' } })
		const req = () => new Request('https://a.shopnx.in/', { headers: { accept: 'text/html' } })
		await cachedPage(req(), render, 1000)
		expect(await (await cachedPage(req(), render, 4999)).text()).toBe('page 1')
		expect(await (await cachedPage(req(), render, 5000)).text()).toBe('page 2')
	})
})

describe('where the band never goes', () => {
	it('stays off checkout, sign-in and the account pages, and on the bag and products', () => {
		for (const p of ['/checkout', '/checkout/payment', '/my/orders', '/profile', '/auth/login', '/sign-in']) expect(FESTIVAL_EXCLUDED.test(p)).toBe(true)
		for (const p of ['/', '/cart', '/checkout/cart', '/products/ring', '/collections/gifts', '/search']) expect(FESTIVAL_EXCLUDED.test(p)).toBe(false)
	})
})
