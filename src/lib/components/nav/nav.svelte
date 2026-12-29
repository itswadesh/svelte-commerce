<script lang="ts">
	import StoreBars from './store-bars.svelte'
	import {
		X,
		UserCircle,
		ChevronLeft,
		ChevronRight,
		Phone,
		Mail,
		MessageCircle,
		Menu,
		Heart,
		Home,
		Tag,
		Package,
		MapPin,
		KeyRound,
		LogOut
	} from '@lucide/svelte'
	import MainNav from './main-nav.svelte'
	import MegaMenu from './mega-menu.svelte'
	import { page } from '$app/state'
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'
	import MsSearch from './ms-search.svelte'
	import AuthModal from '$lib/components/auth/auth-modal.svelte'
	// Local shadow of the vendored AuthButton — the packaged one is a <div role="button"> with
	// no tabindex/key handler, so the auth modal was unreachable by keyboard. See the component.
	import AuthButton from '$lib/components/auth/auth-button.svelte'
	import { drawer, fade } from '$lib/motion'
	import { NavModule } from '$lib/core/composables/index.js'
	import { getWishlistState } from '@misiki/kitcommerce-core/stores'
	import CartSidebar from './cart-sidebar.svelte'
	import ProfileDropdown from './profile-dropdown.svelte'
	import { Button } from '$lib/components/ui/button/index.js'
	import { onDestroy, onMount, tick } from 'svelte'
	import { drawerLevels, kids, type MenuNode } from './mega-menu-columns'
	import { fixedRowLabel, quickLinks } from './quick-links'
	import { resolveThemeContent } from '$lib/theme/index.js'
	import { dialog } from '$lib/actions/dialog.js'
	import { chromeSettings } from '$lib/composer/chrome-draft.svelte.js'
	import { announcementOnPage, headerView } from '$lib/composer/site-chrome.js'
	import { resolvableHref } from '$lib/components/common/cms-pages.js'
	import { accountInBottomBar, themeOptions } from '$lib/composer/theme-options'
	import { ArrowLeft } from '@lucide/svelte'
	import { invalidateAll, onNavigate } from '$app/navigation'
	import ProductBack from './product-back.svelte'
	import { browser } from '$app/environment'
	import { appHeaderFor, mainCategoryFromCookies } from '$lib/components/common/main-category'
	import { inIndia, whatsappLink } from '$lib/components/contact/contact-facts'

	const wishlistState = getWishlistState()
	const wishlistPlugin = $derived(page?.data?.store?.plugins?.isWishlist)
	const navModule = new NavModule()
	const userState = navModule.userState
	// The UserState starts as a placeholder (user_id '0', no role) and reads the `me` cookie only once
	// mounted, so every refresh drew a signed-in shopper the guest's "Login" first and then swapped it.
	// Until it has read the cookie, go by what the server read from the same cookie (+layout.server.ts).
	const signedIn = $derived(userState?.user?.user_id === '0' ? !!page.data?.signedIn : !!userState?.user?.role)
	const isHomepage = $derived(page.route?.id === '/(www)')
	// Hysteresis: collapse and expand at different offsets. With a single threshold the
	// header oscillates near the top — collapsing shrinks the sticky header, the browser's
	// scroll anchoring drops scrollY back under the threshold, the header re-expands, and
	// the cycle repeats. The gap must exceed the height lost on collapse (hello bar +
	// row-height change ≈ 56px).
	let isScrolled = $state(false)
	// Height of the announcement or hello bar, if one renders. The sticky header sits this far above
	// the viewport, so the bar scrolls away with the page and the rest of the header sticks:
	// ordinary scrolling, with no animated height and no transform to trap the fixed drawers inside.
	let barHeight = $state(0)

	// Background scroll lock for the menu drawer. Without it the page behind the open drawer still
	// scrolls under a touch drag, so closing the menu returned the shopper somewhere they never
	// chose to be. Paired with the focus trap on the drawer itself.
	$effect(() => {
		if (!navModule.openSidebar) return
		const previous = document.body.style.overflow
		document.body.style.overflow = 'hidden'
		return () => {
			document.body.style.overflow = previous
		}
	})
	$effect(() => {
		if (navModule.scrollY > 90) isScrolled = true
		else if (navModule.scrollY < 10) isScrolled = false
	})
	const sidebarHistoryKey = '__svelteCommerceMobileSidebar'
	let ownsSidebarHistoryEntry = false

	function handleSidebarBrowserBack() {
		if (!navModule.openSidebar || !ownsSidebarHistoryEntry) return
		ownsSidebarHistoryEntry = false
		navModule.openSidebar = false
	}

	onMount(() => {
		window.addEventListener('popstate', handleSidebarBrowserBack)
		return () => window.removeEventListener('popstate', handleSidebarBrowserBack)
	})

	$effect(() => {
		if (typeof window === 'undefined') return

		if (navModule.openSidebar && !ownsSidebarHistoryEntry) {
			history.pushState({ ...history.state, [sidebarHistoryKey]: true }, '', window.location.href)
			ownsSidebarHistoryEntry = true
		} else if (!navModule.openSidebar && ownsSidebarHistoryEntry) {
			const isCurrentSidebarEntry = history.state?.[sidebarHistoryKey] === true
			ownsSidebarHistoryEntry = false
			if (isCurrentSidebarEntry) history.back()
		}
	})

	onDestroy(() => {
		if (typeof window !== 'undefined' && ownsSidebarHistoryEntry && history.state?.[sidebarHistoryKey] === true) {
			history.back()
		}
	})

	// Signing out, from the drawer or the account menu. Closing the drawer stepped back through its
	// history entry, and that popstate cancelled sign-out's own move home, so a members-only shop
	// (GoCommerce D449) kept showing the member's prices to a visitor no longer signed in. The entry is
	// dropped first, as the bag's leaveTo does, and the page is read again as a guest's once signed
	// out, however the navigation ended.
	async function signOut() {
		if (typeof window !== 'undefined' && history.state?.[sidebarHistoryKey] === true) {
			const nextState = { ...history.state }
			delete nextState[sidebarHistoryKey]
			history.replaceState(nextState, '', window.location.href)
		}
		ownsSidebarHistoryEntry = false
		navModule.openSidebar = false
		await navModule.handleSignOut()
		await invalidateAll()
	}

	const menuItemsUser = $derived.by(() => {
		const items = [
			{ title: 'Profile', url: '/my/profile' },
			{ title: 'Orders', url: '/my/orders' },
			// { title: 'Buy Again', url: '/my/buy-again' },
			{ title: 'Addresses', url: '/my/addresses' }
		]
		// Only a signed-in shopper has a password to change; the other links ask a guest to sign in.
		if (userState?.user?.userId) items.push({ title: 'Change password', url: '/auth/change-password' })
		if (wishlistPlugin?.active) items.push({ title: 'Wishlist', url: '/wishlist' })
		if (page?.data?.store?.plugins?.referrals?.active) items.push({ title: 'Refer a friend', url: '/my/referrals' })
		if (page?.data?.store?.plugins?.rewardPoints?.active) items.push({ title: 'Reward points', url: '/my/points' })
		// GoCommerce D484: the quick-order page, while the store has it on.
		if (page.data?.store?.plugins?.quickOrder?.active) items.push({ title: 'Quick order', url: '/quick-order' })
		return items
	})

	const activeThemeName = $derived(page.data?.theme?.name ?? 'default')
	// The store's bottom bar (D396) carries Account on phones, so the header's account icon steps aside there.
	const accountOnBar = $derived(accountInBottomBar(themeOptions(page.data?.themeSettings)))
	const menuCentred = $derived(themeOptions(page.data?.themeSettings).header_menu_align === 'center')
	const storeData = $derived(page?.data?.store ?? {})
	// Admin-editable announcement bar (theme content). Fills the hello-bar slot unless the
	// hello-bar plugin is active AND actually has content (an active-but-empty plugin should
	// not suppress it), so the two never stack.
	const themeContent = $derived(resolveThemeContent(activeThemeName, page.data?.store))
	const themeHeader = $derived(themeContent?.header)
	const themeAnnouncement = $derived(themeHeader?.hideAnnouncement === true ? '' : themeHeader?.announcement || '')
	// The header the shop set in the theme editor (GoCommerce D131), published or a draft being
	// edited, decides the strip once there is one: its words, its link, and whether it shows on
	// every page. Until then the theme's strip, on the home page, exactly as before.
	const chromeHeader = $derived.by(() => {
		const settings = chromeSettings('header', page.data)
		return settings ? headerView(settings) : null
	})
	const announcement = $derived(
		chromeHeader
			? chromeHeader.announcement
			: themeAnnouncement
				? { text: themeAnnouncement, link: themeHeader?.announcementHref || null, everyPage: false }
				: null
	)
	// The default look keeps the strip to the home page; premium layouts (data-layout) keep the store's choice.
	const defaultLook = $derived(activeThemeName === 'default' && !page.data?.theme?.layout)
	const announcementShown = $derived(announcementOnPage(announcement, { home: isHomepage, defaultLook }))
	// A strip pointing at a page the store has not published keeps its words and loses the link.
	const announcementLink = $derived(resolvableHref(announcement?.link, page.data?.cmsPages ?? []))
	// The shop can hide the header menu: then no menu row and no phone menu button, which is the
	// only way into the drawer. Without a header page the menu shows, as before.
	const menuShown = $derived(chromeHeader?.menu ?? true)
	const helloBarHasContent = $derived(
		!!(
			navModule.helloBarPlugin?.active &&
			(navModule.helloBarPlugin?.content || navModule.helloBarPlugin?.content2 || navModule.helloBarPlugin?.content3)
		)
	)

	// The drawer's sub-levels, the way Shopify's Dawn theme does it: a parent row opens a panel that
	// slides in over the menu with a back row, a "View all" link and its children; only a real link
	// navigates and closes. The parent's name used to be that link, so tapping it shut the drawer
	// and a shopper never saw its children (owner, 12 Dec 2026). `menuPath` holds the index tapped
	// at each level.
	let menuPath = $state<number[]>([])
	const menuLevels = $derived(drawerLevels(navModule.navMenu ?? [], menuPath))
	const menuRowId = (path: number[]) => `mnav-row-${path.join('-')}`
	const menuLink = (node: MenuNode) => node?.link || ((node as { slug?: string })?.slug ? '/' + (node as { slug?: string }).slug : '')
	// Quick links without the Home and All products rows the drawer already shows.
	const quick = $derived(quickLinks(navModule.navMenu, menuLink, (row) => kids(row).length > 0, page.url.host))
	// ...and those two rows carry the store's own names for them, as the desktop header does.
	const fixedLabel = (path: '/' | '/products', fallback: string) =>
		fixedRowLabel(navModule.navMenu, menuLink, (row) => kids(row).length > 0, path, fallback, page.url.host)
	function openMenuLevel(path: number[]) {
		menuPath = path
		// Focus the new panel's back row, as Dawn moves focus into its submenu.
		tick().then(() => document.getElementById(`${menuRowId(path)}-back`)?.focus())
	}
	function closeMenuLevel() {
		const from = menuPath
		menuPath = menuPath.slice(0, -1)
		tick().then(() => document.getElementById(menuRowId(from))?.focus())
	}
	function closeMenu() {
		navModule.openSidebar = false
	}
	// Each opening starts at the top level.
	$effect(() => {
		if (!navModule.openSidebar) menuPath = []
	})

	// A listing on a phone or in the app wears an app-style header, "← <title>" with search and cart
	// (owner, 2026-11-25). Back is a link one level up, never history, so a shopper who arrived from
	// an ad or a shared link still cannot leave the store with it. Search results read the remembered
	// main category from the cookie, fresh on each search, or from the server on a first load.
	const appHeader = $derived(
		appHeaderFor(
			page.route?.id,
			page.url,
			page.data?.products?.categoryHierarchy,
			browser ? mainCategoryFromCookies(document.cookie) : (page.data?.mainCategory ?? null)
		)
	)

	// The listing's product count for the app header, on the listing's own terms (listing-header.svelte):
	// a category page leaves it out when the store asks (list_hide_count).
	const headCount = $derived.by(() => {
		const products = page.data?.products
		if (!appHeader || !products || products.count == null) return null
		const isCategory = !page.url.searchParams.get('search') && products.categoryHierarchy?.length > 0
		if (isCategory && themeOptions(page.data?.themeSettings).list_hide_count) return null
		const count = Number(products.count) || 0
		return `${count > 999 ? '1000+' : count} ${count === 1 ? 'product' : 'products'}`
	})

	// On a product page, the menu button becomes a back arrow on a phone or in the app (owner,
	// 2026-11-25). How many pages of this store are behind the current one in this tab: a move to
	// another page adds one, the browser's back and forward move by their delta. A variant pick
	// rewrites the product's own address and does not count. A same-store referrer on a full load
	// counts as one. Only above zero may the arrow use history; otherwise it is a plain link.
	const onProduct = $derived(page.route?.id === '/(www)/products/[slug]')
	// onNavigate, not afterNavigate: the product page picks its variant with a goto as it mounts,
	// and that supersedes the link that opened it, so afterNavigate never reports the link.
	let pagesBehind = $state(0)
	onMount(() => {
		try {
			if (document.referrer && new URL(document.referrer).origin === location.origin) pagesBehind = 1
		} catch {}
	})
	onNavigate(({ from, to, type, delta }) => {
		if (type === 'popstate') pagesBehind = Math.max(0, pagesBehind + (delta ?? -1))
		else if (from && to && from.url.pathname !== to.url.pathname) pagesBehind += 1
	})

	// A number stored with its country code but no plus (Litekart's 91...) gets one; a local
	// ten-digit number does not, or +98765 43210 dials a different country.
	const storePhone = $derived.by(() => {
		const raw = String(page?.data?.store?.businessPhone ?? '').replace(/[^\d+]/g, '')
		return raw.startsWith('+') || raw.length <= 10 ? raw : `+${raw}`
	})

	// The WhatsApp chat button's own number, when the store has it on: a chat link under the email,
	// for a store that takes messages but not calls (a merchant's ask, 11 Dec 2026). Same number and
	// link as the contact page and the corner button.
	const storeWhatsapp = $derived.by(() => {
		const store = page?.data?.store
		const chat = store?.plugins?.whatsappChatButton
		return chat?.active ? whatsappLink(chat.phone, inIndia(store?.businessCountry || store?.address?.country), chat.message) : null
	})
