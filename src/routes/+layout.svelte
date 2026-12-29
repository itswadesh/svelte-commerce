<script lang="ts">
	import '../app.css'
	import { Toaster } from '$lib/components/ui/sonner/index.js'
	import '$lib/theme/default/street.css'
	import { themeLayout } from '$lib/theme/layouts/index.js'
	import { loadThemeStyles, loadedThemeStyles, themePackage } from '$lib/theme/registry.js'
	import { getThemeFontsUrl, preloadsInter, themeBarColor } from '$lib/theme/index.js'
	import interLatin from '$lib/assets/fonts/inter-latin.woff2?url'
	import { sameOriginFontsHref } from '$lib/fonts'
	import { setUserState } from '$lib/core/stores/index.js'
	import KlaviyoConsent from '$lib/components/common/klaviyo-consent.svelte'
	import StoreHeaderCode from '$lib/components/common/store-header-code.svelte'
	import { splitHeaderCode } from '$lib/store-scripts'
	import AdTags from '$lib/components/common/ad-tags.svelte'
	import ChatWidget from '$lib/components/common/chat-widget.svelte'
	import { PRIVATE_QUERY, siteAnalytics } from '$lib/ad-tags'
	import Attribution from '$lib/components/common/attribution.svelte'
	import ConsentBanner from '$lib/components/common/consent-banner.svelte'
	import GoogleStoreWidget from '$lib/components/google/google-store-widget.svelte'
	import { navigating } from '$app/stores'
	import { page, updated } from '$app/state'
	import { themeFontsHref, themeTokenCss } from '$lib/composer/theme-tokens.js'
	import { storeThemeColor } from '$lib/pwa/manifest'
	import { toast } from 'svelte-sonner'
	import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation'
	import { browser, dev } from '$app/environment'
	import { carryMembersPrices, keepSession, membersPricesOn } from '$lib/core/utils/session-cookie'
	import { services } from 'kitcommerce.config'
	import { Loader } from '@lucide/svelte'
	import { type Snippet } from 'svelte'
	import type { StoreData } from '$lib/core/types/index.js'
	import { ColorPalette } from '$lib/core/components/index.js'
	import StoreFont from '$lib/components/common/store-font.svelte'
	import StorePalette from '$lib/components/common/store-palette.svelte'
	import { guardStorePalette } from '$lib/components/common/store-palette-guard.js'
	import { rememberTaps, startRouteTransition } from '$lib/motion/route-transition'
	import ChromeEditorBridge from '$lib/composer/ChromeEditorBridge.svelte'
	import ThemePreviewBar from '$lib/components/common/theme-preview-bar.svelte'
	import FestivalBand from '$lib/components/festival/festival-band.svelte'
	import type { FestivalManifest } from '$lib/server/festival'
	import { allowEarlyPictures } from '$lib/core/components/image/lazy-img.svelte'
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'

	interface LayoutData {
		store: StoreData
		theme?: {
			name: string
			source: 'admin' | 'default'
			available: string[]
			layout?: string | null
		}
		timestamp: number
		/** The theme editor's published colours, fonts and rounding (GoCommerce D127), or null. */
		themeSettings?: Record<string, unknown> | null
		fontCss?: { href: string; css: string; preload?: string[] } | null
		/** The theme editor framing a preview of the header or footer (GoCommerce D131), or null. */
		chromeEditor?: { origin: string; part: 'header' | 'footer' } | null
		/** A theme preview the panel opened in its own tab, for this browser alone (theme-preview.ts). */
		themePreview?: boolean
		/** Festival Mode's live look, or a private preview of one (GoCommerce ext/festival), or null. */
		festival?: FestivalManifest | null
		error?: string
	}
	let { children, data }: { children: Snippet; data: LayoutData } = $props()
	const storeIcon = $derived(data?.store?.favicon || data?.store?.logo)
	setUserState()
	allowEarlyPictures()

	// The app is running: press again the buttons tapped before it was (app.html), in order.
	$effect(() => {
		const w = window as unknown as { __earlyTap?: EventListener; __earlyTaps?: HTMLElement[] }
		if (w.__earlyTap) document.removeEventListener('click', w.__earlyTap, true)
		const taps = w.__earlyTaps ?? []
		w.__earlyTaps = []
		for (const b of taps) {
			b.removeAttribute('data-early-tap')
			if (b.isConnected) b.click()
		}
	})

	// Every page change crossfades; opening a product morphs its image. See route-transition.ts.
	$effect(() => rememberTaps())
	onNavigate((navigation) => {
		// Land at the top the moment the new page is in the DOM, ahead of the crossfade's snapshot of
		// it. The `afterNavigate` reset below waits for the product page's own `?variant_id=` reload
		// (~600ms on a phone), so a product opened from down a listing showed its bottom, then jumped.
		// Back keeps its position: the listing restores it in its own `afterNavigate`.
		if (navigation.type !== 'popstate') {
			const land = () => landAt(navigation.to?.url.pathname)
			navigation.complete.then(land, land)
		}
		return startRouteTransition(navigation)
	})

	const themeName = $derived(data?.theme?.name || 'default')

	// A navigation that changes the page, not just its query string.
	const isCrossRouteNavigation = $derived(!!$navigating && $navigating.to?.url.pathname !== $navigating.from?.url.pathname)

	// Second carrier for the active theme, on <html>. Portalled overlays — every bits-ui dialog,
	// sheet, drawer, popover, dropdown and tooltip — attach to `document.body`, which sits above the
	// shell below, so without this they resolve the `:root` fallback palette, radius and font
	// instead of this theme's. hooks.server.ts stamps the same value during SSR; this keeps <html>
	// in step when the theme changes client-side. The shell keeps its own attribute.
	$effect(() => {
		document.documentElement.setAttribute('data-theme', themeName)
	})

	// store-palette.svelte and store-font.svelte apply the merchant's admin-set palette and body
	// font as inline custom properties on `document.querySelector('[data-theme]')` — which, now
	// that <html> carries the attribute too, resolves to <html> rather than the shell. Values
	// inherited from <html> lose to the shell's own `[data-theme='…']` block, which declares the
	// same token names, so re-project whatever those components set on <html> onto the shell. The
	// page and the portals then read one palette instead of two.
	let shell: HTMLDivElement | null = $state(null)

	$effect(() => {
		const el = shell
		if (!el) return
		const root = document.documentElement
		let applied: string[] = []
		const project = () => {
			const next: string[] = []
			for (let i = 0; i < root.style.length; i++) {
				const name = root.style[i]
				if (!name.startsWith('--')) continue
				el.style.setProperty(name, root.style.getPropertyValue(name))
				next.push(name)
			}
			for (const name of applied) {
				if (!next.includes(name)) el.style.removeProperty(name)
			}
			applied = next
		}
		project()
		// Those components own their own effects, so react to their writes rather than racing them.
		const observer = new MutationObserver(project)
		observer.observe(root, { attributes: true, attributeFilter: ['style'] })
		return () => {
			observer.disconnect()
			for (const name of applied) el.style.removeProperty(name)
		}
	})

	// Themes built on the section library keep their look in the API and ship it on the store
	// payload. Inlining it here means the theme's CSS is already in the SSR head — no extra
	// request and nothing cross-origin blocking first paint, which a linked API stylesheet would.
	// The tag name is split on purpose: Svelte's preprocessor treats any literal `<style>` in the
	// file as this component's own stylesheet, even inside a string, and tries to compile it.
	const STYLE_OPEN = '<sty' + 'le id="theme-css">'
	const STYLE_CLOSE = '</sty' + 'le>'
	const themeStyleTag = $derived(data?.store?.themeCss ? STYLE_OPEN + data.store.themeCss + STYLE_CLOSE : '')

	// The merchant palette, in the SSR head rather than applied after hydration. StorePalette writes
	// the same custom properties onto the shell in an effect, so until this existed the storefront
	// painted the theme palette first and visibly flipped to the brand one once JavaScript ran —
	// most obvious on muted surfaces and on every primary button. Emitting it here means the first
	// paint is already correct; StorePalette still runs, so a runtime palette change keeps working.
	const paletteStyleTag = $derived.by(() => {
		if ((data?.theme?.name || 'default') !== 'default') return ''
		const vars = data?.store?.cssVariables ?? {}
		const declarations = Object.entries(guardStorePalette(vars as Record<string, unknown>))
			.map(([key, value]) => key + ': ' + value + ';')
			.join(' ')
		if (!declarations) return ''
		// Doubled attribute selector on purpose: Tailwind 3 emits its @layer base rules as plain,
		// unlayered CSS, so the theme block and this one would tie on specificity and the winner would
		// depend on stylesheet order — which differs between the dev server and a production build.
		// (0,2,0) settles it, and matches what StorePalette already does with inline styles.
		return STYLE_OPEN.replace('theme-css', 'store-palette') + "[data-theme='default'][data-theme] { " + declarations + ' }' + STYLE_CLOSE
	})

	// The theme editor's published tokens (GoCommerce ext/layouts, D127): over the theme and the store
	// palette, in the SSR head so the first paint is already right. A preview of the home page draws
	// its draft's tokens itself (PageComposer), and the published ones are left out there, so a token
	// the draft cleared does not show through. A product or collection template's preview carries no
	// tokens of its own (D128), so it keeps the published ones like any other page.
	const publishedTokens = $derived.by(() => {
		const layout = (page.data as { layout?: { preview?: boolean; page?: string } } | undefined)?.layout
		return layout?.preview && (layout.page ?? 'home') === 'home' ? null : (data?.themeSettings ?? null)
	})
	const tokenStyleTag = $derived.by(() => {
		const css = themeTokenCss(publishedTokens)
		return css ? STYLE_OPEN.replace('theme-css', 'theme-tokens') + css + STYLE_CLOSE : ''
	})
	const tokenFontsUrl = $derived(themeFontsHref(publishedTokens))
	// A premium theme's whole look (src/themes/<id>): from the tokens on show, a home preview's
	// draft included, and only over the default theme, whose components carry the layout's hooks.
	// The theme resolver (resolveStorefrontTheme) decides it once per visit, from what the engine names;
	// only the editor's home draft preview, which may carry other tokens, is read here.
	const shownLayout = $derived.by(() => {
		if (themeName !== 'default') return null
		const layout = (page.data as { layout?: { preview?: boolean; page?: string; themeSettings?: Record<string, unknown> } } | undefined)?.layout
		if (layout?.preview && (layout.page ?? 'home') === 'home' && !data?.themePreview) return themeLayout(layout.themeSettings ?? null) ?? data?.theme?.layout ?? null
		return data?.theme?.layout ?? null
	})
	// The theme package on show: that layout, or a store theme of its own (Garden Bazaar, Aurum).
	const shownPackage = $derived(shownLayout ?? themePackage({ name: themeName }))
	// Its styles (src/themes/<id>/styles.css), which +layout.ts loaded for the store's own theme. A
	// home draft previewing another layout fetches its styles here.
	let layoutStylesLoaded = $state(0)
	$effect(() => {
		const id = shownPackage
		if (id && !loadedThemeStyles(id)) void loadThemeStyles(id).then(() => layoutStylesLoaded++)
	})
	const layoutStyleTag = $derived.by(() => {
		void layoutStylesLoaded
		const css = loadedThemeStyles(shownPackage)
		return css ? STYLE_OPEN.replace('"theme-css"', `"theme-layout" data-theme-id="${shownPackage}"`) + css + STYLE_CLOSE : ''
	})
	// The same stylesheet, fetched by the server (font-css.ts), so the first paint waits on no third
	// origin. Only while it is the one this page wants: a preview's tokens keep the <link>.
	const tokenFontsTag = $derived(
		tokenFontsUrl && data?.fontCss?.href === tokenFontsUrl && data.fontCss.css
			? STYLE_OPEN.replace('theme-css', 'theme-fonts') + data.fontCss.css + STYLE_CLOSE
			: ''
	)
	const themeFontsUrl = $derived(getThemeFontsUrl(themeName))
	const headerScripts = $derived(data?.store?.plugins?.headerScripts)
	const headerCode = $derived(
		headerScripts?.active && headerScripts?.html && !data?.chromeEditor ? splitHeaderCode(String(headerScripts.html), page.url.origin) : { inert: '', code: '' }
	)
	const preloadInter = $derived(preloadsInter(themeName, publishedTokens))

	// Umami and Plausible, with the vendor's own snippet. Both count client-side navigation
	// themselves (Umami hooks pushState and replaceState, Plausible pushState and popstate). Like the
	// ad tags, neither loads while the address carries a credential: the first page view would send it. Once in, they stay: a script tag put in again would start a second tracker.
	// ponytail: a page that strips its credential with history.replaceState leaves page.url stale, so
	// they come in on the next navigation; reading location there would count that page too.
	const siteTags = $derived(siteAnalytics(data?.store?.plugins))
	// Added once the page is running, never written by the server: a script tag in the server's HTML
	// would be one the Content-Security-Policy does not trust, and one this page's code adds is
	// ('strict-dynamic', svelte.config.js). Both load deferred anyway.
	let siteTagsAllowed = $state(false)
	$effect(() => {
		if (!PRIVATE_QUERY.test(page.url.search)) siteTagsAllowed = true
	})

	// Mobile browsers paint their own chrome — the address-bar strip on Chrome for Android, the
	// status-bar backdrop once the storefront is installed — in a default grey unless the page names
	// a colour, so there was a visible seam above a header that is itself `bg-background`. Take the
	// merchant override when there is one so a custom palette moves the chrome with it, and fall back
	// to the theme value. Only the default theme is in scope; the others own their own backgrounds.
	// The same colour the installed app's manifest names (manifest.webmanifest).
	const themeColor = $derived(themeBarColor(themeName) ?? storeThemeColor(data?.theme?.name, publishedTokens, data?.store?.cssVariables))

	// Installable from the browser: the worker gives an offline page instead of the browser's error
	// (src/service-worker.ts). Not inside the store's Android app, which is already installed and
	// handles being offline itself, and not under `vite dev`, where there is no built worker.
	$effect(() => {
		if (dev || !('serviceWorker' in navigator) || /ShopNxApp/.test(navigator.userAgent)) return
		navigator.serviceWorker.register('/service-worker.js').catch(() => {})
	})

	// Stale-client protection, by the owner's rule (standards/pwa.md): look for a new deploy only
	// when the store comes back to the foreground — a tab shown again, a page restored from the
	// back/forward cache, the Android app resumed (its MainActivity fires `app-resume`) — and on
	// navigation. Never on a timer while it is on screen. When one is found:
	//  - the next in-app navigation is a full load instead of a client-side one
	//  - otherwise the page reloads, unless the shopper is typing; that waits for the next return
	$effect(() => {
		const check = () => {
			if (document.visibilityState !== 'visible') return
			// Already known from an earlier return the shopper was typing through: try again now.
			if (updated.current) return reloadForUpdate()
			updated.check().catch(() => {})
		}
		const restored = (e: PageTransitionEvent) => e.persisted && check()
		document.addEventListener('visibilitychange', check)
		document.addEventListener('app-resume', check)
		window.addEventListener('pageshow', restored)
		return () => {
			document.removeEventListener('visibilitychange', check)
			document.removeEventListener('app-resume', check)
			window.removeEventListener('pageshow', restored)
		}
	})
	// The session token into this server's HttpOnly cookie, from where an older connector left it, and
	// its expiry slid about once a day (keepSession). Once per page, after it is drawn.
	$effect(() => {
		keepSession(services)
	})
	beforeNavigate((nav) => {
		if (updated.current && nav.to?.url && !nav.willUnload) {
			location.href = nav.to.url.href
		}
	})

	$effect(() => {
		if (updated.current) reloadForUpdate()
	})

	// Effects run in the browser only, where the connector's own flag is per shopper.
	$effect.pre(() => carryMembersPrices(services, data?.store))

	let reloading = false
	function reloadForUpdate() {
		const field = document.activeElement
		if (reloading || (field instanceof HTMLElement && (field.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)))) return
		reloading = true
		toast('Updating to the latest version')
		setTimeout(() => location.reload(), 600)
	}

	// The last path this session settled on, so a change of page can be detected without trusting
	// the navigation's own `from`.
	let landedPath = ''

	// Also re-check on every navigation so a stale webview updates promptly.
	afterNavigate(({ to, type }) => {
		if (browser) updated.check()
		if (!browser) return

		// The first page load is not a change of page. afterNavigate also fires when the app hydrates,
		// seconds after the HTML is readable on a slow phone, and sending the window to the top then
		// threw away whatever the shopper had already scrolled: the home page jumped back up. The
		// browser has already placed a fresh load (or restored a reload), so only remember the path.
		if (type === 'enter') {
			landedPath = to?.url.pathname ?? ''
			return
		}

		// Land at the top when the page itself changes. SvelteKit normally handles this, but the
		// product page used to replace its URL with `?variant_id=…` (a `goto`) the moment it mounted, and
		// a variant pick still does — that navigation supersedes the one that brought the shopper in, so the scroll reset
		// never happens and its `afterNavigate` reports the product page as both `from` and `to`.
		// Tapping a product from halfway down a listing therefore dropped them halfway down the
		// product page. Comparing against the last settled path sidesteps that entirely.
		//
		// Query-only changes keep their position on purpose: those are the filter and variant updates.
		landAt(to?.url.pathname)
	})

	function landAt(path: string | undefined) {
		if (!path || path === landedPath) return
		landedPath = path

		// `behavior: 'instant'` is the other half of the fix. app.css sets `html { scroll-behavior: smooth }`, so a
		// plain scrollTo animates — and the product page replaces its URL (`?variant_id=…`) while that
		// animation is still running, which cancels it and leaves the shopper at the listing's offset.
		window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
	}

	// Origin serving product imagery — usually the LCP element and always a different host from
	// the document, so without a preconnect the browser pays DNS + TCP + TLS before the fetch can
	// even start (~100ms measured on a production storefront). Derived at runtime rather than
	// hardcoded so it follows whatever store/CDN this theme is deployed against. The Cloudflare
	// provider falls back to the image's own origin when no explicit CDN prefix is configured, so
	// fall back to a known store asset in that case.
	const imageCdnOrigin = $derived.by(() => {
		const cdn = data?.store?.plugins?.imageCdn
		if (!cdn?.active) return ''
		try {
			const source = cdn.url || data?.store?.logo || data?.store?.favicon
			if (!source) return ''
			return new URL(String(source)).origin
		} catch {
			return ''
		}
	})
