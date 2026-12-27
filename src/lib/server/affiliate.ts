import type { Cookies, RequestEvent } from '@sveltejs/kit'
import { services } from 'kitcommerce.config'
import { REF_COOKIE, affiliateWindow, readRef, refCookieValue, refFromUrl } from '$lib/affiliate'
import { gocommerceEngineInside, gocommerceStore } from '$lib/server/gocommerce'
import { clientAddress } from '$lib/server/api-proxy'

type Engine = (path: string, init?: RequestInit) => Promise<Response>

/**
 * A call to the engine for the store this host sells for, or null off GoCommerce. `client` is the
 * shopper's address (`clientAddress(event)`), sent as `X-Forwarded-For` so an engine that trusts this
 * server counts its per-address limits against the shopper; without it every shopper of every store
 * is counted as this server, and one busy form closes for all of them.
 */
export function engineFor(host: string, fetchFn: typeof fetch = fetch, client?: string): Engine | null {
	const engine = gocommerceEngineInside()
	if (!engine) return null
	const store = gocommerceStore(host)
	return (path, init = {}) => {
		const headers = new Headers(init.headers)
		headers.set('accept', 'application/json')
		if (init.body) headers.set('content-type', 'application/json')
		if (store) headers.set('x-store', store)
		if (client) headers.set('x-forwarded-for', client)
		return fetchFn(`${engine.replace(/\/+$/, '')}${path}`, { ...init, headers, signal: AbortSignal.timeout(4000) })
	}
}

/** The store's window while its Affiliates programme is on, from the plugin list the connector keeps. */
export async function storeWindow(): Promise<number | null> {
	const plugins = Reflect.get(services, 'pluginsService') as
		{ list?: () => Promise<{ data?: Array<{ key?: string; settings?: Record<string, unknown> }> } | null | undefined> } | undefined
	try {
		return affiliateWindow((await plugins?.list?.())?.data)
	} catch {
		return null
	}
}

/**
 * Keeps an arrival by a creator's link, on any page: the last one wins, for the store's window, and
 * the engine counts the click. Nothing happens while the programme is off.
 */
export async function captureRef(
	event: Pick<RequestEvent, 'url' | 'cookies'> & Partial<Pick<RequestEvent, 'getClientAddress' | 'request'>>,
	deps: { window?: () => Promise<number | null>; engine?: Engine | null; now?: Date } = {}
) {
	const ref = refFromUrl(event.url)
	if (!ref) return
	const days = await (deps.window ?? storeWindow)()
	if (days == null) return
	const now = deps.now ?? new Date()
	// Readable by the checkout script, which only needs to know there is one to send.
	event.cookies.set(REF_COOKIE, refCookieValue(ref, now), {
		path: '/',
		maxAge: days * 86_400,
		sameSite: 'lax',
		httpOnly: false,
		secure: event.url.protocol === 'https:'
	})
	// The shopper's address, so the engine counts clicks per shopper and not per this server.
	const client = event.getClientAddress ? clientAddress({ getClientAddress: event.getClientAddress, request: event.request }) : undefined
	const engine = deps.engine === undefined ? engineFor(event.url.hostname, fetch, client) : deps.engine
	// Not awaited: the page must not wait on a count.
	void engine?.('/x/affiliates/clicks', { method: 'POST', body: JSON.stringify({ ref }) }).catch(() => undefined)
}

/** Names the kept creator against a cart at checkout. Whether the engine attached it. */
export async function attachRef(cookies: Pick<Cookies, 'get'>, cart: string, engine: Engine | null, windowDays: number | null, now = new Date()) {
	if (!engine || windowDays == null || !cart) return false
	const kept = readRef(cookies.get(REF_COOKIE), windowDays, now)
	if (!kept) return false
	try {
		const res = await engine('/x/affiliates/carts', {
			method: 'POST',
			body: JSON.stringify({ cart, ref: kept.ref, clicked_at: kept.at.toISOString() })
		})
		if (!res.ok) return false
		return !!(await res.json())?.data?.attached
	} catch {
		return false
	}
}