</script>

<svelte:window bind:scrollY={navModule.scrollY} />

{#if page.data?.themeParts?.Nav}
	{@const ThemeNav = page.data.themeParts.Nav}
	<!-- A theme's own header (src/themes/<id>/components.ts); each takes what it needs. -->
	<ThemeNav {accountOnBar} {navModule} {wishlistPlugin} {wishlistState} {userState} {storeData} {themeContent} pathname={page.url.pathname} />
{:else}
	<header
		class:ed={activeThemeName === 'default'}
		class:has-app-head={!!appHeader}
		class:on-product={onProduct}
		class:on-home={isHomepage}
		class:is-scrolled={isScrolled}
		style:top={barHeight ? `-${barHeight}px` : undefined}
		class="{navModule.isProductListingPage
			? 'max-sm:border-b'
			: ''} sticky top-0 z-50 w-full flex-col items-center justify-between bg-background shadow-xs"
	>
		<!-- Both bars sit in one always-mounted box, so its height drops to 0 on pages without one. -->
		<div bind:clientHeight={barHeight}>
			<!-- Announcement bar from theme content (admin Theme page) — a hello-bar plugin with
		     content wins -->
			{#if !helloBarHasContent && announcement && announcementShown}
				<div class="announce-strip ed-announce bg-primary text-xs font-semibold text-primary-foreground" data-target="secondary">
					{#if announcementLink}
						<a href={announcementLink} class="announce-line transition-opacity hover:opacity-80">{announcement.text}</a>
					{:else}
						<p class="announce-line">{announcement.text}</p>
					{/if}
				</div>
			{/if}

			<StoreBars hello={navModule.helloBarPlugin} ticker={page.data?.store?.plugins?.newsTicker} />
		</div>
		<!-- One fixed height: the row no longer slims on scroll, because animating height re-lays-out
		     the page on every scroll frame. -->
		<div class="ed-row page-width flex h-14 items-center justify-between bg-background" class:menu-centred={menuCentred}>
			<!-- The app-style listing header (see `appHeader`). Both it and the ordinary controls are in
			     the server's HTML, and CSS picks one by width and by `in-app` (app.html), so nothing
			     swaps on load. Below md and in the app it replaces the menu, brand, wishlist and
			     account; search and cart stay. -->
			{#if appHeader}
				<div class="app-head min-w-0 flex-1 items-center gap-1">
					<a
						href={appHeader.href}
						aria-label={appHeader.label}
						class="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-foreground transition-[transform,background-color] duration-fast ease-standard motion-safe:active:scale-[0.92] [@media(hover:hover)]:hover:bg-muted"
						data-testid="header-back"
					>
						<ArrowLeft class="size-5" aria-hidden="true" />
					</a>
					<span class="app-head__text flex min-w-0 flex-col">
						<span class="app-head__title truncate" data-testid="header-title">{appHeader.title}</span>
						<!-- The listing's size under its title, shown only by the default look (street.css);
						     the listing's own count line stays for every other theme. -->
						{#if headCount !== null}
							<span class="app-head__count hidden" aria-hidden="true">{headCount}</span>
						{/if}
					</span>
				</div>
			{/if}
			<!-- An earlier listing header swapped itself for a back chevron and the title with no search,
			     and its back called history.back(), which on a fresh tab exits to about:blank. The
			     app-style header above keeps search and cart and goes up a level by link instead. -->
			<!-- The edge controls are 44px targets around 20px glyphs, so each is pulled out by its own
			     padding (here and on the actions' row): the glyphs line up with the page's content edges,
			     and every header icon is the same 20px (the Button's own default is 16px). -->
			<!-- One copy for every width. There used to be two, a phone one (sm:hidden) and a wider one
			     (hidden sm:flex), the same menu button and MainNav each, differing only in the gap; the
			     browser built and hydrated both on every page, ~35 ms of a phone's start-up for markup it
			     never shows. -->
			<div class="web-head head-start flex items-center justify-center gap-1 sm:gap-3">
				<!-- `lg:hidden`, not `md:hidden`: MainNav only reveals its inline links at `lg`, so
				     hiding this button at `md` left 768-1023px with no way to reach any category —
				     no menu button, no links, and the category row below is plugin-gated. The two
				     breakpoints now hand over to each other. -->
				{#if onProduct}
					<ProductBack canGoBack={pagesBehind > 0} />
				{/if}
				{#if menuShown}
					<Button
						variant="ghost"
						size="icon"
						aria-label="Menu"
						aria-expanded={navModule.openSidebar}
						aria-controls="main-menu-drawer"
						class="menu-btn -ml-3 md:-ml-2 lg:hidden [&_svg]:size-5"
						onclick={() => {
							navModule.openSidebar = true
						}}
					>
						<Menu class="text-foreground" />
					</Button>
				{/if}
				<MainNav menu={menuShown} />
			</div>
			{#if navModule.megaMenuPluginActive && menuShown}
				<nav aria-label="Main navigation" class="web-head hidden md:block">
					<MegaMenu slim={isScrolled} />
				</nav>
			{/if}
			<!-- Touching 44px targets, so the three icons sit close, 24px apart, as on the big Indian
			     shopping apps, without shrinking what a thumb has to hit. -->
			<div class="head-actions -mr-3 flex items-center gap-0 md:-mr-2 md:gap-1">
				<div class="head-search contents"><MsSearch /></div>

				{#if wishlistPlugin?.active}
					<!-- No `role="navigation"` here: it wrapped a single link, so assistive tech
					     announced a navigation landmark containing one item. The wrapper stays only
					     because the count badge is positioned against it. -->
					<div class="head-wish web-head relative hidden sm:block">
						<a
							href="/wishlist"
							class="ed-action flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground max-md:h-11 max-md:w-11"
							aria-label="Wishlist"
						>
							<Heart class="h-5 w-5" />
							{#if wishlistState?.count > 0}
								{#key wishlistState.count}
									<span
										class="motion-bump absolute -right-0.5 top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold leading-none text-primary-foreground"
									>
										{wishlistState.count}
									</span>
								{/key}
							{/if}
						</a>
					</div>
				{/if}

				{#if !page.url.pathname.startsWith('/checkout')}
					<div class="head-cart">
						<CartSidebar onClose={navModule.closeCartSidebar} onRemoveCartItem={navModule.removeCartItem} />
					</div>
				{/if}

				<div class="head-account web-head flex h-full items-center font-sans {accountOnBar ? 'max-md:hidden' : ''}" data-testid="header-account">
					{#if signedIn}
						<ProfileDropdown onSignOut={signOut} />
					{:else}
						<!-- The glyph is 20px, so the target has to come from the box around it: 44px on
						     phones, the compact 36px from md up, matching the other header actions. -->
						<AuthButton aria-label="Login" type="login">
							<div
								class="ed-action flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground max-md:h-11 max-md:w-11"
							>
								<UserCircle class="h-5 w-5" />
							</div>
							<!-- Shown only by the default theme's own look (theme/default/street.css) from md up,
							     in place of the glyph; hidden everywhere else. -->
							<span class="head-account__label hidden" aria-hidden="true">Login</span>
						</AuthButton>
					{/if}
				</div>
			</div>
		</div>
	</header>
{/if}

<!-- One menu row: a parent opens its level, a leaf is a link that navigates and closes. -->
{#snippet menuRow(row: MenuNode, path: number[], top: boolean)}
	{#if kids(row).length}
		{@const open = menuPath.length >= path.length && path.every((n, k) => menuPath[k] === n)}
		<button
			id={menuRowId(path)}
			type="button"
			class="ed-drawer-link ed-drawer-row flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-xs font-semibold text-foreground transition-[background-color,color,transform] duration-fast ease-standard hover:bg-muted hover:text-primary active:bg-muted motion-safe:active:scale-[0.98]"
			aria-expanded={open ? 'true' : 'false'}
			aria-controls={open ? `${menuRowId(path)}-panel` : undefined}
			onclick={() => openMenuLevel(path)}
		>
			<span class="flex-1">{row.name}</span>
			<ChevronRight class="h-4 w-4 text-muted-foreground" aria-hidden="true" />
		</button>
	{:else}
		<a
			href={menuLink(row) || '/products'}
			class="ed-drawer-link ed-drawer-row flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold text-foreground transition-[background-color,color,transform] duration-fast ease-standard hover:bg-muted hover:text-primary active:bg-muted motion-safe:active:scale-[0.98]"
			onclick={closeMenu}
		>
			<span>{row.name}</span>
		</a>
	{/if}
{/snippet}

<!-- Sidebar -->
{#if navModule.openSidebar}
	<!-- A real dialog. This was a bare <aside>, which is also why it is a <div> now: an aside is a complementary landmark, not a modal. Focus stayed on the trigger, focus stayed on the trigger, the first tab presses
	     walked the header behind it, Escape did nothing, the page scrolled underneath and closing
	     dropped focus to <body>. On a phone this is the only navigation there is. `use:dialog`
	     moves focus in, traps Tab, closes on Escape and restores focus to the trigger. -->
	<div
		id="main-menu-drawer"
		class:ed={activeThemeName === 'default'}
		class="fixed inset-0 z-drawer flex overflow-hidden bg-transparent font-sans"
		role="dialog"
		aria-modal="true"
		aria-labelledby="main-menu-drawer-title"
		tabindex="-1"
		use:dialog={() => (menuPath.length ? closeMenuLevel() : closeMenu())}
	>
		<!-- The scrim is decoration: a click target, not a control. It used to be
		     `role="button" tabindex="0"`, so assistive tech announced a full-viewport button ahead
		     of the menu and it took a tab stop. The dialog's own Escape handler is the keyboard
		     route out. -->
		<div
			aria-hidden="true"
			in:fade
			out:fade
			class="absolute inset-0 bg-black/40 backdrop-blur-xs"
			onclick={() => {
				navModule.openSidebar = false
			}}
		></div>
		<div
			in:drawer={{ edge: 'left' }}
			out:drawer={{ edge: 'left' }}
			class="ed-drawer relative z-10 flex h-full w-full max-w-[300px] flex-col overflow-hidden border-r border-border bg-background text-foreground shadow-z-10"
		>
			<h2 id="main-menu-drawer-title" class="sr-only">Main menu</h2>
			<!-- Header -->
			<div class="ed-drawer-head flex items-center justify-between border-b border-border px-4 py-1.5">
				<a href="/" class="flex min-h-11 items-center gap-2" onclick={() => (navModule.openSidebar = false)}>
					{#if page?.data?.store?.logo}
						<!-- Through the CDN: store logos are uploaded at full resolution and this renders
					     32px tall. Served raw it can be the heaviest above-the-fold asset on a store. -->
						<img
							src={getImageCDNUrl(page?.data?.store?.logo, 240, 0)}
							width="128"
							height="32"
							class="h-8 w-auto object-contain"
							alt={page?.data?.store?.name || 'Logo'}
						/>
					{:else}
						<span class="text-base font-semibold text-foreground">
							{page?.data?.store?.name || 'Svelte Commerce'}
						</span>
					{/if}
				</a>
				<Button
					variant="ghost"
					size="icon"
					aria-label="Close sidebar"
					class="h-8 w-8 rounded-full bg-muted text-foreground hover:bg-muted/70"
					onclick={() => (navModule.openSidebar = false)}
				>
					<X class="h-4 w-4" />
				</Button>
			</div>

			<!-- Everything under the head: the top level, and the sub-level panels that slide over it.
			     A covered level is inert, so Tab and screen readers stay on the panel in front. -->
			<div class="relative flex min-h-0 flex-1 flex-col overflow-hidden">
				<div class="flex min-h-0 flex-1 flex-col" inert={menuLevels.length > 0}>
					<!-- User Profile Banner -->
					<div class="ed-drawer-user border-b border-border bg-muted/50 px-4 py-2.5">
						{#if signedIn}
							<div class="flex items-center gap-3">
								<div class="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary">
									{#if userState.user?.avatar}
										<img src={userState.user.avatar} alt="" class="h-full w-full object-cover" />
									{:else}
										<UserCircle class="h-5 w-5" />
									{/if}
								</div>
								<div class="overflow-hidden">
									<p class="truncate text-xs font-bold text-foreground">
										{userState.user?.firstName || userState.user?.name || 'My account'}
									</p>
									<p class="truncate text-[10px] font-medium text-muted-foreground">
										{userState.user?.email || ''}
									</p>
								</div>
							</div>
						{:else}
							<div class="flex flex-col gap-1">
								<span class="ed-drawer-label text-[10px] font-bold text-muted-foreground">Welcome guest</span>
								<AuthButton aria-label="Login" type="login">
									<div
										class="ed-drawer-login flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-bold text-primary-foreground transition-all duration-200 hover:bg-primary/95"
									>
										<UserCircle class="h-4 w-4" />
										<span>Login / Register</span>
									</div>
								</AuthButton>
							</div>
						{/if}
					</div>

					<!-- Menu Scroll Area -->
					<div class="flex-1 space-y-3 overflow-y-auto px-1 py-2">
						<!-- Shop Section -->
						<div>
							<span class="ed-drawer-label mb-1 block px-3 text-[10px] font-bold text-muted-foreground">Shop & explore</span>
							<ul class="m-0 flex w-full list-none flex-col p-0 text-sm">
								<li>
									<a
										href="/"
										class="ed-drawer-link flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold text-foreground transition-all duration-200 hover:bg-muted hover:text-primary"
										onclick={() => (navModule.openSidebar = false)}
									>
										<Home class="h-4 w-4 text-muted-foreground" />
										<span>{fixedLabel('/', 'Home')}</span>
									</a>
								</li>

								<li>
									<a
										href="/products"
										class="ed-drawer-link flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold text-foreground transition-all duration-200 hover:bg-muted hover:text-primary"
										onclick={() => (navModule.openSidebar = false)}
									>
										<Tag class="h-4 w-4 text-muted-foreground" />
										<span>{fixedLabel('/products', 'All products')}</span>
									</a>
								</li>
							</ul>
						</div>

						<!-- NavMenu Section -->
						{#if quick.length}
							<div>
								<span class="ed-drawer-label mb-1 block px-3 text-[10px] font-bold text-muted-foreground">Quick links</span>
								<ul class="m-0 flex w-full list-none flex-col p-0 text-sm">
									{#each quick as { row, index } (index)}
										<li>{@render menuRow(row, [index], true)}</li>
									{/each}
								</ul>
							</div>
						{/if}

						<!-- Account Section -->
						<div>
							<span class="ed-drawer-label mb-1 block px-3 text-[10px] font-bold text-muted-foreground">My account</span>
							<ul class="m-0 flex w-full list-none flex-col p-0 text-sm">
								{#if menuItemsUser?.length}
									{#each menuItemsUser as m}
										<li>
											<a
												href={m.url}
												class="ed-drawer-link flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold text-foreground transition-all duration-200 hover:bg-muted hover:text-primary"
												onclick={() => (navModule.openSidebar = false)}
											>
												{#if m.title === 'Profile'}
													<UserCircle class="h-4 w-4 text-muted-foreground" />
												{:else if m.title === 'Orders'}
													<Package class="h-4 w-4 text-muted-foreground" />
												{:else if m.title === 'Addresses'}
													<MapPin class="h-4 w-4 text-muted-foreground" />
												{:else if m.title === 'Change password'}
													<KeyRound class="h-4 w-4 text-muted-foreground" />
												{:else if m.title === 'Wishlist'}
													<Heart class="h-4 w-4 text-muted-foreground" />
												{/if}
												<span>{m.title}</span>
											</a>
										</li>
									{/each}
								{/if}

								{#if signedIn}
									<li>
										<button
											class="ed-drawer-signout flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold text-destructive transition-all duration-200 hover:bg-destructive/10 hover:text-destructive"
											onclick={signOut}
										>
											<LogOut class="h-4 w-4 text-destructive/70" />
											<span>Sign out</span>
										</button>
									</li>
								{/if}
							</ul>
						</div>
					</div>

					<!-- Footer Contact Box -->
					{#if page?.data?.store?.businessEmail || storeWhatsapp || page?.data?.store?.businessPhone}
						<div class="ed-drawer-foot border-t border-border bg-muted/50 px-4 pb-1 pt-2">
							<span class="ed-drawer-label block text-[9px] font-bold text-muted-foreground">Support contact</span>
							<div class="flex flex-col">
								{#if page?.data?.store?.businessEmail}
									<a
										href="mailto:{page?.data?.store?.businessEmail}"
										aria-label="Email us"
										class="ed-contact flex min-h-11 items-center gap-2.5 text-[11px] font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground"
									>
										<Mail class="h-3.5 w-3.5 text-muted-foreground" />
										<span class="truncate">{page?.data?.store?.businessEmail}</span>
									</a>
								{/if}

								{#if storeWhatsapp}
									<a
										href={storeWhatsapp.href}
										target="_blank"
										rel="noopener"
										aria-label="Chat on WhatsApp (opens WhatsApp)"
										class="ed-contact flex min-h-11 items-center gap-2.5 text-[11px] font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground"
									>
										<MessageCircle class="h-3.5 w-3.5 text-muted-foreground" />
										<span>Chat on WhatsApp</span>
									</a>
								{/if}

								{#if page?.data?.store?.businessPhone}
									<a
										href="tel:{storePhone}"
										aria-label="Call us"
										class="ed-contact flex min-h-11 items-center gap-2.5 text-[11px] font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground"
									>
										<Phone class="h-3.5 w-3.5 text-muted-foreground" />
										<span>{storePhone}</span>
									</a>
								{/if}
							</div>
						</div>
					{/if}
				</div>

				{#each menuLevels as level, d (menuPath.slice(0, d + 1).join('-'))}
					{@const path = menuPath.slice(0, d + 1)}
					{@const parentLink = menuLink(level.parent)}
					<div
						id="{menuRowId(path)}-panel"
						class="ed-subpanel absolute inset-0 overflow-y-auto bg-background px-1 py-2"
						role="group"
						aria-label={level.parent.name}
						inert={d < menuLevels.length - 1}
						in:drawer={{ edge: 'right' }}
						out:drawer={{ edge: 'right' }}
					>
						<button
							id="{menuRowId(path)}-back"
							type="button"
							class="ed-drawer-link ed-drawer-row flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-xs font-semibold text-muted-foreground transition-[background-color,color,transform] duration-fast ease-standard hover:bg-muted hover:text-primary active:bg-muted motion-safe:active:scale-[0.98]"
							onclick={closeMenuLevel}
						>
							<ChevronLeft class="h-4 w-4" aria-hidden="true" />
							<!-- Dawn's back row: an arrow and this level's own name. -->
							<span><span class="sr-only">Back, </span>{level.parent.name}</span>
						</button>
						<ul class="m-0 flex w-full list-none flex-col p-0 text-sm">
							{#if parentLink}
								<li>
									<a
										href={parentLink}
										class="ed-drawer-link ed-drawer-row flex min-h-11 items-center rounded-md px-3 py-2 text-xs font-semibold text-foreground underline-offset-4 transition-[background-color,color,transform] duration-fast ease-standard hover:bg-muted hover:text-primary active:bg-muted motion-safe:active:scale-[0.98]"
										onclick={closeMenu}
									>
										View all {level.parent.name}
									</a>
								</li>
							{/if}
							{#each level.rows as row, j}
								<li>{@render menuRow(row, [...path, j], false)}</li>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		</div>
	</div>
{/if}

<AuthModal bind:show={navModule.showAuthModal} />

<style>
	/* The store's "Header menu: Centre of the page" (GoCommerce D589). Equal side columns keep the
	   menu in the middle of the page whatever the logo and the icons measure. The wrappers around the
	   logo and the menu step aside so both can take a column of their own. */
	@media (min-width: 64rem) {
		.menu-centred {
			display: grid;
			grid-template-columns: 1fr auto 1fr;
			column-gap: 1rem;
		}
		.menu-centred .head-start,
		.menu-centred .head-start > :global(div),
		.menu-centred .head-start > :global(div > div) {
			display: contents;
		}
		.menu-centred .head-start :global(a:not(nav a)) {
			grid-area: 1 / 1;
			justify-self: start;
		}
		.menu-centred :global(nav[aria-label='Main navigation']) {
			grid-area: 1 / 2;
			margin-left: 0;
		}
		.menu-centred .head-actions {
			grid-area: 1 / 3;
			justify-self: end;
		}
	}
	/* ============================================================
	   Refined Editorial header + drawer — default theme only.
	   `.ed` is added via class:ed only when activeThemeName === 'default',
	   so wine/organic keep their existing look untouched.
	   ============================================================ */
	header.ed {
		background: var(--ed-surface);
		box-shadow: none;
		border-bottom: 1px solid var(--ed-line);
		font-family: var(--ed-body);
		color: var(--ed-ink);
	}

	.ed .ed-row {
		background: transparent;
	}

	/* The strip above the header, announcement or hello bar: one 30px line at every width. Text too
	   long for a phone ends in an ellipsis instead of wrapping the bar to three lines, and a link
	   fills the bar, so the whole strip is a full-width 30px target. In rem, so it grows with the
	   shopper's own text size. */
	.announce-strip {
		height: 1.875rem;
		overflow: hidden;
	}

	.announce-line {
		display: block;
		height: 100%;
		padding-inline: 16px;
		line-height: 1.875rem;
		text-align: center;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.ed .ed-announce {
		font-size: var(--type-dense);
		font-weight: 500;
	}

	a.announce-line:active {
		opacity: 0.6;
	}

	/* Inset: a ring drawn outside the bar would be cut off at the top of the page. The bar's own ink,
	   because on the other themes --ring is the bar's colour; the default theme keeps its focus token. */
	a.announce-line:focus-visible {
		box-shadow: inset 0 0 0 2px hsl(var(--primary-foreground));
	}

	.ed a.announce-line:focus-visible {
		box-shadow: inset 0 0 0 2px hsl(var(--ring));
	}

	/* Header action icons (wishlist, account) — ink, accent on hover */
	.ed .ed-action {
		color: var(--ed-ink);
		transition:
			color var(--motion-fast) var(--motion-ease),
			transform var(--motion-fast) var(--motion-ease);
	}

	.ed .ed-action:active {
		transform: scale(0.92);
	}

	@media (prefers-reduced-motion: reduce) {
		.ed .ed-action:active {
			transform: none;
		}
	}

	.ed .ed-action:hover {
		color: hsl(var(--primary-ink));
	}

	/* The app-style listing header: below md (where the listing itself switches to its phone layout)
	   and in the installed app at any width. Everywhere else the ordinary header, untouched. */
	.app-head,
	header :global(.product-back) {
		display: none;
	}
	/* The product page's back arrow takes the menu button's place, on the same terms. */
	@media (max-width: 767.98px) {
		header.on-product :global(.product-back) {
			display: grid;
		}
		header.on-product :global(.menu-btn) {
			display: none;
		}
	}
	:global(.in-app) header.on-product :global(.product-back) {
		display: grid;
	}
	:global(.in-app) header.on-product :global(.menu-btn) {
		display: none;
	}
	.app-head__title {
		font-size: var(--type-ui, 1rem);
		font-weight: 600;
	}
	@media (max-width: 767.98px) {
		header.has-app-head .app-head {
			display: flex;
		}
		header.has-app-head .web-head {
			display: none;
		}
		/* The listing's own heading would repeat the header's title, so it stays for screen readers
		   and search engines only, and its product count stays visible. */
		:global(body:has(header.has-app-head) .ed-lh__title) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
			white-space: nowrap;
		}
	}
	:global(.in-app) header.has-app-head .app-head {
		display: flex;
	}
	:global(.in-app) header.has-app-head .web-head {
		display: none;
	}
	:global(.in-app body:has(header.has-app-head) .ed-lh__title) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	/* ---------- Mobile drawer ---------- */
	.ed .ed-drawer {
		background: var(--ed-surface);
		border-right-color: var(--ed-line);
		color: var(--ed-ink);
	}

	.ed .ed-drawer-head,
	.ed .ed-drawer-user,
	.ed .ed-drawer-foot {
		border-color: var(--ed-line);
	}

	.ed .ed-drawer-user,
	.ed .ed-drawer-foot {
		background: var(--ed-canvas);
	}

	.ed .ed-drawer-label {
		font-family: var(--ed-body);
		color: var(--ed-soft);
		font-weight: 600;
		/* 12px, the type scale's floor; these were 9-10px. */
		font-size: var(--type-label);
	}
	/* The menu is a phone's only navigation: 14px links, each a 44px target (they were 12px in a
	   32px row, and 11px for a category's own links). */
	.ed :is(.ed-drawer-link, .ed-drawer-signout, .ed-drawer-login) {
		min-height: 44px;
		font-size: var(--type-ui);
	}
	.ed :is(.ed-drawer-link, .ed-drawer-signout) {
		display: flex;
		align-items: center;
		font-weight: 500;
	}
	/* A sub-level panel wears the drawer's own surface. */
	.ed .ed-subpanel {
		background: var(--ed-surface);
	}
	.ed .ed-drawer-user p {
		font-size: var(--type-label);
	}

	.ed .ed-drawer-link {
		color: var(--ed-ink);
		font-family: var(--ed-body);
		border-radius: var(--ed-radius);
		transition:
			background var(--motion-fast) var(--motion-ease),
			color var(--motion-fast) var(--motion-ease),
			transform var(--motion-fast) var(--motion-ease);
	}

	.ed .ed-drawer-link:hover {
		background: var(--ed-canvas);
		color: hsl(var(--primary-ink));
	}

	.ed .ed-drawer-link :global(svg) {
		color: var(--ed-soft);
		transition: color var(--motion-fast) var(--motion-ease);
	}

	.ed .ed-drawer-link:hover :global(svg) {
		color: hsl(var(--primary-ink));
	}

	.ed .ed-contact {
		min-height: 44px;
		color: var(--ed-soft);
		font-size: var(--type-label);
		transition: color var(--motion-fast) var(--motion-ease);
	}

	.ed .ed-contact:hover {
		color: hsl(var(--primary-ink));
	}

	.ed .ed-contact :global(svg) {
		color: var(--ed-soft);
	}
</style>
