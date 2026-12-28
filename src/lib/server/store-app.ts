// A GoCommerce store's own Android app (the engine's store-app module): the file a shopper downloads
// at /app.apk on the store's host, and whether the footer offers it. Both go straight to the engine,
// as the sitemaps do (engine-sitemap.ts): the connector has no part in either.

/** What the footer draws: the app's version, when the engine names one, and its QR as an image address. */
export type StoreApp = { version: string | null; qr: string | null }

const TTL_MS = 60_000
const MAX_STORES = 1000
// An engine-drawn QR is a few kilobytes. Anything far larger is not one, and would sit in every page.
const MAX_QR_BYTES = 64_000
const offers = new Map<string, { at: number; offer: Promise<StoreApp | null> }>()

const trimmed = (engine: string) => engine.replace(/\/+$/, '')

/**
 * The engine's answer to GET /x/store-app, shaped for the footer, or null when it offers nothing:
 * no stored build, the footer switch off, or a body that is not what the module answers.
 * The QR becomes a data: address (the page's CSP allows data: images), so the browser asks nothing
 * more of the engine, and an <img> never runs what an SVG might carry.
 */
export function storeAppOffer(body: unknown): StoreApp | null {
	const raw = body as Record<string, unknown> | null | undefined
	// The engine wraps the fields in a `data` envelope, as it does every answer; a bare body reads the same.
	const answer = (raw && typeof raw.data === 'object' && raw.data !== null ? raw.data : raw) as Record<string, unknown> | null | undefined
	if (answer?.available !== true || answer?.footer !== true) return null
	const svg = typeof answer.qr_svg === 'string' ? answer.qr_svg.trim() : ''
	const qr = /^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg) && svg.length <= MAX_QR_BYTES ? `data:image/svg+xml,${encodeURIComponent(svg)}` : null
	const version = typeof answer.version === 'string' && /^[\w.+-]{1,32}$/.test(answer.version) ? answer.version : null
	return { version, qr }
}

/**
 * Whether this store's footer offers its app. Asked on every page, so it is remembered per store for
 * a minute, and given 1.5 s: an engine that is slow or down shows no app rather than holding the page.
 */
export function storeApp(engine: string | undefined, store: string | undefined, fetchFn: typeof fetch = fetch): Promise<StoreApp | null> {
	if (!engine || !store) return Promise.resolve(null)
	const hit = offers.get(store)
	if (hit && Date.now() - hit.at < TTL_MS) return hit.offer
	const offer = fetchFn(`${trimmed(engine)}/x/store-app`, {
		headers: { accept: 'application/json', 'x-store': store },
		signal: AbortSignal.timeout(1500)
	})
		.then(async (res) => (res.ok ? storeAppOffer(await res.json()) : null))
		.catch(() => null)
	if (offers.size >= MAX_STORES) offers.clear()
	offers.set(store, { at: Date.now(), offer })
	return offer
}

/** Forgets every remembered answer. For tests. */
export const forgetStoreApps = () => offers.clear()

// What of the engine's answer reaches the shopper. Nothing else: its cookies and its own
// framing are not this host's to pass on.
const PASSED = ['content-type', 'content-disposition', 'content-length', 'cache-control', 'etag', 'last-modified']

/**
 * The store's APK from the engine, streamed through without being held here: a build is tens of
 * megabytes. A 302 to the file's storage address is followed here, so the shopper's browser stays on
 * the store's host. Anything but the file is a plain 404, so a store with no build, or an engine
 * without the module, looks like any missing page.
 */
export async function storeAppDownload(engine: string | undefined, store: string, fetchFn: typeof fetch = fetch): Promise<Response> {
	const missing = () =>
		new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
	if (!engine) return missing()
	let answer: Response
	try {
		answer = await fetchFn(`${trimmed(engine)}/x/store-app/app.apk`, {
			// Identity, so the length the engine states is the length of what is passed on: fetch would
			// otherwise undo a compression and leave a content-length that no longer matches.
			headers: { 'x-store': store, 'accept-encoding': 'identity' },
			redirect: 'follow'
		})
	} catch (error) {
		console.error('Failed to fetch the store app:', error)
		return new Response('App unavailable', { status: 502, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
	}
	if (!answer.ok || !answer.body) {
		await answer.body?.cancel()
		return missing()
	}
	const headers = new Headers()
	for (const name of PASSED) {
		const value = answer.headers.get(name)
		if (value) headers.set(name, value)
	}
	// A file followed to its storage address comes back with the bucket's generic type and no name.
	// Android installs from the type, and the shopper's downloads list shows the name.
	if (!/android\.package-archive/.test(headers.get('content-type') ?? '')) headers.set('content-type', 'application/vnd.android.package-archive')
	if (!headers.has('content-disposition'))
		headers.set('content-disposition', `attachment; filename="${store.replace(/[^\w.-]+/g, '-') || 'app'}.apk"`)
	return new Response(answer.body, { status: 200, headers })
}
