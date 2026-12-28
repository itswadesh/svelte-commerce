import { error } from '@sveltejs/kit'
import { layoutServer } from '$lib/core/load-functions/index.js'
import { resolveStorefrontTheme } from '$lib/theme/index.js'
import { publishedCmsSlugs, publishedCmsTitles } from '$lib/components/common/cms-pages.js'
import { publishedThemeSettings } from '$lib/composer/theme-settings.js'
import { chromePreview, fetchChrome, withChromeMenus } from '$lib/composer/site-chrome.js'
import { gocommerceEngine, gocommerceEngineInside, gocommerceStore } from '$lib/server/gocommerce'
import { tradeOffer } from '$lib/server/trade-portal'
import { storeApp } from '$lib/server/store-app'
import { pluginOn } from '$lib/server/store-plugins'
import { googleFontCss, latinFontFiles } from '$lib/server/font-css'
import { sameOriginFontCss } from '$lib/fonts'
import { logoShape } from '$lib/server/logo-shape'
import { themeFontsHref } from '$lib/composer/theme-tokens.js'
import { withStreetFaces } from '$lib/theme/default/street-faces.js'
import { withLayoutOptions } from '$lib/theme/layouts/index.js'
import { withThemeOptions } from '$lib/theme/registry.js'
import { services } from 'kitcommerce.config'
import { endThemePreview, previewThemeSettings, themePreviewFrom } from '$lib/server/theme-preview'
import { signedInFromMeCookie } from '$lib/core/utils/session-cookie'
import { endFestivalPreview, festivalLook, festivalPreview, festivalPreviewFrom, type FestivalManifest } from '$lib/server/festival'
import { editorOrigin } from '$lib/composer/editor-bridge'

const NO_TRADE = { companies: false, dealers: false }

