import { describe, it, expect, vi, afterEach } from 'vitest'
import { services } from 'kitcommerce.config'
import { load as gate } from '../src/routes/(www)/+layout.server'
import { load as signIn } from '../src/routes/sign-in/+page.server'
import { keepSession } from '$lib/core/utils/session-cookie'

const svc = services as Record<string, unknown>

afterEach(() => {
	delete svc.storeService
	delete svc.userService
	vi.useRealTimers()
})

// A store with the sign-in wall on or off, and an engine whose /x/identity/me answers as told.
function store(wall: boolean, me: (token: string) => Promise<unknown> = async () => ({ id: 1 })) {
	svc.storeService = { getStoreByIdOrDomain: async () => ({ plugins: { signInToShop: { active: wall } } }) }
	const engine = vi.fn(async (_path: string, req: { headers: Record<string, string> }) => me(req.headers.Authorization.slice(7)))
	svc.userService = { engine }
	return engine
}

const status401 = () => Promise.reject(Object.assign(new Error('unauthorized'), { status: 401 }))

function visit(href: string, jar: Record<string, string> = {}) {
	const cookies = {
		get: (name: string) => jar[name],
		delete: vi.fn((name: string) => void delete jar[name])
	}
	return { url: new URL(href, 'https://shop.example'), cookies, setHeaders: vi.fn(), jar }
}

// Where a load redirects, or 'page' when it renders.
async function outcome(load: (e: never) => unknown, event: ReturnType<typeof visit>): Promise<string> {
	try {
		await load(event as never)
		return 'page'
	} catch (e) {
		const r = e as { status?: number; location?: string }
		if (r.status && r.location) return `${r.status} ${r.location}`
		throw e
	}
}

describe('the sign-in wall', () => {
	it('turns a made-up connect.sid away, and clears it once the engine says it is no session', async () => {
		const engine = store(true, status401)
		const v = visit('/categories', { 'connect.sid': 'x' })
		expect(await outcome(gate, v)).toBe('303 /sign-in?redirect=%2Fcategories')
		expect(engine).toHaveBeenCalledWith('/x/identity/me', { headers: { Authorization: 'Bearer x' } })
		expect(v.jar['connect.sid']).toBeUndefined()
	})

	it('lets a live session through', async () => {
		store(true, async (token) => (token === 'tok-1' ? { id: 7 } : status401()))
		expect(await outcome(gate, visit('/categories', { 'connect.sid': 'tok-1' }))).toBe('page')
	})

	it('fails closed when the engine errors, and keeps the cookie', async () => {
		store(true, () => Promise.reject(Object.assign(new Error('bad gateway'), { status: 502 })))
		const v = visit('/categories', { 'connect.sid': 'tok-1' })
		expect(await outcome(gate, v)).toBe('303 /sign-in?redirect=%2Fcategories')
		expect(v.jar['connect.sid']).toBe('tok-1')
	})

	it('fails closed when the engine does not answer in time', async () => {
		vi.useFakeTimers()
		store(true, () => new Promise(() => {}))
		const pending = outcome(gate, visit('/categories', { 'connect.sid': 'tok-1' }))
		await vi.advanceTimersByTimeAsync(2600)
		expect(await pending).toBe('303 /sign-in?redirect=%2Fcategories')
	})

	it('never asks the engine about the connector marker', async () => {
		const engine = store(true)
		const v = visit('/categories', { 'connect.sid': 'gocommerce' })
		expect(await outcome(gate, v)).toBe('303 /sign-in?redirect=%2Fcategories')
		expect(engine).not.toHaveBeenCalled()
		expect(v.jar['connect.sid']).toBe('gocommerce')
	})

	it('costs a store without the wall no session check, whatever the cookie', async () => {
		const engine = store(false)
		expect(await outcome(gate, visit('/categories', { 'connect.sid': 'x' }))).toBe('page')
		expect(await outcome(gate, visit('/categories'))).toBe('page')
		expect(engine).not.toHaveBeenCalled()
	})

	it('does not check the open pages either', async () => {
		const engine = store(true, status401)
		expect(await outcome(gate, visit('/contact', { 'connect.sid': 'x' }))).toBe('page')
		expect(engine).not.toHaveBeenCalled()
	})
})

