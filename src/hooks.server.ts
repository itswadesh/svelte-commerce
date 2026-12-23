import type { Handle, HandleFetch, HandleServerError, ResolveOptions } from '@sveltejs/kit'
import { StoreService } from '$lib/core/services'
import { env } from '$env/dynamic/public'
import { getStore } from '@misiki/kitcommerce-core/utils'
import { activeBackendProxy, initActiveConnector } from '$lib/core/connectors/init'
import { resolveStorefrontTheme } from '$lib/theme/index.js'
import { clientAddress, isApiPath, proxyApiRequest } from '$lib/server/api-proxy'
import { compressResponse } from '$lib/server/compress'
import { frameAncestors, withNoindex, withSecurityHeaders } from '$lib/server/security-headers'
import { guardClosedStore } from '$lib/server/store-lock'
import { cachedPage } from '$lib/server/html-cache'
import { captureRef } from '$lib/server/affiliate'
import { startThemePreview } from '$lib/server/theme-preview'
import { isEngineOnlyPath, isTradePortalRequest, tradePortalRequest, withDefaultStore } from '$lib/server/trade-portal'
import { gocommerceEngine, gocommerceEngineInside, gocommerceStore } from '$lib/server/gocommerce'
import { membersSeePrices } from '$lib/server/store-plugins'
import { isUnknownHost, rememberUnknownHost, storeNotFoundResponse } from '$lib/server/unknown-host'
import { getRequestEvent } from '$app/server'
import { services } from 'kitcommerce.config'
import { SECTION_TYPES, loadSections } from '$lib/composer/registry'

// Every composed section's code, once, so server rendering never waits on one (registry.ts).
export const init = async () => {
	await Promise.all([initActiveConnector(), loadSections(Object.keys(SECTION_TYPES))])
}

// A connector serving many stores from one deployment (GoCommerce's PUBLIC_GOCOMMERCE_BASE_DOMAIN:
// `acme.example.com` is store `acme`) needs the current request's host, and SSR shares one process
// across concurrent requests, so it reads the host per call rather than being handed one. Reached
// through a cast like every other connector hook (see connectors/active.ts), since most connectors
// have no such hook. Outside a request (a hook invoked at boot) getRequestEvent throws; no host
// then means the connector's static store, which is what it would have used anyway.
;(services as { setRequestHost?: (fn: () => string | undefined) => void }).setRequestHost?.(() => {
	try {
		return getRequestEvent().url.hostname
	} catch {
		return undefined
	}
})

// The language the shopper chose in the footer, for the same reason: read per call, per request.
;(services as { setRequestLanguage?: (fn: () => string | undefined) => void }).setRequestLanguage?.(() => {
	try {
		return getRequestEvent().cookies.get('gc_lang')
	} catch {
		return undefined
	}
})

// Function to check if a URL is a local/IP address
function isLocalOrIpAddress(url: string): boolean {
	return url.includes('localhost') || url.includes('127.0.0.1') || /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(url)
}