</script>

<svelte:head>
	<!-- Read by hooks.client.ts before the first load runs (carryMembersPricesFromPage). -->
	{#if membersPricesOn(data?.store)}
		<meta name="members-prices" content="on" />
	{/if}
	<!-- No `crossorigin` here on purpose: the product <img> tags are non-CORS and would not reuse
	     a connection opened in the CORS pool. -->
	{#if imageCdnOrigin}
		<link rel="preconnect" href={imageCdnOrigin} />
	{/if}
	<!-- The store's own icon when it has one (D148), for the tab and a phone's home screen, at the
	     size each is drawn: an icon goes out as uploaded otherwise, and one store's 485 KB PNG took
	     the phone's main thread 200 ms to decode as the page opened (Lighthouse, 2026-12-14). -->
	<link rel="icon" href={storeIcon ? getImageCDNUrl(storeIcon, 64, 64) : '/favicon.png'} />
	<link rel="apple-touch-icon" href={storeIcon ? getImageCDNUrl(storeIcon, 180, 180) : '/favicon.png'} />
	<!-- Per store and per host (routes/manifest.webmanifest): what installing the store puts on a home screen. -->
	<link rel="manifest" href="/manifest.webmanifest" />
	{#if themeColor}
		<meta name="theme-color" content={themeColor} />
	{/if}
	<!-- No canonical here. A layout-level default cannot know whether the page below it already
	     emitted one, and the listing routes now pass an explicit `canonicalUrl` that preserves
	     ?page=N — so a default emitted here would ship a second, *conflicting* <link rel=canonical>
	     on every paginated listing and Google would discard both. Canonicals are owned per page:
	     SeoHeader routes get theirs from SeoHeader, the handful of hand-rolled <title> routes
	     render <Canonical /> ($lib/components/seo/canonical.svelte).
	     No default <meta name="description"> here either — the root head renders *before* the
	     page's, so a generic one would shadow the per-page description on every SeoHeader route. -->
	<!-- The same file src/app.css names, so the browser fetches it with the document instead of
	     after the inlined CSS has been parsed and text laid out. `crossorigin` even though it is
	     same-origin: fonts are always fetched in CORS mode, and a preload without it is not reused. -->
	{#if preloadInter}
		<link rel="preload" href={interLatin} as="font" type="font/woff2" crossorigin="anonymous" />
	{/if}
	<!-- A theme's or store's Google font comes from the store's own address (src/lib/fonts.ts), so
	     no visitor's browser asks Google for anything before, or without, a cookie choice. -->
	{#if themeFontsUrl}
		<link rel="preload" as="style" href={sameOriginFontsHref(themeFontsUrl)} />
		<link href={sameOriginFontsHref(themeFontsUrl)} rel="stylesheet" />
	{/if}
	{#if themeStyleTag}
		{@html themeStyleTag}
	{/if}
	{#if paletteStyleTag}
		{@html paletteStyleTag}
	{/if}
	{#if tokenFontsUrl}
		{#if tokenFontsTag}
			<!-- The font files themselves, started with the document (font-css.ts latinFontFiles). -->
			{#each data?.fontCss?.preload ?? [] as file (file)}
				<link rel="preload" href={file} as="font" type="font/woff2" crossorigin="anonymous" />
			{/each}
			{@html tokenFontsTag}
		{:else}
			<link href={sameOriginFontsHref(tokenFontsUrl)} rel="stylesheet" />
		{/if}
	{/if}
	{#if tokenStyleTag}
		{@html tokenStyleTag}
	{/if}
	<!-- The store's own code on its own pages (GoCommerce D527), never inside the panel's editor.
	     Only its inert tags (site verification <meta>, <link>, <style>) are in the server's HTML; its
	     scripts and pixels wait for the shopper's yes to marketing (store-header-code.svelte). -->
	{#if headerCode.inert}
		{@html headerCode.inert}
	{/if}
	{#if siteTagsAllowed && siteTags.umami}
		<script defer src={siteTags.umami.src} data-website-id={siteTags.umami.websiteId}></script>
	{/if}
	{#if siteTagsAllowed && siteTags.plausible}
		<script defer data-domain={siteTags.plausible.domain} src={siteTags.plausible.src}></script>
	{/if}
</svelte:head>

{#if browser && data?.chromeEditor}
	<ChromeEditorBridge editorOrigin={data.chromeEditor.origin} part={data.chromeEditor.part} />
{/if}

<ColorPalette />
<StorePalette />
<StoreFont />
<KlaviyoConsent storeData={data?.store} />
{#if headerCode.code}
	<StoreHeaderCode code={headerCode.code} />
{/if}
<GoogleStoreWidget widget={data?.store?.plugins?.googleStoreWidget} />
<!-- Google Analytics, Ads and Tag Manager too: core's GoogleAnalytics loaded them in the head of
     every page, before any cookie choice. -->
<AdTags plugins={data?.store?.plugins} />
<ChatWidget />
<!-- Where the shopper came from, for the store's own ads report (GoCommerce D168). -->
<Attribution plugins={data?.store?.plugins} />

<!-- <ThemeProvider /> -->

<!-- The premium theme's look, after every stylesheet in the head, where it sat in effect when it was
     part of the linked root stylesheet (docs/theme-architecture.md): rules that tie with the shared
     components' own go to the theme, as before. Not inside the shell, where it would count as a child
     for :first-child and sibling selectors. -->
{#if layoutStyleTag}
	{@html layoutStyleTag}
{/if}
<div bind:this={shell} class="light min-h-screen theme-{themeName}" data-theme={themeName} data-layout={shownLayout || undefined} data-theme-source={data?.theme?.source || 'default'}>
	<!-- Background/min-height wrapper only. NOT a <main>: every group layout renders its own
	     <main>, and nesting them ships duplicate main landmarks on all 55 routes. -->
	<div class="min-h-screen bg-background">
		{#if data?.themePreview}<ThemePreviewBar />{/if}
		{#if data?.festival}{#key data.festival.campaign + data.festival.revision}<FestivalBand look={data.festival} />{/key}{/if}
		<!-- Cross-route only. Filter, sort and pagination changes navigate to the same route, and this
		     overlay blurred the whole page behind a modal spinner for them, which said nothing about
		     which region was updating and blocked the controls the shopper had just used. Those
		     refinements now report progress on the grid itself. -->
		{#if isCrossRouteNavigation}
			<!-- Delayed spinner: fast navigations finish without a loader flash; only
			     navigations still pending after 700ms get the overlay. -->
			{#await new Promise((resolve) => setTimeout(resolve, 700)) then _}
				<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/10 backdrop-blur-sm" role="status">
					<div class="rounded-lg bg-card p-4">
						<Loader class="animate-spin" />
						<span class="sr-only">Loading</span>
					</div>
				</div>
			{:catch}
				<!-- Ignore any errors from the promise -->
			{/await}
		{/if}
		{@render children()}
	</div>
	<!-- Inside the wrapper on purpose: svelte-sonner renders where it is mounted, so out here it
	     used to paint every toast in the root fallback palette and font. -->
	<Toaster position="top-center" />
	<ConsentBanner />
</div>
