/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { version } from '$service-worker'
import { OFFLINE_PAGE, swRoute } from '$lib/pwa/sw-rules'

// One worker per origin, and every store is its own host, so this worker and its cache only ever
// see one store. All it caches is the offline page, which names no store: pages, the bag, checkout,
// account and the engine's API always go to the network (sw-rules.ts says why each is left alone).
//
// The build's own files are not precached, against standards/pwa.md, on purpose: they are 965
// files, 1.8 MB even compressed, that every shopper would download on mobile data at the first visit
// and again on every deploy, and with no page ever served from cache they would buy nothing offline.
// The browser's HTTP cache already keeps the ones a shopper has loaded (immutable, hashed names).
// ponytail: precache `build` from $service-worker if pages ever get cached for offline browsing.

const sw = self as unknown as ServiceWorkerGlobalScope
// Named by the build, so a deploy installs a new worker with a new cache and drops the old one.
const CACHE = `store-${version}`
const PRECACHED = new Set([OFFLINE_PAGE])

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll([...PRECACHED]))
			// Safe to take over at once: no page is ever served from this cache, so an open tab keeps
			// loading its pages from the network exactly as before.
			.then(() => sw.skipWaiting())
	)
})

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
			.then(() => sw.clients.claim())
	)
})

sw.addEventListener('fetch', (event) => {
	const route = swRoute(event.request, sw.location.origin, PRECACHED)
	if (route === 'pass') return
	if (route === 'asset') {
		event.respondWith(caches.match(event.request).then((hit) => hit ?? fetch(event.request)))
		return
	}
	event.respondWith(fetch(event.request).catch(async () => (await caches.match(OFFLINE_PAGE)) ?? Response.error()))
})
