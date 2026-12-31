<script lang="ts">
	import { productHref } from '$lib/product/href'
	import LinePack from '$lib/components/cart/line-pack.svelte'
	import { Button } from '$lib/components/ui/button'
	import { AlertCircle, Check, ChevronDown, LockKeyhole, ShoppingBag, Tag, Trash2, X } from '@lucide/svelte'
	import { fireGTagEvent } from '$lib/core/utils/index.js'
	import { formatPrice, taxIsPending, totalLabel } from '$lib/utils/price'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { Skeleton } from '$lib/components/ui/skeleton/index.js'
	import { page } from '$app/state'
	import Checkbox from '$lib/components/ui/checkbox/checkbox.svelte'
	import OrderTrustBadges from '$lib/core/components/plugins/order-trust-badges.svelte'
	import CouponsDrawer from '$lib/components/coupon/coupons-drawer.svelte'
	import { CartModule } from '$lib/core/composables/index.js'
	import { cartService } from '$lib/core/services'
	import CheckoutHeader from '$lib/components/checkout/checkout-header.svelte'
	import PriceSummary from '$lib/components/checkout/price-summary.svelte'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import { linePicture } from '$lib/customizer/line'
	import LineDesign from '$lib/customizer/line-design.svelte'
	import { tweened } from 'svelte/motion'
	import { cubicOut } from 'svelte/easing'
	import CheckoutButton from '$lib/components/buttons/checkout-button.svelte'
	import OrderBlockNotice from '$lib/components/order/order-block-notice.svelte'
	import { orderBlock } from '$lib/order/rules'
	import { toast } from 'svelte-sonner'
	import { onDestroy, onMount } from 'svelte'
	import FreeDeliveryBar from '$lib/components/cart/free-delivery-bar.svelte'
	import CartOffers from '$lib/components/cart/cart-offers.svelte'
	import { autoMarked, lineSavingNote, lineSavings, type BagOffer } from '$lib/product/upsells'
	import { fade } from '$lib/motion'
	import CartCrossSells from '$lib/components/cart/cart-cross-sells.svelte'
	import { trackViewCart } from '$lib/analytics'
	import LineOrderFile from '$lib/components/order-files/line-order-file.svelte'
	import LineSize, { lineProduct } from '$lib/components/cart/line-size.svelte'
	import LineGiftWrap from '$lib/components/cart/line-gift-wrap.svelte'
	import { giftWrapEstimate } from '$lib/utils/gift-wrap'
	import { lineSizes } from '$lib/product/size-choice.svelte'
	import { MAX_QTY, lineFloor, lineMinLabel, parseQty } from '$lib/utils/qty'

	const cartModule = new CartModule()
	const cartState = cartModule.cartState

	// Keyed by line id, matching the store: cart.svelte.js resolves `lineId = cart_item?.id` and
	// flips `updatingItem[lineId]` around each mutation. Wrapped in a typed accessor because the
	// connector's CartLineItem type resolves without its own fields in this file — the same drift
	// that makes `item.qty`, `item.price` and `item.mrp` error throughout.
	// `any` on purpose: the connector's CartLineItem type resolves without its own fields in this
	// file, so a structural type here is rejected as having "no properties in common" with it.
	const isUpdating = (item: any) => !!cartState.updatingItem[item?.id]

	// Tell a failed load apart from a genuinely empty bag.
	//
	// The shared cart store catches its own hydration failure, logs "bag may display empty" and
	// resolves anyway, so a dropped connection, an expired session or a server error all landed in
	// the empty-bag branch. A shopper who had added items was told the bag was empty, with no
	// message, no retry and no sign anything had failed. Re-adding everything or abandoning the
	// purchase is the reasonable response to that.
	//
	// The store keeps its cart id in localStorage, so a stored id with no cart behind it is exactly
	// the failure case the store swallowed. `reload` counts retries and re-runs the store's own
	// hydration.
	// Whether the bag has reached the store's free delivery, as the bar above the lines reports it.
	let freeDelivery = $state(false)
	let reloads = $state(0)
	let cartLoadFailed = $state(false)

	function detectFailedLoad() {
		if (typeof window === 'undefined') return
		let storedCartId: string | null = null
		try {
			storedCartId = window.localStorage.getItem('cart_id')
		} catch {
			// Storage blocked; there is no id to contradict, so treat it as a genuinely empty bag.
		}
		// `any` view for the same reason the rest of this file uses one: the connector's CartExtended
		// type resolves here without its own fields.
		cartLoadFailed = !!storedCartId && !(cartState.cart as any)?.id
	}

	// The store's promise resolves whether hydration succeeded or not, so the check has to happen
	// after it settles rather than during render.
	onMount(async () => {
		try {
			await cartState.hasLoaded
		} catch {
			// Resolved or rejected, the check below is what decides.
		}
		detectFailedLoad()
	})

	async function retryCartLoad() {
		cartLoadFailed = false
		reloads += 1
		try {
			await (cartState as any).setState?.()
		} catch {
			// Swallowed the same way the store does; detectFailedLoad decides what to show.
		}
		detectFailedLoad()
	}
	const discountCouponsPlugin = $derived(page?.data?.store?.plugins?.isDiscountCoupons)

	// Removing a line is one tap with no dialog, so offer an undo instead of a blocking confirm.
	// The offer belongs to this page: it stayed over the address step after Checkout (SNX-024).
	let undoToast: string | number | undefined
	onDestroy(() => {
		if (undoToast !== undefined) toast.dismiss(undoToast)
	})
	function removeItem(e: Event, item: any) {
		cartModule.removeItem(e, item)
		undoToast = toast('Removed from your bag', {
			action: {
				label: 'Undo',
				onClick: async () => {
					try {
						// The cart store's add cannot carry a design, so the line goes back through the service.
						cartState.cart = await cartService.addToCart({
							cartId: (cartState.cart as any)?.id || cartState.retrieveCartId(),
							qty: item.qty,
							productId: item.productId,
							variantId: item.variantId,
							designId: item.designId
						})
					} catch (err) {
						toast.error(err instanceof Error ? err.message : 'Could not put it back in your bag')
					}
				}
			}
		})
	}

	// The Qty chip sets the number outright. A lower one is reported as the stepper's minus was.
	function setQty(item: any, qty: number) {
		if (!qty || qty === item.qty) return
		// A product sold in a minimum (D436) goes no lower than the rest of the bag allows.
		if (qty < lineFloor(item, cartState.cart?.lineItems || [])) {
			toast.error(lineMinLabel(item) || 'Minimum order')
			return
		}
		if (qty < item.qty) fireGTagEvent('remove_from_cart', { items: [{ ...item, qty: item.qty - qty }], price: item.price })
		cartState.update({ qty, lineId: item.id, productId: item.productId, variantId: item.variantId })
	}
	// Ten choices from the lowest the line can go (1, or a minimum's floor), or up to the line's own
	// quantity when it is already more.
	function qtyOptions(item: any) {
		const floor = lineFloor(item, cartState.cart?.lineItems || [])
		return Array.from({ length: Math.max(floor + 9, item.qty) - floor + 1 }, (_, i) => floor + i)
	}
	// The line whose chip "More…" turned into a box to type any quantity into.
	let typingLine = $state<string | null>(null)
	function typedQty(item: any, el: HTMLInputElement) {
		typingLine = null
		const qty = parseQty(el.value)
		if (qty === null) {
			if (el.value.trim()) toast.error(`Enter a whole number from 1 to ${MAX_QTY}`)
			return
		}
		setQty(item, qty)
	}
	function focusAndSelect(el: HTMLInputElement) {
		el.focus()
		el.select()
	}

	// What the lines save on their MRP, apart from a code's discount, for the price breakup.
	const mrpSaving = $derived(
		(cartState.cart?.lineItems || []).reduce((acc, item) => acc + Math.max(0, (item.mrp || item.price) - item.price) * item.qty, 0)
	)
	const totalSavings = $derived(mrpSaving + (cartState.cart?.discountAmount || 0))

	// The bag's products, as a key the suggestions are re-asked on (D133).
	const bagProducts = $derived(
		(cartState.cart?.lineItems || [])
			.map((item: any) => item.productId)
			.sort()
			.join(',')
	)

	// Shown twice — the summary row and the pinned mobile bar — and `total` is absent from the
	// resolved CartExtended type here, the same drift as the line-item fields above, so it is read
	// through an `any` view once.
	// Items wrapped by item (D433) add to the estimate here; checkout shows the engine's own figure.
	const giftWrap = $derived(giftWrapEstimate(cartState.cart, page?.data?.store?.plugins?.giftWrap))
	const estimatedTotal = $derived((Number((cartState.cart as any)?.total) || 0) + (giftWrap ?? 0))
	const cartTotal = $derived(formatPrice(estimatedTotal, page?.data?.store?.currency?.code))

	const animatedSavings = tweened(0, {
		duration: 1000,
		easing: cubicOut
	})

	$effect(() => {
		animatedSavings.set(totalSavings)
	})

	// Once per visit to the bag, as soon as it has loaded with something in it.
	let cartViewSent = false
	$effect(() => {
		if (cartViewSent || !cartState.cart?.lineItems?.length) return
		cartViewSent = true
		trackViewCart(cartState.cart, page.data?.store?.currency?.code)
	})

	// One busy flag for the whole page. `cartModule.loadingForCart` is declared in the core
	// composable and never assigned, so the branch that used it was unreachable and the summary kept
	// asserting the old figures at full contrast while a quantity change was still in flight — a
	// shopper could start checkout against a total that had already moved. The store does flip
	// `updatingItem[lineId]` around every line mutation, so that map plus `isUpdatingCart` is the
	// honest answer.
	const isBusy = $derived(!!cartState.isUpdatingCart || Object.values(cartState.updatingItem || {}).some(Boolean))

	// Until a shipping address exists the shipping cost is unknown, so the bottom line is an
	// estimate. Naming it "Total" one row under "Address required" was the defect.
	const shippingResolved = $derived(!!cartState.cart?.shippingAddress)
	const taxPending = $derived(taxIsPending(page?.data?.store?.currency?.includesTax, cartState.cart as any))

	const currencyCode = $derived(page?.data?.store?.currency?.code)

	// Buy X get Y (GoCommerce D466): the lines the typed code, or the automatic offer checkout
	// will take, gives free or at a percentage off, marked on the line itself.
	let bagOffers = $state<BagOffer[]>([])
	const savingCode = $derived(cartState.cart?.couponCode || autoMarked(bagOffers, cartState.cart?.couponCode))
	const savings = $derived(lineSavings((cartState.cart as any)?.discountLines, bagOffers, savingCode))
	const savingPercent = $derived(
		bagOffers.find((o) => o.code.toUpperCase() === String(savingCode ?? '').toUpperCase())?.value ?? null
	)
	// A pause on orders or a minimum the bag is under (GoCommerce D271) holds checkout here.
	const block = $derived(orderBlock(page?.data?.store?.plugins, (cartState.cart as any)?.subtotal))
	const cartSubtotal = $derived(formatPrice(cartState.cart?.subtotal, currencyCode))
