import { isReducedMotion } from './index'

// Wraps a SvelteKit navigation in a view transition: every page change crossfades, and opening a
// product morphs the card image into the product-page gallery (and back). See
// docs/superpowers/specs/2026-10-01-motion-layer-design.md §3.
//
// The morph name is set only here, never in markup: a duplicate `view-transition-name` aborts the
// whole transition, and a product page can hold its own gallery and a related card at once.
// app.css maps the attribute to the name: `[data-vt-morph] { view-transition-name: product-media }`.

export const MORPH_ATTR = 'data-vt-morph'

/** The part of SvelteKit's OnNavigate this needs; `type` stays a string so tests can pass 'enter'. */
export type RouteNavigation = {
	type: string
	from: { url: URL } | null
	to: { url: URL } | null
	complete: Promise<void>
}

const PRODUCT_PATH = /^\/products\/([^/]+)\/?$/

export function productSlugOf(pathname?: string): string | null {
	const match = pathname ? PRODUCT_PATH.exec(pathname) : null
	return match ? decodeURIComponent(match[1]) : null
}

export function shouldTransition(nav: RouteNavigation, doc: Document = document): boolean {
	if (typeof doc.startViewTransition !== 'function') return false
	if (nav.type === 'enter' || nav.type === 'leave') return false
	if (!nav.from || !nav.to) return false
	// Query and hash changes (filters, sort, pagination, ?variant_id, #reviews) keep their own
	// in-place busy states; a whole-page crossfade would fight them.
	return nav.from.url.pathname !== nav.to.url.pathname
}

function clearMorph(doc: Document) {
	for (const el of doc.querySelectorAll(`[${MORPH_ATTR}]`)) el.removeAttribute(MORPH_ATTR)
}

function mark(el: Element | null): boolean {
	if (!el) return false
	el.setAttribute(MORPH_ATTR, '')
	return true
}

// Both axes: a carousel moves slides sideways out of view, a scroll moves them off the top or bottom.
// An element out of view would fly in from off-screen, so it is never an end of the morph.
function onScreen(el: Element, win: Window | null): boolean {
	const box = el.getBoundingClientRect()
	return (
		box.width > 0 &&
		box.height > 0 &&
		box.bottom > 0 &&
		box.right > 0 &&
		box.top < (win?.innerHeight ?? Infinity) &&
		box.left < (win?.innerWidth ?? Infinity)
	)
}

// The last tap, so the morph starts from the picture the shopper touched. The same product can sit
// on a page twice (a card and the bag drawer, a reel over its own poster, Shop the look beside the
// grid); the first match in the document may be hidden under an overlay or far from the finger.
// A tap on a title link still finds its row's picture: the search walks up from the tapped element
// and takes the first matching picture inside the nearest ancestor that holds one.
let lastTap: { el: Element; at: number } | null = null
const TAP_FRESH_MS = 1500

export function rememberTaps(doc: Document = document): () => void {
	const onTap = (event: Event) => {
		if (event.target instanceof Element) lastTap = { el: event.target, at: Date.now() }
	}
	doc.addEventListener('click', onTap, true)
	return () => doc.removeEventListener('click', onTap, true)
}

function firstMatch(root: Element, slug: string, win: Window | null): Element | null {
	const matches = (el: Element) => (el as HTMLElement).dataset.vtProductMedia === slug && onScreen(el, win)
	if (root.matches('[data-vt-product-media]') && matches(root)) return root
	for (const el of root.querySelectorAll('[data-vt-product-media]')) if (matches(el)) return el
	return null
}

function cardFor(slug: string, doc: Document, origin?: Element | null): Element | null {
	for (let node = origin?.isConnected ? origin : null; node; node = node.parentElement) {
		const found = firstMatch(node, slug, doc.defaultView)
		if (found) return found
	}
	return firstMatch(doc.documentElement, slug, doc.defaultView)
}

function tapOrigin(): Element | null {
	const tap = lastTap
	lastTap = null
	return tap && Date.now() - tap.at < TAP_FRESH_MS ? tap.el : null
}

const galleryOf = (doc: Document) => {
	const el = doc.querySelector('[data-vt-gallery-primary]')
	return el && onScreen(el, doc.defaultView) ? el : null
}

// Starting a transition skips the running one, whose `finished` then settles late. Only the newest
// transition may clear names, or the old one strips the morph from the new one mid-flight.
let generation = 0

export function startRouteTransition(nav: RouteNavigation, doc: Document = document): Promise<void> | undefined {
	if (!shouldTransition(nav, doc)) return

	const mine = ++generation
	const toSlug = productSlugOf(nav.to?.url.pathname)
	const fromSlug = productSlugOf(nav.from?.url.pathname)
	const morph = !isReducedMotion()

	const origin = tapOrigin()
	clearMorph(doc)
	const hasSource = morph && (toSlug ? mark(cardFor(toSlug, doc, origin)) : fromSlug ? mark(galleryOf(doc)) : false)

	return new Promise((resolve) => {
		const transition = doc.startViewTransition!(async () => {
			resolve()
			// A failed or cancelled navigation still has to let the transition finish cleanly.
			await nav.complete.catch(() => {})
			clearMorph(doc)
			if (hasSource) mark(toSlug ? galleryOf(doc) : fromSlug ? cardFor(fromSlug, doc) : null)
		})
		const cleanUp = () => {
			if (mine === generation) clearMorph(doc)
		}
		transition.ready.catch(() => {})
		transition.finished.then(cleanUp, cleanUp)
	})
}
