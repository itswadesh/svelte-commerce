// The product page's code, fetched while the shopper is still on a page that links to products.
//
// Without it the first tap into a product waited for the page's code to download before anything
// changed: about 110 KB of scripts the home page and the listings do not use, 1.3 s of a 2.3 s tap on
// Fast 3G with a 4x slower CPU (All In One Store, 23 Dec). Every deploy renames those files, and the
// store's Android app, which is resumed rather than reopened, met that first, slow tap after each.
// Now the browser fetches them once the page has finished loading and is idle, so the tap only waits
// for the product's data.
//
// Only once per visit, only when the page has a product link, and never on Save-Data.

const PRODUCT = /^\/products\/[^/?#]+\/?$/

let done = false

/** The product link whose page code to fetch, or null when there is none or it is already here. */
export function productLinkToPreload(doc: Pick<Document, 'querySelectorAll'>, here: string): string | null {
	if (PRODUCT.test(here)) return null
	for (const a of doc.querySelectorAll('a[href^="/products/"]')) {
		const href = a.getAttribute('href') ?? ''
		const path = href.split(/[?#]/)[0]
		if (PRODUCT.test(path)) return path
	}
	return null
}

// After the page's own pictures and scripts, so they keep the connection to themselves; but a home
// page full of pictures on a slow connection can take long to finish, so no more than LOAD_WAIT_MS.
const LOAD_WAIT_MS = 3000

function whenIdle(run: () => void) {
	let started = false
	const idle = () => {
		if (started) return
		started = true
		if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 2000 })
		else setTimeout(run, 500)
	}
	if (document.readyState === 'complete') return idle()
	window.addEventListener('load', idle, { once: true })
	setTimeout(idle, LOAD_WAIT_MS)
}

/** After each navigation: fetch the product page's code once, when this page links to a product. */
export function preloadProductPage(preload: (path: string) => Promise<void>) {
	if (done) return
	const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
	if (connection?.saveData) return
	whenIdle(() => {
		if (done) return
		// On a product page its code is already loaded.
		if (PRODUCT.test(location.pathname)) return void (done = true)
		const path = productLinkToPreload(document, location.pathname)
		if (!path) return
		done = true
		preload(path).catch(() => (done = false))
	})
}
