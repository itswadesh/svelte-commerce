import { describe, expect, it } from 'vitest'
import { proxyApiRequest } from '$lib/server/api-proxy'
import { keepSession, secondsUntil, secureFor } from '$lib/server/shopper-session'

// The shopper's session token stays on this server: out of every sign-in answer into an HttpOnly
// cookie, and onto the engine calls that ask for it (shopper-session.ts).

const ENGINE = 'https://engine.example'
const inAMonth = () => new Date(Date.now() + 30 * 86_400_000).toISOString()
const record = { id: 9, email: 'ada@example.com', name: 'Ada' }

type Seen = { url: string; headers: Headers }
function engine(answer: (url: string) => Response) {
	const seen: Seen[] = []
	const fetchFn = (async (url: string, init: RequestInit) => {
		seen.push({ url, headers: new Headers(init.headers) })
		return answer(url)
	}) as unknown as typeof fetch
	return { seen, fetchFn }
}

const through = (path: string, fetchFn: typeof fetch, headers: Record<string, string> = {}, origin = 'https://shop.example') =>
	proxyApiRequest(new Request(`${origin}/backend${path}`, { method: 'POST', headers }), ENGINE, fetchFn, '/backend')

describe('the proxy keeps the session', () => {
	it('takes the token out of a sign-in answer and sets it HttpOnly, Secure, SameSite=Lax', async () => {
		const { fetchFn } = engine(() => Response.json({ data: { token: 'tok-secret', expires_at: inAMonth(), record } }))
		const res = await through('/x/identity/login', fetchFn, { 'x-session-cookie': '0' })
		const body = await res.json()
		expect(body.data.token).toBe('')
		expect(body.data.record).toEqual(record)
		expect(JSON.stringify(body)).not.toContain('tok-secret')
		const cookie = res.headers.get('set-cookie') ?? ''
		expect(cookie).toMatch(/^connect\.sid=tok-secret; Path=\/; Max-Age=\d+; SameSite=Lax; HttpOnly; Secure$/)
		const maxAge = Number(/Max-Age=(\d+)/.exec(cookie)?.[1])
		expect(maxAge).toBeGreaterThan(29 * 86_400)
		expect(maxAge).toBeLessThanOrEqual(30 * 86_400)
	})

	it('leaves the token with a connector that does not say it can do without it', async () => {
		const { fetchFn } = engine(() => Response.json({ data: { token: 'tok-1', expires_at: inAMonth(), record } }))
		const res = await through('/x/identity/login', fetchFn)
		expect((await res.json()).data.token).toBe('tok-1')
		expect(res.headers.has('set-cookie')).toBe(false)
	})

	it('attaches the session only to a call that asks, and never forwards the cookie', async () => {
		const { seen, fetchFn } = engine(() => Response.json({ data: record }))
		const cookie = 'theme=dark; connect.sid=tok-secret; me=%7B%7D'
		await through('/x/identity/me', fetchFn, { cookie, 'x-session-cookie': '1' })
		await through('/api/carts', fetchFn, { cookie, 'x-session-cookie': '0' })
		expect(seen[0].headers.get('authorization')).toBe('Bearer tok-secret')
		expect(seen[0].headers.has('x-session-cookie')).toBe(false)
		expect(seen[0].headers.get('cookie')).toBe('theme=dark; me=%7B%7D')
		expect(seen[1].headers.has('authorization')).toBe(false)
		expect(seen[1].headers.get('cookie')).not.toContain('tok-secret')
	})

	it("keeps a bearer the page sent itself, and never sends the old connector's marker", async () => {
		const { seen, fetchFn } = engine(() => Response.json({ data: record }))
		await through('/x/identity/me', fetchFn, { cookie: 'connect.sid=tok-cookie', 'x-session-cookie': '1', authorization: 'Bearer tok-page' })
		await through('/x/identity/me', fetchFn, { cookie: 'connect.sid=gocommerce', 'x-session-cookie': '1' })
		expect(seen[0].headers.get('authorization')).toBe('Bearer tok-page')
		expect(seen[1].headers.has('authorization')).toBe(false)
	})

	it('clears the session on sign-out, on closing the account, and when the engine refuses it', async () => {
		const cleared = (res: Response) => res.headers.getSetCookie().map((line) => line.split(';')[0])
		const ok = engine(() => new Response(null, { status: 204 })).fetchFn
		expect(cleared(await through('/x/identity/logout', ok, { cookie: 'connect.sid=t', 'x-session-cookie': '1' }))).toEqual(['connect.sid=', 'me='])
		const closed = engine(() => Response.json({ data: { orders: 0 } })).fetchFn
		expect(cleared(await through('/x/identity/me/close', closed, { cookie: 'connect.sid=t', 'x-session-cookie': '1' }))).toEqual([
			'connect.sid=',
			'me='
		])
		const refused = engine(() => Response.json({ error: { message: 'unauthorized' } }, { status: 401 })).fetchFn
		expect(cleared(await through('/x/identity/me', refused, { cookie: 'connect.sid=t', 'x-session-cookie': '1' }))).toEqual(['connect.sid=', 'me='])
		// A wrong password at sign-in is no verdict on a session this proxy did not attach.
		expect(cleared(await through('/x/identity/login', refused, { cookie: 'connect.sid=t' }))).toEqual([])
	})

	it('leaves everything else as the engine answered it', async () => {
		const { fetchFn } = engine(() => Response.json({ data: { token: 'wishlist-token', id: 3 } }))
		const res = await through('/x/wishlist', fetchFn, { 'x-session-cookie': '0' })
		expect((await res.json()).data.token).toBe('wishlist-token')
		expect(res.headers.has('set-cookie')).toBe(false)
	})

	it('changes nothing for a proxy mounted at the root, which is not the connector', async () => {
		const { seen, fetchFn } = engine(() => Response.json({ data: { token: 'tok', expires_at: inAMonth(), record } }))
		const res = await proxyApiRequest(
			new Request('https://shop.example/x/identity/login', { method: 'POST', headers: { cookie: 'connect.sid=t', 'x-session-cookie': '1' } }),
			ENGINE,
			fetchFn,
			''
		)
		expect((await res.json()).data.token).toBe('tok')
		expect(seen[0].headers.get('cookie')).toBe('connect.sid=t')
	})

	it('answers a preflight itself and lets no other origin read an answer', async () => {
		const { seen, fetchFn } = engine(() =>
			Response.json({ data: record }, { headers: { 'access-control-allow-origin': 'https://evil.example', 'access-control-allow-credentials': 'true' } })
		)
		const pre = await proxyApiRequest(
			new Request('https://shop.example/backend/x/identity/me', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' } }),
			ENGINE,
			fetchFn,
			'/backend'
		)
		expect(pre.status).toBe(204)
		expect(pre.headers.has('access-control-allow-origin')).toBe(false)
		expect(seen).toHaveLength(0)
		const res = await through('/x/identity/me', fetchFn, { origin: 'https://evil.example' })
		expect(res.headers.has('access-control-allow-origin')).toBe(false)
		expect(res.headers.has('access-control-allow-credentials')).toBe(false)
	})

	it('is Secure everywhere but plain-http loopback', () => {
		expect(secureFor(new URL('https://shop.example/'))).toBe(true)
		expect(secureFor(new URL('http://shop.example/'))).toBe(true)
		expect(secureFor(new URL('http://127.0.0.1:4173/'))).toBe(false)
		expect(secureFor(new URL('http://localhost:5173/'))).toBe(false)
	})

	it("lasts as long as the engine's session, a month when it cannot tell", () => {
		expect(secondsUntil(new Date(1_000_000 + 3_600_000).toISOString(), 1_000_000)).toBe(3600)
		expect(secondsUntil('soon')).toBe(30 * 86_400)
	})
})

describe('keepSession (POST /x/session)', () => {
	type Opts = { httpOnly: boolean; maxAge: number }
	function jar(initial: Record<string, string>) {
		const values = new Map(Object.entries(initial))
		const opts = new Map<string, Opts>()
		return {
			values,
			opts,
			get: (name: string) => values.get(name),
			set: (name: string, value: string, o: Opts) => {
				values.set(name, value)
				opts.set(name, o)
			},
			delete: (name: string) => void values.delete(name)
		}
	}
	const refreshed = (token: string) => async () => ({ data: { token, expires_at: inAMonth() } })
	const refused = async () => {
		throw Object.assign(new Error('unauthorized'), { status: 401 })
	}

	it('moves a carried token into the HttpOnly cookie once the engine accepts it, and slides `me` with it', async () => {
		const cookies = jar({ me: '{"userId":"9"}' })
		const calls: unknown[] = []
		const result = await keepSession(
			cookies as never,
			'tok-1',
			(async (path: string, req: unknown) => (calls.push([path, req]), refreshed('tok-1')())) as never,
			true
		)
		expect(result).toEqual({ status: 200, signedIn: true })
		expect(calls).toEqual([['/x/identity/refresh', { method: 'POST', headers: { Authorization: 'Bearer tok-1' } }]])
		expect(cookies.values.get('connect.sid')).toBe('tok-1')
		expect(cookies.opts.get('connect.sid')?.httpOnly).toBe(true)
		expect(cookies.opts.get('me')?.httpOnly).toBe(false)
		expect(cookies.opts.get('me')?.maxAge).toBe(cookies.opts.get('connect.sid')?.maxAge)
	})

	it('ends a refused session, but a refused carried token leaves a good cookie alone', async () => {
		const dead = jar({ 'connect.sid': 'tok-dead', me: '{}' })
		expect(await keepSession(dead as never, undefined, refused as never, true)).toEqual({ status: 200, signedIn: false })
		expect([...dead.values.keys()]).toEqual([])
		const good = jar({ 'connect.sid': 'tok-good', me: '{}' })
		await keepSession(good as never, 'tok-stale', refused as never, true)
		expect(good.values.get('connect.sid')).toBe('tok-good')
	})

	it('changes nothing when the engine cannot be reached, and asks nothing of a guest', async () => {
		const cookies = jar({ 'connect.sid': 'tok-1' })
		const down = async () => {
			throw new Error('unreachable')
		}
		expect(await keepSession(cookies as never, undefined, down as never, true)).toEqual({ status: 502, signedIn: false })
		expect(cookies.values.get('connect.sid')).toBe('tok-1')
		expect(await keepSession(jar({}) as never, undefined, down as never, true)).toEqual({ status: 200, signedIn: false })
	})
})
