// A store's pages as a shopper who is not signed in sees them, kept for a few seconds.
//
// Every page was rendered afresh: the store, its theme, header, footer and the page's own data,
// each an engine round trip, put 300-700 ms in front of every first byte (Lighthouse, 2026-12-14).
// A page nobody can tell apart from the next visitor's is now kept for TTL and handed out as is.
//
// What keeps it from showing anyone the wrong page:
//  - The key is the host, the path, the store cookie and the language cookie, so one
//    store's page never answers another's address, nor a forged store cookie poison it.
//  - Only a visitor whose cookies are all on ALLOWED is served from it or stored in it. A session
//    (connect.sid), a basket or anything unknown skips it both ways, so a signed-in shopper, a
//    members-only price list or a trade account always gets a fresh page and never fills the cache.
//  - Only a plain 200 HTML page is stored: none that sets a cookie (bar the store cookie this server
//    sets from the host alone, which is dropped from the copy), says private or no-store, or carries
//    a Content-Security-Policy (a theme-editor preview sets one) or keeps itself out of search. Only an
//    address with no query is kept (so no preview, draft, editor or creator ?ref link, and nobody
//    can fill the cache with made-up queries), and only home, product, collection, category and content
//    pages: never order tracking, a basket, checkout or an account page.
//
// How it goes stale: it does not purge on the engine's events, because the storefront has no channel
// from the engine; a copy simply expires TTL after it was made. A price, stock, layout or settings
// change shows within TTL of being saved, on top of the half minute to a minute the layout's own
// store, theme and menu answers were already kept for. The basket and checkout read the engine
// themselves, so what a shopper pays is never a kept price.

const TTL = 30_000
// About 600 KB a page: at most some 60 MB.
const MAX_PAGES = 100
const MAX_BYTES = 1_500_000

// Cookies that change nothing about the page, or are part of the key. Anything else skips the cache.
const ALLOWED = /^(litekart_store_id|gc_lang|_ga|_gid|_gat|_gcl|_fbp|_fbc|_clck|_clsk|_hj|_ttp|_uetsid|_uetvid|__cf_bm|cf_clearance)/
// Only the pages every visitor sees alike: the home page, products, collections, categories and the
// store's own pages. Order tracking, a reminder's basket, a creator's figures, checkout and the
// account pages are never kept, whatever they answer.
const PAGES = /^\/($|(products|collections|categories|pages)\/[^/]+\/?$)/

type Page = { at: number; status: number; headers: [string, string][]; body: string }
const pages = new Map<string, Page>()

function cookieNames(header: string | null): string[] {
	return (header ?? '')
		.split(';')
		.map((part) => part.split('=')[0].trim())
		.filter(Boolean)
}

function cookieValue(header: string | null, name: string): string {
	for (const part of (header ?? '').split(';')) {
		const [key, ...rest] = part.split('=')
		if (key.trim() === name) return rest.join('=').trim()
	}
	return ''
}

/** The key a request's page is kept under, or null when this request must be rendered for itself. */
export function pageKey(request: Request): string | null {
	if (request.method !== 'GET' || request.headers.has('authorization')) return null
	if (!(request.headers.get('accept') ?? '').includes('text/html')) return null
	const url = new URL(request.url)
	if (!PAGES.test(url.pathname)) return null
	if (url.search) return null
	const cookie = request.headers.get('cookie')
	if (cookieNames(cookie).some((name) => !ALLOWED.test(name))) return null
	const host = request.headers.get('host') ?? url.host
	return [host, url.pathname, cookieValue(cookie, 'litekart_store_id'), cookieValue(cookie, 'gc_lang')].join('\n')
}

/** Whether a rendered page may be handed to the next visitor, and the headers it is kept with. */
function keepable(response: Response): [string, string][] | null {
	if (response.status !== 200) return null
	if (!(response.headers.get('content-type') ?? '').startsWith('text/html')) return null
	if (/private|no-store/i.test(response.headers.get('cache-control') ?? '')) return null
	if (response.headers.has('content-security-policy')) return null
	// A page the store keeps out of search (a draft, a sign-in wall) is nobody's to share.
	if (/noindex/i.test(response.headers.get('x-robots-tag') ?? '')) return null
	const setCookies = response.headers.getSetCookie()
	if (setCookies.some((c) => !c.startsWith('litekart_store_id='))) return null
	return [...response.headers].filter(([name]) => name !== 'set-cookie' && name !== 'content-length')
}

/**
 * The page for this request: a kept copy when there is a fresh one, else `render`'s, kept for the
 * next visitor when nobody could tell it from theirs. `x-page-cache` says which.
 */
export async function cachedPage(request: Request, render: () => Response | Promise<Response>, now = Date.now()): Promise<Response> {
	const key = pageKey(request)
	if (!key) return render()
	const hit = pages.get(key)
	if (hit && now - hit.at < TTL) {
		const headers = new Headers(hit.headers)
		headers.set('x-page-cache', 'hit')
		return new Response(hit.body, { status: hit.status, headers })
	}
	const response = await render()
	const headers = keepable(response)
	if (!headers) return response
	const body = await response.text()
	if (body.length <= MAX_BYTES) {
		pages.delete(key)
		pages.set(key, { at: now, status: response.status, headers, body })
		if (pages.size > MAX_PAGES) pages.delete(pages.keys().next().value as string)
	}
	const out = new Response(body, { status: response.status, headers: response.headers })
	out.headers.delete('content-length')
	out.headers.set('x-page-cache', 'miss')
	return out
}

/** Forget every kept page: for tests. */
export function forgetPages() {
	pages.clear()
}