</script>

<!-- Quantity is one small "Qty: 1" chip, as on the big Indian shopping apps (owner: "keep the qty
     section minimal"). A real select lies invisible over it, 44px tall, so a tap opens the phone's
     own picker and the tap target stays 44px. -->
{#snippet quantitySelector(item: any)}
	{#if typingLine === item.id}
		<!-- inputmode opens the phone's number pad; leaving the box or pressing Enter sets it. -->
		<label
			class="inline-flex h-7 items-center gap-1 rounded-sm border border-border bg-background pl-2 text-xs font-medium text-foreground focus-within:ring-2 focus-within:ring-ring"
		>
			<span aria-hidden="true">Qty:</span>
			<input
				type="text"
				inputmode="numeric"
				pattern="[0-9]*"
				maxlength="3"
				autocomplete="off"
				enterkeyhint="done"
				value={item.qty}
				aria-label="Quantity of {item.title}"
				use:focusAndSelect
				onkeydown={(e) => {
					if (e.key === 'Enter') e.currentTarget.blur()
					if (e.key === 'Escape') {
						// Back to the bag's figure first, in case removing the box fires its blur.
						e.currentTarget.value = String(item.qty)
						typingLine = null
					}
				}}
				onblur={(e) => typedQty(item, e.currentTarget)}
				class="h-full w-10 bg-transparent text-center font-semibold tabular-nums focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
			/>
		</label>
	{:else}
		<label
			class="relative inline-flex h-7 items-center gap-1 rounded-sm border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors duration-150 focus-within:ring-2 focus-within:ring-ring hover:bg-muted {isUpdating(
				item
			)
				? 'opacity-60'
				: ''}"
		>
			<span aria-hidden="true">Qty:</span>
			{#if isUpdating(item)}
				<Spinner size={3} label="Updating quantity" />
			{:else}
				<span class="font-semibold tabular-nums" aria-hidden="true">{item.qty}</span>
			{/if}
			<ChevronDown class="size-3.5 text-muted-foreground" aria-hidden="true" />
			<select
				class="absolute inset-x-0 top-1/2 h-11 w-full -translate-y-1/2 cursor-pointer opacity-0 disabled:cursor-default"
				aria-label="Quantity of {item.title}"
				value={item.qty}
				disabled={isUpdating(item)}
				onchange={(e) => {
					if (e.currentTarget.value === 'more') {
						e.currentTarget.value = String(item.qty)
						typingLine = item.id
						return
					}
					const qty = Number(e.currentTarget.value)
					// Back to the bag's figure until the bag itself moves, so a refused change does not leave
					// the picker showing a quantity the bag does not have.
					e.currentTarget.value = String(item.qty)
					setQty(item, qty)
				}}
			>
				{#each qtyOptions(item) as n (n)}
					<option value={n}>{n}</option>
				{/each}
				<option value="more">More…</option>
			</select>
		</label>
	{/if}
{/snippet}

{#snippet removeButton(item: any)}
	<Button
		variant="ghost"
		size="icon"
		class="hit-44 text-muted-foreground hover:border-transparent hover:bg-destructive/10 hover:text-destructive max-md:size-8"
		aria-label="Remove {item.title} from bag"
		disabled={isUpdating(item)}
		onclick={(e) => removeItem(e, item)}
	>
		<Trash2 class="size-4" />
	</Button>
{/snippet}

<!-- The first load used to be one 34px spinner in an otherwise blank 384px region, then the whole
     page snapped in. These skeletons hold the real layout so nothing jumps. -->
{#snippet loadingSkeleton()}
	<div class="grid gap-3 sm:gap-8 lg:grid-cols-[1fr_380px]" role="status" aria-busy="true">
		<div class="min-w-0 divide-y divide-border overflow-hidden rounded-radius sm:border">
			{#each [0, 1] as row (row)}
				<div class="flex gap-3 py-2.5 sm:gap-5 sm:p-5">
					<Skeleton class="h-24 w-[4.5rem] shrink-0 sm:h-36 sm:w-28" />
					<div class="flex min-w-0 flex-1 flex-col gap-2">
						<Skeleton class="h-4 w-2/3" />
						<Skeleton class="h-4 w-1/3" />
						<div class="mt-auto flex items-center justify-between">
							<Skeleton class="h-7 w-16" />
							<Skeleton class="size-8 md:size-9" />
						</div>
					</div>
				</div>
			{/each}
		</div>
		<div class="flex flex-col gap-3">
			<Skeleton class="h-12 w-full" />
			<Skeleton class="h-64 w-full" />
		</div>
	</div>
	<span class="sr-only">Loading your bag</span>
{/snippet}

<svelte:head>
	<title>Cart - {page?.data?.store?.name || ''}</title>
</svelte:head>

<div class="cart-page py-3 sm:py-8">
	<div class="page-width">
		{#if page.data?.themeParts?.BagHeading}
			{@const BagHeading = page.data.themeParts.BagHeading}
			<!-- A store theme's own heading (src/themes/<id>/components.ts). `any`: the connector's
			     CartLineItem type resolves without its fields here (see isUpdating). -->
			<BagHeading count={(cartState.cart?.lineItems ?? []).reduce((total: number, item: any) => total + (Number(item?.qty) || 0), 0)} />
		{:else}
			<CheckoutHeader step={1} />

			<!-- The page had no h1 at all: the step indicator above is a progress control, not a heading,
			     so a screen-reader user landed on a page with nothing naming it and the document outline
			     started at h2. Visually hidden because the step indicator already says Cart on screen. -->
			<h1 class="sr-only">Your bag</h1>
		{/if}

		{#await cartState.hasLoaded}
			{@render loadingSkeleton()}
		{:then _}
			{#if cartLoadFailed}
				<!-- Same shape as the orders page's error state: say what failed, and offer the one
				     action that can fix it. -->
				<div class="flex h-[60vh] flex-col items-center justify-center px-6 text-center">
					<div class="mb-6 rounded-full bg-destructive/10 p-6">
						<AlertCircle class="h-10 w-10 text-destructive" />
					</div>
					<h2 class="mb-2 text-xl font-semibold text-foreground">We couldn't load your bag</h2>
					<p class="mb-6 max-w-sm text-sm text-muted-foreground">
						Your items are still saved. This is usually a connection problem, so trying again often works.
					</p>
					<Button onclick={retryCartLoad} class="h-11 px-6">Try again</Button>
				</div>
			{:else if !cartState.cart?.lineItems?.length}
				<div class="cart-empty flex h-[60vh] flex-col items-center justify-center px-6 text-center">
					<div class="cart-empty__icon mb-6 rounded-full bg-muted p-7">
						<ShoppingBag class="h-10 w-10 text-muted-foreground" />
					</div>
					<h2 class="cart-empty__title mb-2 text-xl font-semibold text-foreground">Your bag is empty</h2>
					<p class="mb-6 max-w-sm text-sm text-muted-foreground">Looks like you haven't added anything to your bag yet.</p>
					<Button href="/" class="h-11 px-6">Start shopping</Button>
				</div>
			{:else}
				<div class="cart-grid grid gap-3 sm:gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
					<!-- Left column. `min-w-0` keeps a wide min-content child from stretching the column
					     past the viewport and scrolling the page sideways on a phone. -->
					<div class="min-w-0">
						<FreeDeliveryBar
							subtotal={cartState.cart?.subtotal}
							country={(cartState.cart as any)?.shippingAddress?.country ?? ''}
							bind:qualifies={freeDelivery}
							quiet={!!page.data?.store?.plugins?.hideFreeDelivery?.active}
						/>

						<div
							class="cart-lines h-fit divide-y divide-border overflow-hidden rounded-radius sm:border {cartModule.partialCheckoutEnabled
								? '[&>div:nth-child(2)]:max-sm:!border-t-0'
								: ''}"
						>
							<!-- Root checkbox -->
							{#if cartModule.partialCheckoutEnabled}
								<div class="flex items-center gap-2 px-4 py-2">
									<Checkbox
										id="allItemsChecked"
										checked={cartModule.allItemsChecked}
										indeterminate={cartModule.isIndeterminate}
										onCheckedChange={cartModule.handleRootCheckedChange}
									/>
									<label for="allItemsChecked" class="text-sm text-muted-foreground hover:cursor-pointer">Select all items</label>
								</div>
							{/if}

							{#each cartState.cart?.lineItems || [] as item (item.id)}
								{@const picture = linePicture(item)}
								<!-- The size has its own chip beside Qty once the product says which value it is. -->
								{@const size = lineSizes(lineProduct(item), item)?.value}
								<!-- The row used to be one anchor with `target="_blank"` wrapping seven buttons, so
								     assistive technology announced a link containing a stepper, invalid markup put
								     interactive controls inside an anchor, and a tap on the row's empty space opened a
								     second tab. Only the thumbnail and the title are links now, in this tab, which is
								     the pattern the drawer row already followed. -->
								<div class="cart-line flex gap-3 py-2.5 sm:gap-5 sm:p-5">
									{#if cartModule.partialCheckoutEnabled}
										<label
											for={item.id}
											class="-my-2.5 flex shrink-0 items-center px-3 hover:cursor-pointer sm:-my-5 sm:-ml-5 {item.isSelectedForCheckout
												? 'bg-muted'
												: 'hover:bg-muted/50'}"
										>
											<Checkbox
												id={item.id}
												class="invisible absolute"
												bind:checked={item.isSelectedForCheckout}
												onCheckedChange={(e) => cartModule.handleCheckedChange(e, item)}
											/>
											<Check class="size-5 {item.isSelectedForCheckout ? 'text-foreground' : 'text-muted-foreground/40'}" strokeWidth={2.5} />
										</label>
									{/if}

									<a
										href={productHref(item.slug)}
										data-vt-product-media={item.slug}
										class="cart-thumb block w-[4.5rem] shrink-0 self-start overflow-hidden rounded-md bg-muted sm:w-28"
										style="aspect-ratio: var(--product-image-ratio, 3 / 4)"
										aria-label="View {item.title}"
									>
										<LazyImg src={picture.src} alt={picture.alt} class="h-full w-full object-cover object-top" />
									</a>

									<div class="flex min-w-0 flex-1 flex-col gap-1 sm:gap-2">
										<div class="flex items-start justify-between gap-3">
											<div class="min-w-0 flex-1">
												<a href={productHref(item.slug)} class="block">
													<h3 class="line-clamp-2 text-sm font-medium text-foreground sm:text-base">{item.title}</h3>
												</a>
												<LineDesign line={item} {currencyCode} />
												<LinePack line={item} class="mt-0.5" />
												{#if lineMinLabel(item)}<p class="mt-0.5 text-xs text-muted-foreground">{lineMinLabel(item)}</p>{/if}

												{#if item.variant?.options?.length}
													<div class="mt-1 flex flex-wrap gap-1 sm:mt-1.5 sm:gap-1.5">
														{#each item.variant.options as option}
															<!-- Some connectors send the value without its option name ("Black", not "Colour: Black"); the value alone still tells the shopper which size and colour they chose. -->
															{#if option?.value && option.value !== size}
																<span
																	class="inline-flex items-center rounded-sm border border-border px-1.5 text-xs text-muted-foreground sm:px-2 sm:py-0.5"
																>
																	{option.option?.title ? `${option.option.title}: ` : ''}{option.value}
																</span>
															{/if}
														{/each}
													</div>
												{/if}
											</div>

											<div class="shrink-0 text-right">
												{#if isUpdating(item)}
													<!-- A stale figure at full contrast reads as settled. -->
													<Skeleton class="h-5 w-20" />
												{:else}
													<p class="text-sm font-semibold text-foreground sm:text-base">
														{formatPrice(item.price * item.qty, currencyCode)}
													</p>
													{#if (item.mrp ?? 0) > item.price}
														<p class="text-xs text-muted-foreground line-through">
															{formatPrice((item.mrp ?? 0) * item.qty, currencyCode)}
														</p>
													{/if}
												{/if}
											</div>
										</div>

										<!-- Supporting text at 12px in the muted *text* token. The unit price used to render
										     at 10px in a 2.54:1 grey, and in two different greys depending on breakpoint. -->
										{#if (item as any).addOnId}
											<!-- Bought from Complete the set (D133): the engine keeps this price while the product it came with is in the bag. -->
											<p class="text-xs text-muted-foreground">
												Offer price with {(cartState.cart?.lineItems || []).find((l: any) => l.productId === (item as any).addOnFor && !l.addOnId)
													?.title ?? 'its product'}
											</p>
										{/if}
										{#if savings.get(String(item.id))}
											{@const s = savings.get(String(item.id))!}
											<p class="text-xs font-semibold text-success" data-testid="line-offer" in:fade>
												{lineSavingNote(s, savingPercent)} with {savingCode}, you save {formatPrice(s.amount, currencyCode)}
											</p>
										{/if}
										<!-- Phones leave the line's saving to its struck-out MRP and the bag's saving
										     under the price summary; a third green line per item cost a row each. -->
										{#if (item.mrp ?? 0) > item.price}
											<p class="text-xs font-medium text-success max-sm:hidden">
												You saved {formatPrice((item.mrp ?? 0) * item.qty - item.price * item.qty, currencyCode)}
											</p>
										{:else if item.qty > 1}
											<p class="text-xs text-muted-foreground">
												{formatPrice(item.price, currencyCode)} each
											</p>
										{/if}

										<div class="mt-auto flex items-center justify-between gap-3 sm:pt-2">
											<div class="flex items-center gap-2">
												{@render quantitySelector(item)}
												<LineSize line={item} />
											</div>
											{@render removeButton(item)}
										</div>
										<LineGiftWrap line={item} />
										<LineOrderFile line={item} />
									</div>
								</div>
							{/each}
						</div>
					</div>

					<!-- Right column - order summary. It spans both rows on desktop so the suggestions can
					     sit under the items there and under the summary on a phone, where the total comes
					     straight after the bag. -->
					<div class="cart-side flex flex-col gap-3 lg:sticky lg:top-24 lg:row-span-2">
						<!-- coupon applied-->
						{#if cartState.cart?.couponCode}
							<div class="flex items-center justify-between gap-3 rounded-radius border border-border bg-background px-3 py-2">
								<p class="text-sm font-medium text-foreground">Coupon applied</p>
								<div class="flex items-center gap-1">
									<p class="rounded-sm bg-muted px-2 py-1 text-sm font-medium text-muted-foreground">
										{cartState.cart?.couponCode}
									</p>
									<Button
										variant="ghost"
										size="icon"
										class="text-muted-foreground hover:border-transparent hover:text-destructive"
										aria-label="Remove coupon {cartState.cart?.couponCode}"
										onclick={() => cartState.removeCoupon()}
									>
										<X class="size-4" />
									</Button>
								</div>
							</div>
						{/if}

						<!-- Offering a promo box a backend cannot honour is a dead end: every code the shopper
						     tries comes back "Discount codes are not available on this store". Gate it on the
						     store's own toggle, the way the wishlist and search are gated — a backend with no
						     discount engine sets `isDiscountCoupons.active` false and simply shows no box.
						     `undefined` keeps the box, for stores that predate the toggle. -->
						{#if discountCouponsPlugin?.active !== false}
							<CartOffers
								subtotal={cartState.cart?.subtotal}
								applied={cartState.cart?.couponCode}
								apply={(code) => cartState.applyCoupon(code)}
								bind:offers={bagOffers}
							/>
							<CouponsDrawer />
						{/if}

						<div class="cart-summary rounded-radius border border-border bg-background p-3 shadow-xs sm:p-4 md:p-5">
							<h2 class="cart-summary__title mb-2 text-sm font-semibold text-foreground sm:mb-4">Price summary</h2>

							<!-- The four hand-written copies of this block had drifted; this is the shared one, and
							     it is what moves the bottom line to "Estimated total" while shipping is unknown. -->
							<PriceSummary
								{freeDelivery}
								subtotal={cartState.cart?.subtotal}
								{mrpSaving}
								discount={cartState.cart?.discountAmount}
								discountLabel={cartState.cart?.couponCode ? `Discount (${cartState.cart.couponCode})` : 'Discount'}
								shipping={cartState.cart?.shippingCharges}
								tax={(cartState.cart as any)?.tax}
								{giftWrap}
								total={estimatedTotal}
								{currencyCode}
								{shippingResolved}
								{taxPending}
								loading={isBusy}
							/>

							<!-- Announced once, politely: a quantity change moved the subtotal with no signal at all
							     for a screen-reader user. -->
							<p class="sr-only" aria-live="polite" aria-atomic="true">
								{isBusy ? 'Updating your bag' : `Subtotal ${cartSubtotal}, ${totalLabel(shippingResolved, taxPending).toLowerCase()} ${cartTotal}`}
							</p>

							{#if totalSavings > 0}
								<p class="mt-3 flex items-center gap-1.5 rounded-sm bg-success/5 px-2 py-1.5 text-xs font-medium text-success sm:text-sm">
									<Tag class="size-3.5 shrink-0" aria-hidden="true" />
									<span>You save <span class="font-bold">{formatPrice($animatedSavings, currencyCode)}</span> on this order</span>
								</p>
							{/if}

							<!-- Phones have the trust badges straight under this card saying the same thing. -->
							<div class="mt-5 flex items-center justify-center gap-2 rounded-radius bg-muted/50 px-4 py-2.5 max-sm:hidden">
								<LockKeyhole class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
								<p class="text-xs text-muted-foreground">Secure 256-bit encryption</p>
							</div>

							{#if !cartModule.noItemsChecked}
								<OrderBlockNotice {block} currency={currencyCode} class="mt-4" />
								<CheckoutButton
									onclick={cartModule.gotoCheckout}
									loading={cartModule.loadingForCheckout}
									disabled={isBusy || !!block}
									total={cartTotal}
									totalLabel={totalLabel(shippingResolved, taxPending)}
									class="mt-4"
								/>
							{:else}
								<div class="mt-4 rounded-radius border border-warning/40 bg-warning/10 p-3 text-center text-xs font-medium text-foreground">
									Select items to proceed
								</div>
							{/if}
						</div>

						<OrderTrustBadges />
					</div>

					<div class="min-w-0 lg:col-start-1">
						<CartCrossSells productIds={bagProducts} add={(p) => cartState.add({ qty: 1, productId: p.productId, variantId: p.variantId })} />
					</div>
				</div>
			{/if}
		{:catch}
			<!-- The catch branch used to render "Your cart is empty", so a shopper whose bag failed to
			     hydrate was told the items were gone. Same error shape as the failed-load state above. -->
			<div class="flex h-[60vh] flex-col items-center justify-center px-6 text-center">
				<div class="mb-6 rounded-full bg-destructive/10 p-6">
					<AlertCircle class="h-10 w-10 text-destructive" />
				</div>
				<h2 class="mb-2 text-xl font-semibold text-foreground">We couldn't load your bag</h2>
				<p class="mb-6 max-w-sm text-sm text-muted-foreground">
					Your items are still saved. This is usually a connection problem, so trying again often works.
				</p>
				<Button onclick={retryCartLoad} class="h-11 px-6">Try again</Button>
			</div>
		{/await}
	</div>
</div>
