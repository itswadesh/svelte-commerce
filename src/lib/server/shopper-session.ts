// The signed-in shopper's session, kept by this server and never by the page.
//
// The engine's accounts module (ext/identity) is bearer-only: every sign-in answers a token, and every
// signed-in call sends it back as `Authorization: Bearer`. The connector used to keep that token in
// localStorage and in a script-written `connect.sid` cookie, where any script on the page (a pasted
// header tag, an ad tag, a compromised package) could read it and take the account over.
//
// Now the token lives only in `connect.sid`, HttpOnly, Secure and SameSite=Lax, written here:
//
//  - the connector's browser calls already come through this origin's proxy (PUBLIC_GOCOMMERCE_PROXY_PATH,
//    because the engine answers no CORS), so the proxy takes the token out of every sign-in answer and
//    sets the cookie (`bridgeResponse`), and attaches it to each call that asks with the connector's
//    `X-Session-Cookie: 1` header (`bridgeRequest`);
//  - POST /x/session moves a token an older connector left in localStorage into the cookie, and keeps a
//    session alive past the engine's lifetime by refreshing it (`keepSession`).
//
// The name and value of `connect.sid` stay what they were, so the server code that already reads it as
// the bearer (handleFetch in hooks.server.ts, liveSession, the warranty page) is unchanged.

export const SESSION_COOKIE = 'connect.sid'
export const SESSION_HEADER = 'x-session-cookie'
// What connectors from 0.57.0 and earlier wrote into connect.sid at sign-in, which is no session.
const MARKER = 'gocommerce'
// The engine's own default (ext/identity SessionTTL), for an answer whose expiry cannot be read.
const MONTH = 60 * 60 * 24 * 30

/** Whether a cookie set for this host can be Secure: everywhere but plain-http loopback, as SvelteKit decides. */
export const secureFor = (url: URL) => url.protocol === 'https:' || !/^(localhost|127(\.\d+){3}|\[::1\])$/.test(url.hostname)

/** Seconds from now until the engine's `expires_at`, or a month when it says nothing readable. */
export function secondsUntil(expiresAt: unknown, now = Date.now()): number {
	const at = typeof expiresAt === 'string' ? Date.parse(expiresAt) : NaN
	if (!Number.isFinite(at)) return MONTH
	return Math.max(0, Math.floor((at - now) / 1000))
}