export async function load(event: any) {
	// No store maps to this domain (flagged in hooks). Render the app's 404 page instead of a 500.
	if (event.locals?.storeNotFound) {
		throw error(404, 'Store not found')
	}
	// A `litekart_store_id` cookie makes hooks skip the domain lookup, so a visitor holding one for a
	// store that is gone (or that never existed: the cookie predates its host being resolved) only
	// finds out here, when layoutServer loads the store by that id. Same 404 as the flag above, read
	// structurally for the same reason hooks does: connectors reject with plain `{ message }` objects.
	//
	// A preview of the header or footer (the theme editor's `preview_page`) is read from the request
	// itself rather than event.url, for the reason the theme settings key on the Host header: this
	// load would otherwise re-run on every query change. Read once, it lasts the editor frame's
	// whole visit, which is what a preview of every page's header wants.
	const host = event.request?.headers?.get('host') ?? ''
	const preview = event.request?.url ? chromePreview(new URL(event.request.url)) : null
	// A theme preview the panel opened in its own tab (theme-preview.ts): its key, from this browser's
	// cookie, stands in for the published theme settings on every page of the visit.
	const themeKey = event.cookies ? themePreviewFrom(event.cookies) : null
	// Festival Mode's private preview (festival.ts): its key from the address or this browser's cookie.
	const festivalKey = event.cookies && event.request?.url ? festivalPreviewFrom(event) : null
	const storeId = gocommerceStore(host.replace(/:\d+$/, ''))
	const liveFestival = () => pluginOn('festival').then((on) => (on ? festivalLook(gocommerceEngine(), storeId) : null))
	// Everything this load asks the engine for goes out at once: each is remembered per host for
	// half a minute or a minute, so a quiet store's visitor mostly meets them all cold, and awaiting
	// the page list and the trade offer after the rest put two more engine round trips in front of
	// every page's first byte.
	const [data, previewedSettings, chrome, cmsPages, cmsTitles, trade, app, festivalRead] = await Promise.all([
		layoutServer(event).catch((e: unknown) => {
			const message = (e as { message?: string } | null | undefined)?.message || ''
			if (/not found|404/i.test(message)) throw error(404, 'Store not found')
			throw e
		}),
		// The store's colours, fonts and rounding from the theme editor, for every page. Keyed on the
		// Host header rather than event.url, which would make this load re-run on every query change.
		themeKey ? previewThemeSettings(services as object, themeKey) : publishedThemeSettings(services as object, host),
		// The header and footer the shop set in the theme editor (GoCommerce D131), for every page.
		fetchChrome(services as object, host, preview),
		// Which CMS-backed policy pages this store actually publishes, so the footer never links one
		// that 404s — a page the store has only drafted included. Remembered per host for a minute,
		// and empty when the backend has no CMS.
		publishedCmsSlugs(host),
		// The merchant's own titles for those pages, from the same remembered list: no extra request.
		publishedCmsTitles(host),
		// Whether the footer offers the trade account and the dealer form: only while the store has
		// B2B switched on (GoCommerce D580), so a retail shop never shows a trade link.
		pluginOn('b2b').then((on) => (on ? tradeOffer(gocommerceEngine(), gocommerceStore(host.replace(/:\d+$/, ''))) : NO_TRADE)),
		// Whether the footer offers the store's Android app: only once it has a build and the footer
		// switch is on. Remembered per store for a minute and given 1.5 s, so it never holds a page long.
		storeApp(gocommerceEngine(), gocommerceStore(host.replace(/:\d+$/, ''))),
		// The festive look live now (GoCommerce ext/festival), asked only while the store has it switched
		// on, so a store without it makes no request and draws nothing; a preview asks with its key.
		festivalKey ? festivalPreview(gocommerceEngine(), storeId, festivalKey) : liveFestival()
	])
	// A key the engine refused (expired, another store's) ends the preview: the visit is the live store.
	let festival: FestivalManifest | null = festivalRead === false ? null : festivalRead
	const festivalPreviewing = !!festivalKey && festivalRead !== false
	if (festivalKey && !festivalPreviewing) {
		endFestivalPreview(event)
		festival = await liveFestival()
	}
	if (festivalPreviewing) {
		try {
			// Only this visitor's: never kept by a cache, never indexed.
			event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' })
		} catch {
			// Already set by the page's own load, or by the theme preview below.
		}
		// The panel that framed the preview may frame it, and only it: a key the engine accepted is what
		// lets the address name an editor at all.
		const editor = editorOrigin(new URL(event.request.url).searchParams.get('editor'))
		if (editor) {
			try {
				event.setHeaders({ 'content-security-policy': `frame-ancestors ${editor}` })
			} catch {
				// Already set.
			}
		}
	} else if (festival) {
		// A kept copy of this page must not outlive the festive look (html-cache.ts reads this).
		try {
			event.setHeaders({ 'x-page-expires': String(Math.min(festival.next ?? Infinity, festival.endsAt)) })
		} catch {
			// Already set.
		}
	}
	// A key the engine refused (expired, unknown) ends the preview: the visit is the published store.
	let themeSettings = previewedSettings
	const themePreview = !!themeKey && previewedSettings !== null
	if (themeKey && !themePreview) {
		endThemePreview(event)
		themeSettings = await publishedThemeSettings(services as object, host)
	}
	if (themePreview) {
		try {
			// Only this visitor's: never kept by a cache, never indexed.
			event.setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' })
		} catch {
			// Already set by the page's own load.
		}
	}
	// The editor's origin, when this is a preview of the header or footer the engine accepted: it
	// may frame the page, and only it, and its drafts redraw the part (ChromeEditorBridge).
	// The theme editor's fonts, written into the page rather than linked (font-css.ts). Remembered
	// for a day per address, so only a font's first visitor waits on Google, for at most 1.5 s.
	const chromeEditor = preview?.editor && chrome[preview.page]?.preview ? { origin: preview.editor, part: preview.page } : null
	if (chromeEditor) {
		try {
			event.setHeaders({ 'content-security-policy': `frame-ancestors ${chromeEditor.origin}` })
		} catch {
			// Already set by the page's own load.
		}
	}
	const theme = resolveStorefrontTheme(data?.store, host, themeSettings)
	event.locals.storefrontTheme = theme.name
	// The default theme's own faces fill what the store left unset (theme/default/street-faces.ts),
	// after the theme is resolved, so a premium layout's signature is read from the store's own choice.
	themeSettings = withStreetFaces(themeSettings, theme)
	const fontsHref = themeFontsHref(themeSettings)
	// The logo's real shape, so the header draws it at its own width from the first paint
	// (logo-shape.ts). Read alongside the fonts: neither waits on the other.
	const [fontsCss, logo] = await Promise.all([
		// The font files from the store's own address (src/lib/fonts.ts), never Google's.
		fontsHref ? googleFontCss(fontsHref).then(sameOriginFontCss) : '',
		logoShape(data?.store?.logo, {
			fetcher: event.fetch,
			base: event.url?.origin,
			// Where a logo normally lives: the store itself (the engine behind its proxy path), the engine,
			// and the store's picture CDN. Anything else private is not read.
			trustedHosts: [event.url?.host, gocommerceEngine(), gocommerceEngineInside(), data?.store?.plugins?.imageCdn?.url]
		})
	])
	const fontCss = fontsHref ? { href: fontsHref, css: fontsCss, preload: latinFontFiles(fontsCss) } : null
	return {
		...data,
		// A preview's draft may name another menu than the published one, which the connector put in
		// the store; the published choice is already there.
		store: preview ? withChromeMenus(data?.store, chrome) : data?.store,
		chrome,
		chromeEditor,
		theme,
		// A premium layout draws over the default theme only, and decides a few options for itself;
		// so does a store theme (its theme.json `options`: Aurum's two).
		themeSettings: theme.name === 'default' ? withLayoutOptions(themeSettings) : withThemeOptions(theme.name, themeSettings),
		themePreview,
		fontCss,
		logoShape: logo,
		cmsPages,
		cmsTitles,
		trade,
		storeApp: app,
		festival,
		// Whether the shopper is signed in, so the header draws their account from the first byte
		// instead of a guest's "Login" that the browser then swaps (nav.svelte). A yes or no only:
		// who they are stays in the browser's own cookie.
		signedIn: signedInFromMeCookie(event.cookies?.get('me'))
	}
}
