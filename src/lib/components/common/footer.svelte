<script lang="ts">
	import { ChevronDown, ShieldCheck, Lock, Truck, RefreshCw, Download, Link as LinkIcon } from '@lucide/svelte'
	import { version } from '$app/environment'
	import WhatsappChatButton from '$lib/core/components/plugins/whatsapp-chat-button.svelte'
	import { page } from '$app/state'
	import { TrustpilotPlugin } from '$lib/core/components/index.js'
	import { safeHtml } from '$lib/utils/safe-html.js'
	import { keepResolvableLinks, withoutBlogLinks, withoutRepeatedPages } from './cms-pages.js'
	import { footerCredit } from './powered-by.js'
	import { localPaymentIcon } from '$lib/core/connectors/payment-icons'
	import Newsletter from './newsletter.svelte'
	import FooterMenu from './footer-menu.svelte'
	import CookieSettingsLink from './cookie-settings-link.svelte'
	import LanguageSwitcher from './language-switcher.svelte'
	import Logo from '$lib/components/common/logo.svelte'
	import { Button } from '$lib/components/ui/button'
	import { resolveThemeContent } from '$lib/theme/index.js'
	import { chromeMenuItems, chromeSettings } from '$lib/composer/chrome-draft.svelte.js'
	import { footerColumns, footerView, shownFooterColumns } from '$lib/composer/site-chrome.js'

	// Derive store data to prevent unnecessary re-renders
	const storeData = $derived(page?.data?.store || {})
	// The store's footer menu: the one the shop chose in the theme editor's footer (D131), which the
	// connector files under `footer`, or a draft's choice while the editor is open.
	const footerMenu = $derived(chromeMenuItems('footer', storeData?.menu))
	// The footer the shop set in the theme editor, published or a draft; null leaves every part of
	// the footer the storefront's own, and so does each setting left empty.
	const chromeFooter = $derived.by(() => {
		const settings = chromeSettings('footer', page.data)
		return settings ? footerView(settings) : null
	})

	// The row used to be four hard-coded marks, so every store claimed Skrill and PayPal whether it
	// accepted them or not. Build it from the methods the store actually configures; a store with
	// none shows no row at all rather than four faint promises.
	const paymentMethodCards = $derived(
		(storeData?.paymentMethods ?? [])
			.filter((method: { active?: boolean }) => method?.active !== false)
			.map((method: { name?: string; code?: string; img?: string | null }) => ({
				src: method?.img || localPaymentIcon(method),
				alt: method?.name || method?.code || 'Payment method'
			}))
	)

	// The toggle the merchant sets is the answer. It used to be overridden to `true`, so a store that
	// had switched social links off still rendered whatever handles happened to be on the record.
	const socialSharing = $derived(storeData?.plugins?.socialSharingButtons)

	// The WhatsApp button floats over a bottom corner of a phone screen (80px up, 56px tall).
	// The last footer links cannot scroll out from under it, so the footer reserves that corner
	// whenever the button is shown — the same condition whatsapp-chat-button.svelte renders on.
	const whatsappShown = $derived(!!(storeData?.plugins?.whatsappChatButton?.active && storeData?.plugins?.whatsappChatButton?.phone))
	// Screen readers used to hear the raw config key — "linkedin", "twitter" — as the link name.
	const SOCIAL_NAMES: Record<string, string> = {
		twitter: 'X',
		facebook: 'Facebook',
		linkedin: 'LinkedIn',
		instagram: 'Instagram',
		telegram: 'Telegram',
		youtube: 'YouTube',
		whatsapp: 'WhatsApp',
		pinterest: 'Pinterest'
	}

	const footerSettings = $derived(storeData?.plugins?.footerSettings)
	const shouldCollapseOnMobile = $derived(footerSettings?.collapseOnMobile || false)

	let isExpanded = $state(false)

	const activeThemeName = $derived(page.data?.theme?.name ?? 'default')
	const themeContent = $derived(resolveThemeContent(activeThemeName, page.data?.store))
	const themeFooter = $derived(themeContent?.footer)

	// A vendor credit is a fact about the merchant's arrangement, not about this codebase, so it is
	// read from the store record and is simply absent when the store supplies none. It used to be a
	// hard-coded "Powered by Litekart" on every page of every store, true of that store or not.
	// Accepts either a plain string or `{ label, link }`.
	const credit = $derived(footerCredit((storeData as Record<string, any>)?.poweredBy, page.url.hostname, chromeSettings('footer', page.data)))
	const creditLabel = $derived(credit?.label)
	const creditLink = $derived(credit?.link)

	// The theme's footer columns are static copy, but five of their links point at CMS-authored
	// pages. On a store that never published them — or a backend with no CMS at all — every one of
	// those links landed on a bare 404, from the bottom of every page on the site. Only link what
	// the store actually serves; a column left with nothing but its heading is dropped too.
	const publishedCms = $derived(page?.data?.cmsPages ?? [])
	const blogOn = $derived(!!storeData?.plugins?.blog?.active)
	const themeFooterMenu = $derived(
		(themeFooter?.columns || [])
			.map((column) => ({
				name: column.title,
				items: [
					...withoutBlogLinks(
						keepResolvableLinks(
							(column.links || []).map((link) => ({ name: link.label, link: link.href })),
							publishedCms
						),
						blogOn
					),
					...(column.text || []).map((text) => ({ name: text }))
				]
			}))
			.filter((column) => column.items.length)
	)
	// The store's footer menu gets the same treatment: it can carry those five policy links too. Each
	// top-level link with links under it is a column, and the links with none share one more.
	const resolvableFooterMenu = $derived(
		footerColumns(footerMenu)
			.map((column) => ({ ...column, items: withoutBlogLinks(keepResolvableLinks(column.items, publishedCms), blogOn) }))
			.filter((column) => column.items.length)
	)
	const renderedFooterMenu = $derived(withoutRepeatedPages(shownFooterColumns<{ name?: string; items: any[] }>(resolvableFooterMenu, themeFooterMenu)))
	const footerDescription = $derived(
		chromeFooter?.about ?? (activeThemeName === 'default' ? storeData?.description : themeContent?.description || storeData?.description)
	)
	// Social links set in the theme editor's footer replace the plugin's; with none set there, the
	// plugin's switch decides, as before.
	const socialLinks = $derived(
		chromeFooter?.social.length
			? chromeFooter.social
			: socialSharing?.active
				? Object.entries(socialSharing || {})
						.filter(([key, url]) => !['active', 'position'].includes(key) && typeof url === 'string' && url)
						.map(([key, url]) => ({ key, url: url as string }))
				: []
	)
	const newsletterShown = $derived(!!page.data?.store?.plugins?.newsletter?.active && (chromeFooter?.newsletter ?? true))
	// The store's Android app, from the layout load (server/store-app.ts): null offers nothing.
	const storeApp = $derived(page.data?.storeApp as { version: string | null; qr: string | null } | null | undefined)
	const copyright = $derived(chromeFooter?.copyright ?? themeFooter?.copyright ?? '')