describe('the sign-in screen', () => {
	it('shows to a made-up cookie rather than sending it back to the wall', async () => {
		store(true, status401)
		const gated = visit('/categories', { 'connect.sid': 'x' })
		const to = await outcome(gate, gated)
		expect(to).toBe('303 /sign-in?redirect=%2Fcategories')
		// The same visitor, cookie and all, lands on the screen and stays: no loop.
		expect(await outcome(signIn, visit(to.slice(4), { 'connect.sid': 'x' }))).toBe('page')
	})

	it('shows when the engine cannot be asked', async () => {
		store(true, () => Promise.reject(new Error('fetch failed')))
		expect(await outcome(signIn, visit('/sign-in?redirect=%2Fcategories', { 'connect.sid': 'tok-1' }))).toBe('page')
	})

	it('sends a live session on to where it was going', async () => {
		store(true)
		expect(await outcome(signIn, visit('/sign-in?redirect=%2Fcategories', { 'connect.sid': 'tok-1' }))).toBe('303 /categories')
	})

	it('never sends anyone back to itself', async () => {
		store(true)
		expect(await outcome(signIn, visit('/sign-in?redirect=%2Fsign-in%3Fredirect%3D%252F', { 'connect.sid': 'tok-1' }))).toBe('303 /')
	})

	it('sends everyone on, unchecked, from a store without the wall', async () => {
		const engine = store(false)
		expect(await outcome(signIn, visit('/sign-in?redirect=%2Fcategories', { 'connect.sid': 'x' }))).toBe('303 /categories')
		expect(engine).not.toHaveBeenCalled()
	})

	// "Sign in to see prices" links here from a product page in a shop that hides only its prices.
	it('shows to a visitor of a prices-for-members store, and sends them back to the product once in', async () => {
		svc.storeService = { getStoreByIdOrDomain: async () => ({ plugins: { pricesForMembers: { active: true } } }) }
		svc.userService = {
			engine: async (_p: string, req: { headers: Record<string, string> }) => (req.headers.Authorization === 'Bearer tok-1' ? { id: 7 } : status401())
		}
		const to = '/sign-in?redirect=%2Fproducts%2Fpickle'
		const event = visit(to)
		expect(await outcome(signIn, event)).toBe('page')
		expect(await signIn(event as never)).toEqual({ next: '/products/pickle', pricesOnly: true })
		expect(await outcome(signIn, visit(to, { 'connect.sid': 'tok-1' }))).toBe('303 /products/pickle')
	})
})

describe('keepSession', () => {
	const aware = { SESSION_HEADER: 'X-Session-Cookie' }
	const DAY = 24 * 60 * 60 * 1000
	const clear = () => {
		document.cookie = 'me=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'
		localStorage.clear()
	}
	afterEach(clear)
	const server = (signedIn: boolean, status = 200) => {
		const sent: unknown[] = []
		const fetchFn = (async (url: unknown, init?: RequestInit) => {
			sent.push({ url, body: JSON.parse(String(init?.body ?? '{}')) })
			return new Response(JSON.stringify({ signedIn }), { status, headers: { 'content-type': 'application/json' } })
		}) as typeof fetch
		return { sent, fetchFn }
	}

	it('moves a token an older connector kept in the page to the server, once', async () => {
		localStorage.setItem('gocommerce_token', 'tok-1')
		const { sent, fetchFn } = server(true)
		expect(await keepSession(aware, fetchFn, 1000)).toBe('moved')
		expect(sent).toEqual([{ url: '/x/session', body: { token: 'tok-1' } }])
		expect(localStorage.getItem('gocommerce_token')).toBeNull()
		expect(await keepSession(aware, fetchFn, 2000)).toBe('none')
		expect(sent).toHaveLength(1)
	})

	it('drops a token the engine refused, and keeps one the server could not check', async () => {
		localStorage.setItem('gocommerce_token', 'tok-dead')
		expect(await keepSession(aware, server(false).fetchFn)).toBe('none')
		expect(localStorage.getItem('gocommerce_token')).toBeNull()
		localStorage.setItem('gocommerce_token', 'tok-1')
		expect(await keepSession(aware, server(false, 502).fetchFn)).toBe('none')
		expect(localStorage.getItem('gocommerce_token')).toBe('tok-1')
	})

	it('leaves an older connector, which needs its token in the page, alone', async () => {
		localStorage.setItem('gocommerce_token', 'tok-1')
		const { sent, fetchFn } = server(true)
		expect(await keepSession({}, fetchFn)).toBe('none')
		expect(sent).toHaveLength(0)
		expect(localStorage.getItem('gocommerce_token')).toBe('tok-1')
	})

	it('refreshes a signed-in session about once a day, and leaves a guest alone', async () => {
		const { sent, fetchFn } = server(true)
		expect(await keepSession(aware, fetchFn, DAY * 10)).toBe('none')
		document.cookie = `me=${encodeURIComponent(JSON.stringify({ userId: '9', role: 'USER' }))}; path=/`
		expect(await keepSession(aware, fetchFn, DAY * 10)).toBe('kept')
		expect(sent).toEqual([{ url: '/x/session', body: {} }])
		expect(await keepSession(aware, fetchFn, DAY * 10 + 60_000)).toBe('none')
		expect(await keepSession(aware, fetchFn, DAY * 11 + 1)).toBe('kept')
		expect(sent).toHaveLength(2)
	})
})

describe('the sign-in wall names the store', () => {
	// A store with the wall on serves this page at its home address, and the Android APK
	// build takes the app's name from og:site_name there; without it the app installed as
	// "Sign in to <store>".
	it('carries og:site_name with the store name, not the page title', async () => {
		const { readFileSync } = await import('node:fs')
		const src = readFileSync('src/routes/sign-in/+page.svelte', 'utf8')
		expect(src).toMatch(/<meta property="og:site_name" content=\{name\} \/>/)
	})
})