const app: Handle = async ({ event, resolve }) => {
	const url = new URL(event.request.url)
	const isLocalOrIP = isLocalOrIpAddress(url.hostname)

	// The readiness probe must not depend on the store lookup below, or an upstream API blip
	// would pull a perfectly healthy container out of the load balancer.
	if (url.pathname === '/health') {
		return resolve(event)
	}

	// The active connector's browser calls, for a backend that answers no CORS. Runs under vite dev
	// too, so no dev-proxy entry is needed. See activeBackendProxy.
	const backend = activeBackendProxy()
	if (backend && (url.pathname === backend.path || url.pathname.startsWith(`${backend.path}/`))) {
		if (isEngineOnlyPath(url.pathname.slice(backend.path.length))) return new Response('Not found', { status: 404 })
		const request = withDefaultStore(event.request, gocommerceStore(url.hostname))
		return proxyApiRequest(request, gocommerceEngineInside() ?? backend.apiUrl, fetch, backend.path, clientAddress(event))
	}

	// A GoCommerce store's trade portal, at /portal on this host. See trade-portal.ts.
	const engine = gocommerceEngineInside()
	if (engine && isTradePortalRequest(event.request.method, url.pathname)) {
		const request = tradePortalRequest(event.request, gocommerceStore(url.hostname))
		return proxyApiRequest(request, engine, fetch, '', clientAddress(event))
	}

	// Browser-side `/api/*` calls: the production counterpart of the vite dev proxy. See api-proxy.ts.
	if (env.PUBLIC_LITEKART_API_URL && isApiPath(url.pathname)) {
		return proxyApiRequest(event.request, env.PUBLIC_LITEKART_API_URL, fetch, '', clientAddress(event))
	}

	if (url.protocol === 'http:' && !isLocalOrIP) {
		event.url.protocol = 'https:'
	}

	// The panel's theme preview, kept for the whole visit in this browser alone (theme-preview.ts).
	const themePreview = startThemePreview(event)
	if (themePreview) return themePreview

	const storeId = env.PUBLIC_LITEKART_STORE_ID
	const storeIdFromCookie = event.cookies.get('litekart_store_id')
	if (storeId && storeIdFromCookie !== storeId) {
		event.cookies.set('litekart_store_id', storeId, { path: '/' })
	} else if (!storeIdFromCookie) {
		const domain = env.PUBLIC_LITEKART_DOMAIN || url.hostname
		if (!domain) {
			throw new Error(`Unable to retrieve hostname from URL. ${url.hostname}`)
		}
		if (!url.pathname.startsWith('/api')) {
			if (isUnknownHost(domain)) return storeNotFoundResponse()
			const storeService = new StoreService(event.fetch)
			let storeDetails = null
			try {
				// getStore's declared params require storeId, but it resolves by domain alone at
				// runtime — storeId is always undefined on this branch (the guard above handles it).
				storeDetails = await getStore({ storeId: storeId as unknown as string, domain }, storeService)
			} catch (e) {
				// A 404 means "no store maps to this domain" → render a proper 404 page below.
				// Re-throw anything else (API down, network) so it surfaces as a 500 rather than a
				// misleading "store not found".
				// The connector rejects with plain `{ message }` objects, not Error instances, so
				// read the message structurally rather than via `instanceof Error`.
				const message = (e as { message?: string } | null | undefined)?.message || ''
				if (!/not found|404/i.test(message)) {
					throw e
				}
			}
			if (storeDetails?.id) {
				if (storeIdFromCookie !== storeDetails.id) {
					event.cookies.set('litekart_store_id', storeDetails.id, { path: '/' })
				}
				event.locals.storeDetails = storeDetails
			} else {
				// Answer now: layouts and pages would otherwise each call the engine for a store
				// that does not exist.
				rememberUnknownHost(domain)
				event.locals.storeNotFound = true
				return storeNotFoundResponse()
			}
		}
	}

	// Flips once `transformPageChunk` below has stamped the opening <html> tag for this response.
	let themeStamped = false

	const options: ResolveOptions = {
		filterSerializedResponseHeaders: (name) => name === 'content-type',
		// SvelteKit emits a `Link: rel=modulepreload` header for EVERY client chunk (107 on the jws
		// PDP). The browser starts all of them before the parser reaches the LCP <img>, saturating the
		// connection and delaying the LCP image request by seconds. resolve_opts.preload is the only
		// filter Kit exposes; its default (`type === 'js' || type === 'css'`) lets everything through.
		// Measured on jws, Pixel 5 / 4x CPU / Slow 4G: LCP-TTFB 4952ms -> 1668ms, with all app JS
		// still finishing within 216ms of before. Dropping js entirely reaches 763ms but delays
		// hydration by 1.1s, which is the worse trade.
		preload: ({ type, path }) => type === 'css' || path.includes('/entry/') || path.includes('/nodes/'),
		// Second carrier for the active theme, on <html>. Every bits-ui portal — dialog, sheet,
		// drawer, popover, dropdown, tooltip — and the toaster attach to `document.body`, which sits
		// ABOVE the shell <div> in +layout.svelte that carries `data-theme`. Without an ancestor of
		// their own they resolve the `:root` fallback: the wine palette, a 0px radius and a font this
		// storefront never downloads. Stamping the same value on <html> here means the SSR'd document
		// already carries it, so portals are themed before hydration and there is no flash.
		//
		// The shell keeps its attribute — it is the documented carrier for runtime theme switching —
		// so this adds a carrier rather than moving one. Use the request-local selection from the root load,
		// including the store theme published independently of the store record.
		transformPageChunk: ({ html }) => {
			// Called once per streamed chunk, and only the first one holds the opening tag. Stopping
			// after the first successful stamp keeps a literal `<html` anywhere further down the
			// document from being rewritten, and skips the resolve on every later chunk.
			if (themeStamped) return html
			// Theme names come from store data, so keep the attribute value to the character set
			// `normalizeThemeName` can produce rather than interpolating a store string into markup.
			const theme = (event.locals.storefrontTheme ?? resolveStorefrontTheme(event.locals.storeDetails).name).replace(/[^a-z0-9_-]/g, '')
			if (!theme) return html
			const lang = event.cookies.get('gc_lang')
			const stamped = html
				.replace(/<html(?=[\s>])/, `<html data-theme="${theme}"`)
				.replace(/(<html[^>]*\slang=")[^"]*"/, (all, head) => (lang && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang) ? `${head}${lang}"` : all))
			themeStamped = stamped !== html
			return stamped
		}
	}
	// A creator's link, ?ref=<slug> on any page (GoCommerce D432).
	if (event.request.method === 'GET' && url.searchParams.has('ref')) await captureRef(event)
	const response = await guardClosedStore(event, () => resolve(event, options))
	return (event.locals.storeDetails as { noindex?: boolean } | undefined)?.noindex ? withNoindex(response) : response
}

export const handle: Handle = async (input) =>
	compressResponse(input.event.request, withSecurityHeaders(await cachedPage(input.event.request, () => app(input)), frameAncestors(gocommerceEngine())))

// Route server-side API calls straight to the backend (PUBLIC_LITEKART_API_URL) instead of letting
// them hairpin through the public origin. When the storefront is behind a proxy/CDN (e.g. Cloudflare),
// an SSR fetch to a relative `/api/...` resolves to the public hostname and goes back out through the
// CDN from the server's own IP — which the CDN blocks (e.g. Cloudflare returns 403 for datacenter
// traffic), breaking store resolution. Rewriting to the direct backend keeps SSR working regardless of
// the edge, with no extra CDN round-trip. Browser fetches are unaffected (they don't go through this).
export const handleFetch: HandleFetch = async ({ event, request, fetch }) => {
	// A signed-in shopper's server-side reads from the engine carry their session, as the browser's do,
	// only in a store whose engine answers a read with no session without prices (GoCommerce D449):
	// every other store's reads go out as before. connect.sid holds the bearer (store-plugins.ts); its
	// sign-in marker is no session. The switch comes from the store record already kept for this
	// request, so asking costs no engine call.
	const engines = [gocommerceEngine(), gocommerceEngineInside()].filter(Boolean).map((e) => new URL(e as string).origin + '/')
	const token = event.cookies.get('connect.sid')
	if (
		request.method === 'GET' &&
		token &&
		token !== 'gocommerce' &&
		!request.headers.has('authorization') &&
		engines.some((e) => request.url.startsWith(e)) &&
		(await membersSeePrices(event.locals))
	) {
		request = new Request(request, { headers: new Headers(request.headers) })
		request.headers.set('authorization', `Bearer ${token}`)
		// A universal load's fetch is held to the browser's CORS rule after this hook returns, and the
		// engine sends no CORS headers: SvelteKit threw on the answer, the connector asked again with
		// Node's own fetch, which skips this hook, and the shopper's session was lost on the way. Every
		// listing (products, a category, search) then rendered "Sign in to see prices" for a signed-in
		// shopper while a product page, a server load, priced. This answer never reaches a browser.
		const res = await routeToBackend(event, request, fetch)
		const allowed = new Response(res.body, res)
		allowed.headers.set('access-control-allow-origin', event.url.origin)
		return allowed
	}
	return routeToBackend(event, request, fetch)
}

function routeToBackend(event: Parameters<HandleFetch>[0]['event'], request: Request, fetch: typeof globalThis.fetch) {
	const apiBase = env.PUBLIC_LITEKART_API_URL
	if (apiBase) {
		const reqUrl = new URL(request.url)
		if (reqUrl.pathname.startsWith('/api')) {
			const target = new URL(apiBase)
			reqUrl.protocol = target.protocol
			reqUrl.hostname = target.hostname
			reqUrl.port = target.port
			const proxied = new Request(reqUrl, request)
			// Rewriting to the API host makes this cross-origin, so SvelteKit no longer
			// forwards the `litekart_store_id` cookie that identifies the tenant. Without it
			// the API rejects the call with "Store ID is required" and multi-tenant SSR
			// (e.g. *.litekart.in) renders empty. Re-attach the store id explicitly as the
			// header the API also accepts. `handle` has already resolved it into locals (and
			// the cookie) for this request.
			const storeId = event.locals.storeDetails?.id || event.cookies.get('litekart_store_id')
			if (storeId) {
				proxied.headers.set('x-litekart-store', storeId)
			}
			return fetch(proxied)
		}
	}
	return fetch(request)
}

// Shape of the errors SvelteKit hands to `handleError` (a SvelteKitError, an Error, or whatever
// was thrown). `error` is typed `unknown`, so narrow it before reading these.
type ThrownError = { message?: string; stack?: string; status?: number }

// Simplified error handler that strips stack trace information
export const handleError: HandleServerError = ({ error }) => {
	const err = (error ?? {}) as ThrownError

	// Check if it's a SvelteKitError or similar object with stack trace
	if (err.stack && err.status === 404 && !err.message?.startsWith('/cdn/')) {
		// Create a simplified version of the error
		const simplifiedError = err.message || 'An error occurred'

		console.error('Sveltekit error:', simplifiedError)

		// Return the simplified error
		return {
			message: simplifiedError,
			status: err.status
		}
	}

	return {
		message: err.message || 'An unknown error occurred',
		status: err.status || 500
	}
}
