// Google Fonts, served from the store's own address.
//
// A theme's or a store's chosen Google font used to load from fonts.googleapis.com and
// fonts.gstatic.com, so every visitor's browser told Google it was there before they had agreed to
// anything. The storefront's server now fetches the stylesheet and the font files itself
// (routes/fonts) and the page asks only the store, so the font is the same, nothing waits on a
// cookie choice, and the text never re-wraps when a choice is made.

const GOOGLE_CSS = 'https://fonts.googleapis.com/css2?'
const GOOGLE_FILES = 'https://fonts.gstatic.com/'

/** Where the page asks for a Google Fonts stylesheet: the store's own /fonts/css2. */
export const FONT_CSS_PATH = '/fonts/css2'
/** Where the page asks for a Google font file: the store's own /fonts/gstatic/. */
export const FONT_FILE_PATH = '/fonts/gstatic/'

/** A Google Fonts css2 address as the store serves it; any other address is left as it is. */
export function sameOriginFontsHref(href: string): string
export function sameOriginFontsHref(href: string | null | undefined): string | null | undefined
export function sameOriginFontsHref(href: string | null | undefined) {
	return href?.startsWith(GOOGLE_CSS) ? FONT_CSS_PATH + '?' + href.slice(GOOGLE_CSS.length) : href
}

/** The Google Fonts css2 address behind the store's own, or '' when the query is not one. */
export function googleFontsHref(search: string): string {
	const query = search.replace(/^\?/, '')
	// css2 asks for faces by family= and display=, nothing else; a long query is not a font list.
	if (!query || query.length > 1500 || !/^family=/.test(query)) return ''
	return GOOGLE_CSS + query
}

/** A Google Fonts stylesheet with its font files pointed at the store's own address. */
export function sameOriginFontCss(css: string): string {
	return css.replaceAll(GOOGLE_FILES, FONT_FILE_PATH)
}

// The only files fetched on a shopper's behalf: Google's font files, by the path its stylesheets
// name (s/<family>/v<n>/<file>.woff2), so the route cannot be pointed anywhere else.
const FONT_FILE = /^s\/[a-z0-9]+\/v\d+\/[\w-]+\.(woff2|woff|ttf)$/
// Google also names some files by kit (l/font?kit=…&skey=…&v=v24) rather than by path; a stylesheet
// that did so cost Hearth its body face behind a 404 (phase 1 audit, 28 Dec 2026).
const KIT_FILE = /^l\/font\?kit=[\w-]{8,200}(&skey=[0-9a-f]{8,40})?(&v=v\d{1,4})?$/

/**
 * The fonts.gstatic.com address of a font file the store serves, or '' when the path is not one.
 * `search` is the query the request came with, which only a kit file carries.
 */
export function googleFontFile(path: string, search = ''): string {
	if (FONT_FILE.test(path)) return GOOGLE_FILES + path
	const kit = path + search
	return path === 'l/font' && KIT_FILE.test(kit) ? GOOGLE_FILES + kit : ''
}
