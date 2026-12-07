<script lang="ts">
	import { setCartState, setProductState, setWishlistState } from '$lib/core/stores/index.js'
	import Nav from '$lib/components/nav/nav.svelte'
	import LocationBar from '$lib/components/address/location-bar.svelte'
	import Footer from '$lib/components/common/footer.svelte'
	import { StorePlugins } from '$lib/core/components/index.js'
	import ConversationalShopping from '$lib/components/chat/conversational-shopping.svelte'
	import ShopAssistant from '$lib/components/chat/shop-assistant.svelte'
	import SignupPopup from '$lib/components/common/signup-popup.svelte'
	import ReferralCapture from '$lib/components/common/referral-capture.svelte'
	import type { LayoutProps } from './$types'
	import { page } from '$app/state'
	import { hasConfiguredSupportChat } from '$lib/components/common/store-capabilities.js'
	import { onFirstInteraction } from '$lib/utils/on-first-interaction'
	import { onMount } from 'svelte'
	import BottomNav from '$lib/components/nav/bottom-nav.svelte'
	import MaxChat from '$lib/components/common/max-chat.svelte'
	import { themeOptions } from '$lib/composer/theme-options'

	const { children }: LayoutProps = $props()

	// StorePlugins mounts the support-chat widget, and the core component falls back to a demo
	// account id when the merchant switches the plugin on without filling one in — which puts another
	// business's inbox on the storefront. Mount it only once an account is actually configured.
	// Checkout gets its own reduced chrome. Carrying the full category nav, search, wishlist,
	// account and the entire footer link list through every step is the distraction the rulebook
	// warns about: tabbing forward from the last address field reached the footer links in three
	// presses. The code already treats checkout as special — the cart drawer is suppressed there
	// and a dedicated step rail exists — so this makes the rest of the chrome agree.
	const isCheckout = $derived(page.url.pathname.startsWith('/checkout'))

	// The store's mobile bottom bar (D396), never at checkout, which keeps its own pay button there.
	const options = $derived(themeOptions(page.data?.themeSettings))
	const showBottomBar = $derived(options.mobile_bottom_bar && !isCheckout)
	// Everything fixed to the foot of a phone screen (sticky buy and filter bars, the cookie notice,
	// floating chat buttons) adds this to its bottom, so the bar never covers it. Set on :root because
	// some of them, the cookie notice among them, are mounted outside this layout. A fixed string.
	// Only a store with the bar on draws edge to edge (viewport-fit=cover; the later viewport tag
	// wins), so the bar clears the phone's home indicator; the side insets keep a landscape notch
	// off the page. A store with the bar off renders exactly as before.
	const BOTTOM_BAR_SPACE =
		'<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover" />' +
		'<style>@media (max-width: 767.98px) { :root { --bottom-bar-space: calc(4rem + 1px + env(safe-area-inset-bottom, 0px)); } }' +
		' body { padding-left: env(safe-area-inset-left, 0px); padding-right: env(safe-area-inset-right, 0px); }</style>'

	const supportChatConfigured = $derived(hasConfiguredSupportChat(page.data?.store?.plugins))

	// The chat widget's scripts load on the visitor's first interaction rather than with the page,
	// so they never compete with first paint. StorePlugins injects them as soon as it mounts.
	let interacted = $state(false)
	onMount(() => onFirstInteraction(() => (interacted = true)))

	setCartState()
	setProductState()
	setWishlistState()
</script>

<!-- No <link rel="icon"> here: the root layout already emits one for every route *with* a
     /favicon.png fallback. This one had no fallback, and since browsers take the last rel=icon,
     a store with no configured favicon shipped a bare <link rel="icon"> that resolved to the
     HTML page itself — blank favicon on the storefront, correct one on /my and /blog. -->

<svelte:head>
	{#if showBottomBar}
		{@html BOTTOM_BAR_SPACE}
	{/if}
</svelte:head>

<div class="flex min-h-screen flex-col justify-between">
	<!-- z-index here has to out-bid the hand-rolled overlays (cart drawer z-[10000000], share sheet
	     z-[9999997], mobile bottom nav z-[1000001]) or the focused skip link renders *behind* them.
	     ponytail: escalation, not a scale — the real fix is a named z scale in tailwind.config.ts
	     (z-header/dropdown/drawer/modal/toast/skip) applied across all the arbitrary values. -->
	<a
		href="#main"
		class="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[10000001] focus:rounded focus:bg-card focus:p-3 focus:shadow"
	>
		Skip to main content
	</a>
	{#if !isCheckout}
		<Nav />
		<!-- D413: under every theme's header, on the home page only, when the store switched it on. The
		     header stays sticky; the bar scrolls away under it, like the page below. -->
		{#if page.route?.id === '/(www)' && page.data?.store?.plugins?.locationBar?.active}
			<LocationBar />
		{/if}
	{/if}
	<!-- Checkout draws its own <main id="main"> between its header and footer, so here it is a plain
	     box: nesting the two put two main landmarks and two #main ids on every checkout page. -->
	<svelte:element this={isCheckout ? 'div' : 'main'} id={isCheckout ? undefined : 'main'} class="inter-gap flex min-h-screen flex-1 flex-col">
		{@render children()}
	</svelte:element>
	{#if !isCheckout}
		<Footer />
	{/if}
	{#if showBottomBar}
		<!-- Room under the footer, so its last links scroll clear of the bar. -->
		<div class="shrink-0 md:hidden" style="height: var(--bottom-bar-space, 0px)" aria-hidden="true"></div>
	{/if}
</div>

{#if showBottomBar}
	<BottomNav {options} />
{/if}

{#if supportChatConfigured && interacted}
	<StorePlugins />
{/if}

<!-- Self-gates on the store's admin toggle via /api/commerce-assistant/config -->
<ConversationalShopping />
<!-- Mounted only where the store has the shop-assistant plugin, so an engine without the module is
     never asked; inside, it still waits for GET /x/shop-assistant/status to say it is ready. -->
{#if page.data?.shopAssistant}
	<ShopAssistant />
{/if}
<!-- Self-gates on the newsletter plugin's popup switch, and stays off checkout, cart and account pages. -->
<SignupPopup />
<ReferralCapture />

<!-- Max, the store's chat helper (GoCommerce D419), here where the bag is. -->
<MaxChat />
