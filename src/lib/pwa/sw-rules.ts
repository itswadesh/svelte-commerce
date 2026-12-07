/**
 * What the service worker does with a request. Kept apart from the worker so the rules can be tested.
 *
 *  - `asset`: a file the worker precached at install (the offline page). It ships with the build and
 *    the cache is named by the build, so a cached copy is never stale.
 *  - `page`: a page load. Always from the network; the offline page only when the network fails.
 *    Pages are never cached: they carry the shopper's name, bag and session.
 *  - `pass`: everything else (the engine's API, the bag, checkout, account, pictures, other hosts),
 *    left to the browser untouched, so none of it is ever stored by the worker.
 */
export type SwRoute = 'asset' | 'page' | 'pass'

export type SwRequest = { method: string; mode: string; url: string; headers: { has(name: string): boolean } }

export const OFFLINE_PAGE = '/offline.html'

export function swRoute(request: SwRequest, origin: string, precached: ReadonlySet<string>): SwRoute {
	if (request.method !== 'GET') return 'pass'
	const url = new URL(request.url)
	if (url.origin !== origin) return 'pass'
	if (request.mode === 'navigate') return 'page'
	// A request that carries credentials of its own is personal, whatever its path.
	if (request.headers.has('authorization')) return 'pass'
	// The query is part of the match: a precached file asked for with one is a different response.
	if (!url.search && precached.has(url.pathname)) return 'asset'
	return 'pass'
}