</script>

<div class="ed-footer-gap mt-5">
	{#if page.data?.themeParts?.Footer}
		{@const ThemeFooter = page.data.themeParts.Footer}
		<!-- A theme's own footer (src/themes/<id>/components.ts). The store's own name wins over the
		     theme's demo brand name. -->
		<ThemeFooter footer={themeFooter} description={themeContent.description} brandName={storeData?.name || themeContent.brandName} />
	{:else}
		{#if footerSettings?.active}
			<!-- Merchant HTML used to run edge-to-edge while the columns below sat on the rail, so the
			     two never lined up at any width. It shares the rail now. -->
			<div class="page-width w-full pb-4">
				<!-- Cleaned in step with the render, not awaited: an awaited block is empty in the server's
				     page and grows after hydration, which moved the whole footer on every load. -->
				{@html safeHtml(footerSettings.html)}
			</div>
		{/if}
		<!-- The footer used to re-declare the rail formula in its own <style> block, giving the single
		     content rail two definitions that could drift. `.page-width` from app.css is the one. -->
		<footer class={whatsappShown ? 'max-sm:pb-36' : ''} class:ed={activeThemeName === 'default'} aria-label="Site footer" data-build={version} data-wordmark={storeData?.name || undefined} style:--wordmark-chars={storeData?.name ? String(storeData.name).length : undefined}>
			<div class="page-width w-full xl:pb-2">
				{#if shouldCollapseOnMobile}
					<Button
						variant="ghost"
						aria-expanded={isExpanded}
						aria-controls="footer-collapsible"
						class="flex h-auto w-full items-center justify-between border-b bg-muted/30 p-4 md:hidden"
						onclick={() => (isExpanded = !isExpanded)}
					>
						<span class="text-sm font-bold">More about {storeData?.name}</span>
						<ChevronDown size={20} class="transition-transform duration-panel ease-standard {isExpanded ? 'rotate-180' : ''}" />
					</Button>
				{/if}

				<div id="footer-collapsible" class="overflow-hidden {shouldCollapseOnMobile ? (isExpanded ? '' : 'hidden md:block') : ''}">
					<div class="foot-top flex flex-col gap-8 py-8 md:gap-12 md:py-12 lg:flex-row lg:justify-between">
						<div class="foot-brand flex max-w-xs flex-col gap-3 sm:gap-4">
							<!-- No `variant="light"`: this footer has no dark background on any theme that
							     uses it, so white text was invisible on wine/organic (only the default
							     theme recolored it back). Logo's default renders text-foreground. -->
							<Logo loading="lazy" />

							{#if footerDescription}
								<div class="prose prose-sm text-muted-foreground">
									{@html safeHtml(footerDescription)}
								</div>
							{/if}

							{#if socialLinks.length}
								<!-- `-ml-2.5` pulls the first icon's padding back so the row still starts on the
								     logo's edge; the padding is what makes each 24px mark a 44px target. -->
								<div class="-ml-2.5 flex flex-wrap items-center gap-1">
									{#each socialLinks as { key, url }}
										{#if url}
											<a
												href={url}
												target="_blank"
												rel="noopener noreferrer"
												aria-label={SOCIAL_NAMES[key] ?? key}
												class="inline-flex items-center justify-center p-2.5 text-muted-foreground transition-colors hover:text-foreground"
											>
												{#if key == 'twitter'}
													<svg class="size-6" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"
														><title>X</title><path
															fill="currentColor"
															d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"
														/></svg
													>
												{:else if key == 'facebook'}
													<svg class="size-6" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"
														><title>Facebook</title><path
															fill="currentColor"
															d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"
														/></svg
													>
												{:else if key == 'linkedin'}
													<svg class="size-6" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50">
														<path
															fill="currentColor"
															d="M41,4H9C6.24,4,4,6.24,4,9v32c0,2.76,2.24,5,5,5h32c2.76,0,5-2.24,5-5V9C46,6.24,43.76,4,41,4z M17,20v19h-6V20H17z M11,14.47c0-1.4,1.2-2.47,3-2.47s2.93,1.07,3,2.47c0,1.4-1.12,2.53-3,2.53C12.2,17,11,15.87,11,14.47z M39,39h-6c0,0,0-9.26,0-10 c0-2-1-4-3.5-4.04h-0.08C27,24.96,26,27.02,26,29c0,0.91,0,10,0,10h-6V20h6v2.56c0,0,1.93-2.56,5.81-2.56 c3.97,0,7.19,2.73,7.19,8.26V39z"
														></path>
													</svg>
												{:else if key == 'instagram'}
													<svg class="size-6" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"
														><title>Instagram</title><path
															fill="currentColor"
															d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12"
														/></svg
													>
												{:else if key == 'telegram'}
													<svg class="size-6" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"
														><path
															fill="currentColor"
															d="M228.88,26.19a9,9,0,0,0-9.16-1.57L17.06,103.93a14.22,14.22,0,0,0,2.43,27.21L72,141.45V200a15.92,15.92,0,0,0,10,14.83,15.91,15.91,0,0,0,17.51-3.73l25.32-26.26L165,220a15.88,15.88,0,0,0,10.51,4,16.3,16.3,0,0,0,5-.79,15.85,15.85,0,0,0,10.67-11.63L231.77,35A9,9,0,0,0,228.88,26.19Zm-61.14,36L78.15,126.35l-49.6-9.73ZM88,200V152.52l24.79,21.74Zm87.53,8L92.85,135.5l119-85.29Z"
														/></svg
													>
												{:else if key == 'youtube'}
													<svg class="size-6" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"
														><path
															fill="currentColor"
															d="M164.44,121.34l-48-32A8,8,0,0,0,104,96v64a8,8,0,0,0,12.44,6.66l48-32a8,8,0,0,0,0-13.32ZM120,145.05V111l25.58,17ZM234.33,69.52a24,24,0,0,0-14.49-16.4C185.56,39.88,131,40,128,40s-57.56-.12-91.84,13.12a24,24,0,0,0-14.49,16.4C19.08,79.5,16,97.74,16,128s3.08,48.5,5.67,58.48a24,24,0,0,0,14.49,16.41C69,215.56,120.4,216,127.34,216h1.32c6.94,0,58.37-.44,91.18-13.11a24,24,0,0,0-14.49-16.41c2.59-10,5.67-28.22,5.67-58.48S236.92,79.5,234.33,69.52Zm-15.49,113a8,8,0,0,1-4.77,5.49c-31.65,12.22-85.48,12-86,12H128c-.54,0-54.33.2-86-12a8,8,0,0,1-4.77-5.49C34.8,173.39,32,156.57,32,128s2.8-45.39,5.16-54.47A8,8,0,0,1,41.93,68c30.52-11.79,81.66-12,85.85-12h.27c.54,0,54.38-.18,86,12a8,8,0,0,1,4.77,5.49C221.2,82.61,224,99.43,224,128S221.2,173.39,218.84,182.47Z"
														/></svg
													>
												{:else if key == 'whatsapp'}
													<svg class="size-6" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"
														><path
															fill="currentColor"
															d="M187.58,144.84l-32-16a8,8,0,0,0-8,.5l-14.69,9.8a40.55,40.55,0,0,1-16-16l9.8-14.69a8,8,0,0,0,.5-8l-16-32A8,8,0,0,0,104,64a40,40,0,0,0-40,40,88.1,88.1,0,0,0,88,88,40,40,0,0,0,40-40A8,8,0,0,0,187.58,144.84ZM152,176a72.08,72.08,0,0,1-72-72A24,24,0,0,1,99.29,80.46l11.48,23L101,118a8,8,0,0,0-.73,7.51,56.47,56.47,0,0,0,30.15,30.15A8,8,0,0,0,138,155l14.61-9.74,23,11.48A24,24,0,0,1,152,176ZM128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm0,192a87.87,87.87,0,0,1-44.06-11.81,8,8,0,0,0-6.54-.67L40,216,52.47,178.6a8,8,0,0,0-.66-6.54A88,88,0,1,1,128,216Z"
														/></svg
													>
												{:else if key == 'pinterest'}
													<svg class="size-6" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"
														><title>Pinterest</title><path
															fill="currentColor"
															d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z"
														/></svg
													>
												{:else}
													<!-- A network this footer has no mark for still gets a visible, sized icon: an empty link was an
														     invisible 20px target only a screen reader could find (Pinterest, until it got its mark). -->
													<LinkIcon class="size-6" aria-hidden="true" />
												{/if}
											</a>
										{/if}
									{/each}
								</div>
							{/if}
						</div>

						<div class="foot-cols flex flex-1 flex-col gap-10 lg:flex-row lg:justify-end lg:gap-20">
							{#if newsletterShown}
								<Newsletter />
							{/if}
							<FooterMenu items={renderedFooterMenu} />
						</div>
					</div>

					{#if page.data?.trade?.companies || page.data?.trade?.dealers}
						<nav aria-label="Trade" class="flex flex-wrap gap-x-6 border-t py-1 md:py-2">
							{#if page.data.trade.companies}
								<!-- The engine's, not a page of this app: the client router would take it for a [slug]. -->
								<a href="/portal" data-sveltekit-reload class="trade-link">Trade account</a>
							{/if}
							{#if page.data.trade.dealers}
								<a href="/find-a-dealer" class="trade-link">Find a dealer</a>
							{/if}
						</nav>
					{/if}

					{#if storeApp}
						<!-- The store's own Android app (the engine's store-app module), only once it has a build
						     and the footer switch is on. A phone downloads it here; a desktop visitor scans the QR,
						     which points at the same /app.apk on this host. -->
						<section aria-labelledby="footer-app-title" class="flex items-center gap-4 border-t py-4 md:gap-6">
							{#if storeApp.qr}
								<img src={storeApp.qr} alt="QR code for our Android app" width="96" height="96" loading="lazy" class="hidden size-24 shrink-0 rounded-sm md:block" />
							{/if}
							<div class="flex min-w-0 flex-col items-start gap-1">
								<h2 id="footer-app-title" class="text-sm font-semibold text-foreground">Get our Android app</h2>
								{#if storeApp.qr}
									<p class="hidden text-xs text-muted-foreground md:block">Scan with your phone's camera, or download it here.</p>
								{/if}
								<a href="/app.apk" download data-sveltekit-reload class="app-link">
									<Download class="size-4" aria-hidden="true" />
									Download App Now
								</a>
								<p class="text-xs text-muted-foreground">{storeApp.version ? `Version ${storeApp.version}. ` : ''}Android asks you to allow installs from this source the first time.</p>
							</div>
						</section>
					{/if}

					<div class="foot-bottom flex flex-col gap-6 border-t py-6 md:gap-8 md:py-8 lg:flex-row lg:items-center lg:justify-between">
						<div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-8">
							<!-- One sentence, sentence case. The uppercase treatment plus a line break before the full
							     stop rendered as "© 2026 TEST . ALL RIGHTS RESERVED."; the build stamp that used to sit
							     here as sr-only text was read out to screen readers and is now the footer's data-build. -->
							<LanguageSwitcher />
							<span class="ed-legal text-xs text-muted-foreground">
								{#if copyright}
									{copyright}
								{:else}
									&copy; {new Date().getFullYear()}
									<a href="/" class="text-foreground underline underline-offset-2 transition-colors hover:text-primary">{storeData?.name}</a>. All rights reserved.
								{/if}
								{#if creditLabel}
									{#if creditLink}
										<a href={creditLink} target="_blank" rel="noopener noreferrer" class="ml-1 text-foreground underline underline-offset-2 transition-colors hover:text-primary">
											{creditLabel}
										</a>
									{:else}
										<span class="ml-1">{creditLabel}</span>
									{/if}
								{/if}
							</span>
							<CookieSettingsLink
								class="-my-2 self-start py-2 text-xs text-muted-foreground underline underline-offset-2 transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 lg:self-auto"
							/>
							<TrustpilotPlugin />
						</div>

						{#if paymentMethodCards?.length}
							<!-- Built from the store's own methods, so it no longer claims Skrill and PayPal on a
							     store that takes neither, and drawn at full opacity with its box reserved instead
							     of four faint 20px smudges that shifted the row as they decoded. -->
							<ul class="flex flex-wrap items-center gap-4" aria-label="Accepted payment methods">
								{#each paymentMethodCards as pmc}
									<li>
										<img src={pmc.src} alt={pmc.alt} width="32" height="20" loading="lazy" class="h-5 w-auto object-contain" />
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				</div>
			</div>
		</footer>
	{/if}
</div>

<WhatsappChatButton />

<style>
	/* Feedback in colour and underline, which reduced motion keeps: only the fade between them goes. */
	.trade-link {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-size: 0.875rem;
		color: hsl(var(--muted-foreground));
		text-underline-offset: 2px;
		transition: color 150ms;
	}
	.trade-link:hover {
		color: hsl(var(--foreground));
		text-decoration: underline;
	}
	.trade-link:active {
		opacity: 0.7;
	}
	.trade-link:focus-visible {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.trade-link {
			transition: none;
		}
	}
	/* The app's download link: a 44px target, its icon nudging down on hover as a download does, and a
	   press that gives under the finger. Transform and opacity only, 150 ms. */
	.app-link {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		font-size: 0.875rem;
		font-weight: 500;
		color: hsl(var(--foreground));
		text-underline-offset: 2px;
		transition:
			transform 150ms ease-out,
			opacity 150ms ease-out;
	}
	.app-link :global(svg) {
		transition: transform 150ms ease-out;
	}
	.app-link:hover {
		text-decoration: underline;
	}
	.app-link:hover :global(svg) {
		transform: translateY(2px);
	}
	.app-link:active {
		transform: scale(0.97);
		opacity: 0.7;
	}
	.app-link:focus-visible {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}
	/* No movement: the underline and the press's fade still answer. */
	@media (prefers-reduced-motion: reduce) {
		.app-link,
		.app-link :global(svg) {
			transition: none;
		}
		.app-link:hover :global(svg),
		.app-link:active {
			transform: none;
		}
	}
	/* The page's section gap above the footer, the same space the home page leaves between its
	   sections; the home page draws none below its last one, so the two no longer add up. */
	:global([data-theme='default']) .ed-footer-gap {
		margin-top: var(--space-section);
	}

	/* Refined Editorial footer — scoped to the default theme via `.ed`, so wine/organic
	   (which share this footer) are untouched. Fonts come from the global default-theme
	   type system; here we set the warm surface, hairline rules, and quiet text. */
	.ed {
		background: var(--ed-canvas);
		border-top: 1px solid var(--ed-line);
		/* --foot-set-ink: a layout theme's footer text from the theme settings (see below). */
		color: var(--foot-set-ink, var(--ed-ink));
		font-family: var(--ed-body);
	}

	.ed :global(.border-t) {
		border-top-color: var(--ed-line);
	}

	.ed :global(.border-b) {
		border-bottom-color: var(--ed-line);
	}

	.ed :global(.text-muted-foreground) {
		color: var(--ed-soft);
	}

	/* Reading sizes from the type ladder, set here rather than in the markup so wine and organic,
	   which share this footer, keep theirs. */
	.ed :global(h2) {
		font-size: var(--type-body);
		font-weight: 600;
		line-height: var(--leading-heading);
	}

	.ed :global(label) {
		font-size: var(--type-ui);
	}

	.ed .ed-legal {
		font-size: var(--type-dense);
		line-height: var(--leading-ui);
	}

	.ed :global(a.hover\:text-foreground:hover),
	.ed :global(a.hover\:text-primary:hover) {
		color: hsl(var(--primary-ink));
	}

	/* The footer colours from the theme settings, on the layout themes (src/themes/<id>); the default
	   theme reads them in street.css. theme-tokens.ts writes --footer-bg, --footer-fg, --footer-soft,
	   --footer-btn and --footer-btn-fg only for a store that chose them, so each line here falls back to
	   what the footer drew before, and a store that sets none sees no change.

	   --foot-set-* hold a colour only while its setting exists: a var() of an undefined property with no
	   fallback leaves them invalid, so `var(--foot-set-bg, <the theme's own>)` reads as the theme's own.
	   Each theme's styles.css uses them on the rules it paints the footer with.

	   The shared parts read tokens (--foreground, --ed-soft, --primary, ...). They are recoloured on the
	   footer's children, not the footer: --foot-was-* take the footer's own value first (a theme sets some
	   there, garnet and runway most), which a property cannot do for itself without a loop. */
	:global([data-layout]) .ed {
		--foot-set-bg: hsl(var(--footer-bg));
		--foot-set-ink: hsl(var(--footer-fg));
		--foot-set-line: hsl(var(--footer-fg) / 0.2);
		--foot-set-field: hsl(var(--footer-fg) / 0.5);
		--foot-set-hint: hsl(var(--footer-fg) / 0.7);
		--foot-set-btn: hsl(var(--footer-btn));
		--foot-set-btn-ink: hsl(var(--footer-btn-fg));
		--foot-was-background: var(--background);
		--foot-was-foreground: var(--foreground);
		--foot-was-muted-foreground: var(--muted-foreground);
		--foot-was-border: var(--border);
		--foot-was-input: var(--input);
		--foot-was-ring: var(--ring);
		--foot-was-primary: var(--primary);
		--foot-was-primary-foreground: var(--primary-foreground);
		--foot-was-primary-ink: var(--primary-ink);
		--foot-was-ed-ink: var(--ed-ink);
		--foot-was-ed-soft: var(--ed-soft);
		--foot-was-ed-line: var(--ed-line);
		/* The language list is drawn by the browser: dark on a dark block, light on a light one. */
		color-scheme: var(--footer-scheme, normal);
	}
	/* A store that names its footer text gets it on the captions and links too, not a lighter tint, as
	   on the default theme; fields and the language box sit on the footer's own ground. */
	:global([data-layout]) .ed > :global(*) {
		--background: var(--footer-bg, var(--foot-was-background));
		--foreground: var(--footer-fg, var(--foot-was-foreground));
		--muted-foreground: var(--footer-fg, var(--foot-was-muted-foreground));
		--border: var(--footer-fg, var(--foot-was-border));
		--input: var(--footer-fg, var(--foot-was-input));
		--ring: var(--footer-fg, var(--foot-was-ring));
		--primary-ink: var(--footer-fg, var(--foot-was-primary-ink));
		--ed-ink: var(--foot-set-ink, var(--foot-was-ed-ink));
		--ed-soft: var(--footer-soft, var(--foot-was-ed-soft));
		--ed-line: var(--foot-set-line, var(--foot-was-ed-line));
	}
	/* The newsletter's Subscribe button: its own colours, its hover and focus ring derived from them by
	   the button's own classes. */
	:global([data-layout]) .ed :global(button[type='submit']) {
		--primary: var(--footer-btn, var(--foot-was-primary));
		--primary-foreground: var(--footer-btn-fg, var(--foot-was-primary-foreground));
	}
</style>
