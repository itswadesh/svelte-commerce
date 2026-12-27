// A Google Fonts stylesheet, from the store's own address (src/lib/fonts.ts): the server asks
// Google, once a day per address (font-css.ts), and the font files it names are the store's too.
import type { RequestHandler } from './$types'
import { googleFontCss } from '$lib/server/font-css'
import { googleFontsHref, sameOriginFontCss } from '$lib/fonts'

export const GET: RequestHandler = async ({ url, fetch }) => {
	const href = googleFontsHref(url.search)
	if (!href) return new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=300' } })
	const css = await googleFontCss(href, fetch)
	// Google not answering costs the page its font, never a request from the shopper to Google:
	// an empty stylesheet leaves the theme's fallback face, and is asked for again in a few minutes.
	return new Response(css ? sameOriginFontCss(css) : '', {
		headers: {
			'content-type': 'text/css; charset=utf-8',
			'cache-control': css ? 'public, max-age=86400' : 'public, max-age=300'
		}
	})
}