function cookieLine(name: string, value: string, maxAge: number, secure: boolean, httpOnly: boolean): string {
	return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${httpOnly ? '; HttpOnly' : ''}${secure ? '; Secure' : ''}`
}

export const sessionCookie = (token: string, maxAge: number, secure: boolean) => cookieLine(SESSION_COOKIE, token, maxAge, secure, true)

/** Ends the session here: the HttpOnly token and the `me` cookie the header reads. */
export const clearedSessionCookies = (secure: boolean) => [cookieLine(SESSION_COOKIE, '', 0, secure, true), cookieLine('me', '', 0, false, false)]

/** One cookie's value out of a Cookie header, decoded, or undefined. */
export function cookieValue(header: string | null, name: string): string | undefined {
	for (const pair of (header ?? '').split(';')) {
		const at = pair.indexOf('=')
		if (at < 0 || pair.slice(0, at).trim() !== name) continue
		try {
			return decodeURIComponent(pair.slice(at + 1).trim())
		} catch {
			return pair.slice(at + 1).trim()
		}
	}
	return undefined
}

const withoutCookie = (header: string, name: string) =>
	header
		.split(';')
		.filter((pair) => pair.split('=')[0].trim() !== name)
		.join(';')
		.trim()

/**
 * The request as it leaves for the engine. The session cookie never goes along (the engine reads no
 * cookies, and it would sit in its access logs). The connector (0.122.0 on) marks every call with
 * `X-Session-Cookie`: `0` says it does without the token, `1` asks for the session, which goes on as
 * the bearer unless the call already carries a bearer of its own (a token an older sign-in left in the
 * page). Answers whether the connector knows the header, and whether the session was attached, which
 * decides what a 401 means.
 */
export function bridgeRequest(headers: Headers): { aware: boolean; attached: boolean } {
	const cookie = headers.get('cookie')
	const token = cookieValue(cookie, SESSION_COOKIE)
	if (cookie !== null) {
		const rest = withoutCookie(cookie, SESSION_COOKIE)
		if (rest) headers.set('cookie', rest)
		else headers.delete('cookie')
	}
	const asked = headers.get(SESSION_HEADER)
	headers.delete(SESSION_HEADER)
	const aware = asked !== null
	if (asked !== '1' || headers.has('authorization') || !token || token === MARKER) return { aware, attached: false }
	headers.set('authorization', `Bearer ${token}`)
	return { aware, attached: true }
}

const IDENTITY = '/x/identity/'

/**
 * The engine's answer as the browser gets it. For a connector that does without it, a sign-in's token (every `/x/identity/` answer carrying
 * `token`, `expires_at` and `record`: login, sign-up, phone code, password reset and change, refresh)
 * becomes the HttpOnly cookie and leaves the body empty, which tells the connector the session is kept
 * here. Signing out and closing the account clear it, and so does the engine refusing the session this
 * proxy attached on an accounts call, where the connector signs the browser out too.
 */
export async function bridgeResponse(
	path: string,
	response: Response,
	{ aware, attached }: { aware: boolean; attached: boolean },
	secure: boolean
): Promise<Response> {
	if (!path.startsWith(IDENTITY)) return response
	const ended = path === `${IDENTITY}logout` || (path === `${IDENTITY}me/close` && response.ok) || (attached && response.status === 401)
	if (ended) {
		const headers = new Headers(response.headers)
		for (const line of clearedSessionCookies(secure)) headers.append('set-cookie', line)
		return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
	}
	// A connector that does not say it can do without the token (before 0.122.0) keeps it, as it did.
	if (!aware || !response.ok || !(response.headers.get('content-type') ?? '').includes('json')) return response

	const text = await response.text()
	const headers = new Headers(response.headers)
	const rebuilt = (body: string) => new Response(body, { status: response.status, statusText: response.statusText, headers })
	let parsed: { data?: { token?: unknown; expires_at?: unknown; record?: unknown } } | null = null
	try {
		parsed = JSON.parse(text)
	} catch {
		return rebuilt(text)
	}
	const data = parsed?.data
	if (!data || typeof data.token !== 'string' || !data.token || !data.record || typeof data.expires_at !== 'string') return rebuilt(text)
	headers.append('set-cookie', sessionCookie(data.token, secondsUntil(data.expires_at), secure))
	headers.delete('content-length')
	return rebuilt(JSON.stringify({ ...parsed, data: { ...data, token: '' } }))
}

type Cookies = {
	get(name: string): string | undefined
	set(name: string, value: string, opts: { path: string; maxAge: number; httpOnly: boolean; secure: boolean; sameSite: 'lax' }): void
	delete(name: string, opts: { path: string }): void
}

type Engine = (path: string, req: { method: 'POST'; headers: Record<string, string> }) => Promise<{ data?: { token?: string; expires_at?: string } }>

/**
 * POST /x/session. Moves `carried` (a token an older connector kept in localStorage) into the HttpOnly
 * cookie, or with nothing carried extends the cookie's own session. Either way the engine is asked to
 * refresh it, which proves it is a live session for this store and slides its expiry; the cookie and
 * `me` then last as long as the engine says. The engine's 401 ends it here; an unreachable engine
 * changes nothing and the page asks again next time.
 */
export async function keepSession(
	cookies: Cookies,
	carried: string | undefined,
	engine: Engine | undefined,
	secure: boolean
): Promise<{ status: number; signedIn: boolean }> {
	const token = carried || cookies.get(SESSION_COOKIE)
	if (!token || token === MARKER || !engine) return { status: 200, signedIn: false }
	let answer: Awaited<ReturnType<Engine>>
	try {
		answer = await engine('/x/identity/refresh', { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
	} catch (err) {
		if ((err as { status?: unknown } | null)?.status !== 401) return { status: 502, signedIn: false }
		// A carried token the engine refuses says nothing about the cookie's own session.
		if (!carried || carried === cookies.get(SESSION_COOKIE)) {
			cookies.delete(SESSION_COOKIE, { path: '/' })
			cookies.delete('me', { path: '/' })
		}
		return { status: 200, signedIn: false }
	}
	const maxAge = secondsUntil(answer?.data?.expires_at)
	cookies.set(SESSION_COOKIE, answer?.data?.token || token, { path: '/', maxAge, httpOnly: true, secure, sameSite: 'lax' })
	// `me` names the shopper for the header and holds no credential; it lasts as long as the session.
	const me = cookies.get('me')
	if (me) cookies.set('me', me, { path: '/', maxAge, httpOnly: false, secure: false, sameSite: 'lax' })
	return { status: 200, signedIn: true }
}
