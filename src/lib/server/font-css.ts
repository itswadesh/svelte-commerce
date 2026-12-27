// A store's Google Fonts stylesheet, fetched once by the server and written into the page.
//
// As a <link>, fonts.googleapis.com was a render-blocking request to a third origin in front of every
// first paint: on mobile data it held FCP at 2.1 s where stores without a theme font paint at 1.3 s
// (2026-12-14, Lighthouse "render-blocking requests", ~760 ms). The stylesheet is only @font-face
// rules, the same for every visitor with a current browser, so the server asks for it once per
// address and the page carries it inline. The font files come from the store's own address
// (src/lib/fonts.ts, routes/fonts), with the stylesheet's own font-display=swap, so no shopper's
// browser asks Google for anything.

const GOOGLE = 'https://fonts.googleapis.com/css2?'
// Google answers each browser with the format it supports. Every browser this storefront supports
// takes WOFF2, so the server asks as a current Chrome does.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const TTL = 24 * 60 * 60 * 1000
const FAILED_TTL = 5 * 60 * 1000
const MAX = 200

const cache = new Map<string, { at: number; ttl: number; css: string }>()

/**
 * The stylesheet behind a Google Fonts css2 address, or '' when it is not one, or Google did not
 * answer in time: the page then keeps its <link>, as before. Only fonts.googleapis.com addresses are
 * fetched, so a store setting cannot point the server at anything else.
 */
export async function googleFontCss(href: string, fetcher: typeof fetch = fetch, now = Date.now()): Promise<string> {
	if (!href.startsWith(GOOGLE)) return ''
	const hit = cache.get(href)
	if (hit && now - hit.at < hit.ttl) return hit.css
	let css = ''
	try {
		const res = await fetcher(href, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(1500) })
		const body = res.ok ? await res.text() : ''
		// Written into a <style>, so nothing that could close it gets through.
		if (body.includes('@font-face') && !/<\/?style|<\/?script/i.test(body)) css = body.trim()
	} catch {
		// A slow or missing answer costs the page nothing: it keeps the <link>.
	}
	cache.delete(href)
	cache.set(href, { at: now, ttl: css ? TTL : FAILED_TTL, css })
	if (cache.size > MAX) cache.delete(cache.keys().next().value as string)
	return css
}

/**
 * The Latin files in a Google Fonts stylesheet, for the page to preload. Inline @font-face rules only
 * ask for a file once the browser lays out text, and on a home page whose <head> is 100 KB that came
 * after the first paint: on a hard reload the page drew in the fallback face, then re-wrapped in the
 * store's font (25 Dec 2026). A preload starts the file with the document. Only the Latin subset, which
 * every page uses; Google labels each rule with a comment naming its subset. At most `max` files.
 */
export function latinFontFiles(css: string, max = 2): string[] {
	const files: string[] = []
	for (const [, block] of css.matchAll(/\/\* latin \*\/\s*@font-face\s*\{([^}]*)\}/g)) {
		const url = /url\(((?:https:\/\/fonts\.gstatic\.com|\/fonts\/gstatic)\/[^)\s'"]+\.woff2)\)/.exec(block)?.[1]
		if (url && !files.includes(url)) files.push(url)
		if (files.length >= max) break
	}
	return files
}

/** Forget every kept stylesheet: for tests. */
export function forgetFontCss() {
	cache.clear()
}
