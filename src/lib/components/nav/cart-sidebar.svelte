<script lang="ts">
	import { cartDrawerHold } from './cart-drawer-hold.svelte'
	import { shouldRefocusDrawer } from './cart-stray-key'
	import CartItem from '$lib/components/cart/cart-item.svelte'
	import { X, ShoppingBag } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { Skeleton } from '$lib/components/ui/skeleton/index.js'
	import { goto } from '$app/navigation'
	import { formatPrice } from '$lib/utils/price'
	import { getCartState } from '@misiki/kitcommerce-core/stores'
	import { drawer, fade } from '$lib/motion'
	import { page } from '$app/state'
	import { onDestroy, onMount } from 'svelte'
	import { bagBadgeCount } from './bag-badge'
	import { dialog } from '$lib/actions/dialog.js'
	import OrderBlockNotice from '$lib/components/order/order-block-notice.svelte'
	import { orderBlock } from '$lib/order/rules'
	import FreeDeliveryBar from '$lib/components/cart/free-delivery-bar.svelte'
	import CartCrossSells from '$lib/components/cart/cart-cross-sells.svelte'
	import { taxIsPending } from '$lib/utils/price'

	const cartState = getCartState()
	const storeData = $derived(page.data?.store)
	// The slide-out bag (GoCommerce D382), a store setting read by the (www) layout: the bag page's
	// suggestions in the drawer, Checkout straight to the address step, and View bag beside it. Off,
	// the drawer is exactly what it was.
	const bagDrawer = $derived(page.data?.bagDrawer === true)
	// The bag's products, as a key the suggestions are re-asked on: the bag page's own key.
	const bagProducts = $derived(
		(cartState?.cart?.lineItems || [])
			.map((item: any) => item.productId)
			.sort()
			.join(',')
	)
	const addSuggestion = (p: { productId: string; variantId: string }) => cartState!.add({ qty: 1, productId: p.productId, variantId: p.variantId })
	let panel = $state<HTMLElement>()
	// A removed line's button, or a suggestion's + once it is disabled, drops focus to the page, out of
	// the drawer, where the dialog's own Escape and Tab trap no longer hear a key. Catch the key there:
	// Escape still closes, and any other key puts focus back in the drawer first.
	function onStrayKey(e: KeyboardEvent) {
		if (!cartState?.isOpen || !shouldRefocusDrawer(document.activeElement, panel)) return
		if (e.key === 'Escape') closeCart()
		else panel?.focus()
	}
	// Focus goes back to what opened the drawer. The dialog action remembers whatever had focus as it
	// mounts, but Add to bag disables itself while it adds, so by then focus is on the page and the
	// shopper was left at the top of it. The last control focused outside the drawer is the opener.
	let opener: HTMLElement | null = null
	function onFocusIn(e: FocusEvent) {
		if (e.target instanceof HTMLElement && !panel?.contains(e.target)) opener = e.target
	}
	let wasOpen = false
	$effect(() => {
		const open = !!cartState?.isOpen
		if (wasOpen && !open) {
			// Opened from the size sheet, the opener is a size button that closed with the sheet. The
			// product page marks the Add to bag that asked for the size; failing that, its main one.
			const target = opener?.isConnected
				? opener
				: (document.querySelector<HTMLElement>('[data-bag-return]') ?? document.querySelector<HTMLElement>('[data-testid="add-to-cart-button"]'))
			document.querySelectorAll('[data-bag-return]').forEach((el) => el.removeAttribute('data-bag-return'))
			const active = document.activeElement
			if (target && (!active || active === document.body || panel?.contains(active))) target.focus()
		}
		wasOpen = open
	})

	// One busy flag for the whole panel. The old guard read `isUpdatingCart`, which the line-item
	// update path never sets, so the checkout CTA stayed enabled and the subtotal stayed at full
	// contrast while a quantity change was still in flight — a shopper could start checkout against
	// a figure that was already wrong. The store flips `updatingItem[lineId]` around every line
	// mutation, so the two together are the honest answer.
	const isBusy = $derived(!!cartState?.isUpdatingCart || Object.values(cartState?.updatingItem || {}).some(Boolean))

	const subtotal = $derived(formatPrice(cartState?.cart?.subtotal ?? cartState?.cart?.total ?? 0, storeData?.currencyCode))
	const badgeCount = $derived(bagBadgeCount(cartState?.cart))
	const itemCount = $derived(cartState?.cart?.lineItems?.length ?? 0)
	// A pause on orders or a minimum the bag is under (GoCommerce D271).
	const block = $derived(orderBlock(storeData?.plugins, cartState?.cart?.subtotal))
	// Whether the bag has reached the store's free delivery, as the bar in the footer reports it.
	let freeDelivery = $state(false)
	// What is still open until checkout: delivery unless the bar says it is free, and tax unless the
	// prices include it (the bag page's own rule).
	const pending = $derived(
		[!freeDelivery && 'shipping', taxIsPending(storeData?.currency?.includesTax, cartState?.cart as any) && 'taxes'].filter(Boolean).join(' and ')
	)

	const { onClose, onRemoveCartItem } = $props()
	const modalHistoryKey = '__svelteCommerceCartSidebar'
	const titleId = $props.id()
	let ownsHistoryEntry = false
	let isNavigatingFromCart = false

	// Bumps the badge when the count changes, but not for the first render or for the stored bag
	// being restored after mount (`hasLoaded`): a page load is not news. A first add on a fresh
	// session, where there is no bag until then, counts from 0.
	let bumpKey = $state(0)
	let cartRestored = $state(false)
	let previousQty = 0
	onMount(() => {
		const settle = () => {
			previousQty = cartState?.cart?.qty ?? 0
			cartRestored = true
		}
		cartState?.hasLoaded?.then(settle, settle)
	})
	$effect(() => {
		const qty = cartState?.cart?.qty ?? 0
		if (!cartRestored) return
		if (qty !== previousQty) bumpKey++
		previousQty = qty
	})

	// The core nav composable exposes close as `(e) => { e.stopPropagation(); … }`, so every caller
	// that has no event to hand it — the dialog action's Escape key, the popstate handler — threw a
	// TypeError before anything closed. Escape left the drawer open and the focus trap in place,
	// which is the one escape hatch a modal must always have. Give it a no-op event.
	const noopEvent = { stopPropagation() {} } as unknown as Event
	function closeCart(e?: Event) {
		onClose?.(e ?? noopEvent)
	}

	// Auto-open the slide-out cart on any successful add/update action.
	// `showCheckout` is flipped to true by the core store's add()/update() on a
	// user action, but is NOT set during initial cart hydration, so watching it
	// opens the drawer on "add to bag" without spurious opens on page load.
	// Seed the baseline to the mount-time value so only a false→true transition
	// that happens while this component is mounted opens the drawer (avoids a
	// spurious open when returning to a shop page while showCheckout is still on).
	let prevShowCheckout = !!cartState?.showCheckout

	function handleBrowserBack() {
		if (!cartState?.isOpen || !ownsHistoryEntry) return
		ownsHistoryEntry = false
		cartState.isOpen = false
		closeCart()
	}

	onMount(() => {
		window.addEventListener('popstate', handleBrowserBack)
		return () => window.removeEventListener('popstate', handleBrowserBack)
	})

	$effect(() => {
		if (typeof window === 'undefined') return

		if (cartState?.isOpen && !ownsHistoryEntry) {
			history.pushState({ ...history.state, [modalHistoryKey]: true }, '', window.location.href)
			ownsHistoryEntry = true
		} else if (!cartState?.isOpen && ownsHistoryEntry) {
			const isCurrentModalEntry = history.state?.[modalHistoryKey] === true
			ownsHistoryEntry = false
			if (isCurrentModalEntry && !isNavigatingFromCart) history.back()
			isNavigatingFromCart = false
		}
	})

	onDestroy(() => {
		if (typeof window !== 'undefined' && ownsHistoryEntry && history.state?.[modalHistoryKey] === true) {
			history.back()
		}
	})

	// Not on the quick-order page (D255): a shopper there adds row after row, and its own pinned bar
	// already shows the order, so a drawer over the list on every Add would hide the next row. Nor
	// while something holds it shut (cart-drawer-hold): the reel viewer says "Added" in place.
	$effect(() => {
		const showCheckout = !!cartState?.showCheckout
		if (showCheckout && !prevShowCheckout && cartState && !cartState.isOpen && page.url.pathname !== '/order' && !cartDrawerHold.count) {
			cartState.isOpen = true
		}
		prevShowCheckout = showCheckout
	})

	// Leaving the bag for another page. The drawer's history entry is dropped first, so closing it
	// does not run the history.back() above: that back cancelled the navigation it raced, and
	// "Continue shopping" and "Start shopping" never arrived anywhere but on /products itself.
	async function leaveTo(to: string) {
		isNavigatingFromCart = true
		if (typeof window !== 'undefined' && history.state?.[modalHistoryKey] === true) {
			const nextState = { ...history.state }
			delete nextState[modalHistoryKey]
			history.replaceState(nextState, '', window.location.href)
		}
		if (cartState) cartState.isOpen = false
		await goto(to)
	}
</script>

<svelte:window onkeydown={onStrayKey} onfocusin={onFocusIn} />

<!-- No role="navigation": a single toggle button is not a navigation landmark, and an unnamed
     one just adds noise to the screen-reader landmark list. -->
<div class="relative">
	<!-- The box makes the target, not the 20px glyph: 44px on phones, 36px from md up, the same
	     geometry as every other header action. -->
	<button
		data-testid="cart-icon"
		class="motion-press flex h-9 w-9 items-center justify-center rounded-full max-md:h-11 max-md:w-11"
		aria-label="Cart, {cartState?.cart?.qty ?? 0} items"
		aria-expanded={!!cartState?.isOpen}
		onclick={() => {
			if (cartState) cartState.isOpen = !cartState.isOpen
		}}
	>
		<ShoppingBag class="h-5 w-5" />
		{#if badgeCount > 0}
			<!-- The outer span positions; the inner one animates, so the bump never fights the offset. At the
			     glyph's corner, inside the header: pinned to the 44px box's corner and lifted by half its
			     height, it rose above the top of the screen. -->
			<span class="absolute -right-0.5 top-0.5">
				{#key bumpKey}
					<span
						class="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold leading-none text-primary-foreground {bumpKey
							? 'motion-bump'
							: ''}"
					>
						{badgeCount}
					</span>
				{/key}
			</span>
		{/if}
	</button>
	{#if cartState?.isOpen}
		<!-- close cart backdrop. Wrapped because transition directives only work on elements, not on
		     the <Button> component; the wrapper is static, so the fixed button still covers the page. -->
		<div transition:fade>
			<Button
				variant="ghost"
				class="fixed inset-0 z-overlay h-auto w-full rounded-none border-0 bg-foreground/40 hover:bg-foreground/40"
				aria-label="Close cart"
				onclick={closeCart}
			>
				<style>
					body {
						overflow: hidden;
					}
				</style>
				<span class="sr-only">Close cart</span>
			</Button>
		</div>

		<!-- Named z step instead of `z-[10000000]`, tokens instead of `bg-card`: the theme wrapper
		     now sits on <html>, so a panel painted in `bg-background` follows the active theme
		     rather than freezing the default palette into the drawer. -->
		<div
			class="fixed inset-y-0 right-0 z-modal flex w-full flex-col bg-background shadow-z-10 sm:w-[26rem]"
			bind:this={panel}
			in:drawer={{ edge: 'right' }}
			out:drawer={{ edge: 'right' }}
			role="dialog"
			aria-modal="true"
			aria-labelledby={titleId}
			tabindex="-1"
			use:dialog={closeCart}
		>
			<div class="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
				<h2 id={titleId} class="text-base font-semibold text-foreground">
					Your bag
					{#if itemCount > 0}
						<span class="font-normal text-muted-foreground">({cartState.cart.qty})</span>
					{/if}
				</h2>
				<!-- 44px at every width: the one control every shopper must be able to hit. -->
				<Button variant="ghost" size="icon" class="-mr-2 size-11 rounded-full" aria-label="Close cart" onclick={closeCart}>
					<X class="size-5" />
				</Button>
			</div>

			{#if itemCount > 0}
				<div class="min-h-0 flex-1 divide-y divide-border overflow-y-auto px-4">
					{#each cartState.cart?.lineItems || [] as _, i}
						<CartItem bind:cartProduct={cartState.cart.lineItems[i]} removeItem={onRemoveCartItem} />
					{/each}
					{#if bagDrawer}
						<!-- The bag page's suggestions (D133, D134), one tap to add; nothing when there are none. -->
						<div class="py-4 empty:hidden">
							<CartCrossSells productIds={bagProducts} add={addSuggestion} />
						</div>
					{/if}
				</div>

				<div class="shrink-0 border-t border-border bg-muted/40 px-4 py-4 pb-[calc(1rem_+_env(safe-area-inset-bottom))]">
					<!-- The bag page's free-delivery bar, from the same store rates: nothing when the store
					     has no free delivery. -->
					<FreeDeliveryBar
						subtotal={cartState.cart?.subtotal}
						country={(cartState.cart as any)?.shippingAddress?.country ?? ''}
						bind:qualifies={freeDelivery}
					/>
					<div class="flex items-baseline justify-between gap-4">
						<p class="text-sm font-medium text-foreground">Subtotal</p>
						{#if isBusy}
							<!-- Stale figures at full contrast are worse than none: while a line update is in
							     flight the amount is skeletoned rather than left asserting the old number. -->
							<Skeleton class="h-6 w-24" />
						{:else}
							<p class="text-lg font-bold text-foreground">{subtotal}</p>
						{/if}
					</div>
					{#if pending}
						<p class="mt-1 text-xs text-muted-foreground">{pending.replace(/^./, (c) => c.toUpperCase())} calculated at checkout.</p>
					{/if}

					<!-- The drawer had no live region, so a screen-reader user heard nothing when a quantity
					     change moved the subtotal. -->
					<p class="sr-only" aria-live="polite" aria-atomic="true">
						{isBusy ? 'Updating your bag' : `${cartState.cart.qty} items in your bag, subtotal ${subtotal}`}
					</p>

					<OrderBlockNotice {block} currency={storeData?.currencyCode} class="mt-3" />
					<Button
						disabled={isBusy || !!block}
						aria-busy={isBusy}
						onclick={(e) => {
							e.stopPropagation()
							leaveTo(bagDrawer ? '/checkout/address' : '/checkout/cart')
						}}
						class="mt-4 h-12 w-full text-sm font-semibold"
					>
						Checkout
					</Button>
					{#if bagDrawer}
						<Button
							variant="outline"
							onclick={(e) => {
								e.stopPropagation()
								leaveTo('/checkout/cart')
							}}
							class="mt-2 h-11 w-full text-sm font-semibold"
						>
							View bag
						</Button>
					{/if}
					<Button
						variant="link"
						onclick={(e) => {
							e.stopPropagation()
							leaveTo('/products')
						}}
						class="mt-1 h-11 w-full text-sm font-medium text-muted-foreground hover:text-foreground hover:no-underline"
					>
						Continue shopping
					</Button>
				</div>
			{:else}
				<div class="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-10 text-center">
					<div class="mb-4 rounded-full bg-muted p-6">
						<ShoppingBag class="h-9 w-9 text-muted-foreground" />
					</div>
					<p class="text-base font-semibold text-foreground">Your bag is empty</p>
					<p class="max-w-xs text-sm leading-relaxed text-muted-foreground">Nothing here yet. Browse the store and add something you like.</p>
					<Button
						onclick={(e) => {
							e.stopPropagation()
							leaveTo('/products')
						}}
						class="mt-6 h-11 px-8">Start shopping</Button
					>
				</div>
			{/if}
		</div>
	{/if}
</div>
