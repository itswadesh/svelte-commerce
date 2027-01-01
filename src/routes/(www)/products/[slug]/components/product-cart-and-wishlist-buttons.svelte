<script lang="ts">
	import { getContext, tick, untrack } from 'svelte'
	import { page } from '$app/state'
	import { useWishlistTap } from '$lib/wishlist/guest-wishlist.svelte'
	import { EDITOR, openEditor, type EditorHandle } from '$lib/customizer/handle'
	import { madeToDesign } from '$lib/product/designable'
	import { Button } from '$lib/components/ui/button'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { useProductState } from '$lib/core/composables/index.js'
	import { formatPrice, SIGN_IN_FOR_PRICES } from '$lib/utils/price'
	import { signInScreen } from '$lib/sign-in-first'
	import { Check, HeartIcon, Palette, PenLine, ShoppingBag, Zap } from '@lucide/svelte'
	import { fade, fly } from '$lib/motion'
	import EnquiryModal from '$lib/core/components/plugins/enquiry-modal.svelte'
	import BackInStock from './back-in-stock.svelte'
	import { toast } from 'svelte-sonner'
	import { sendPicked } from '$lib/order-files.svelte'
	import { isOutOfStock } from '$lib/product/stock'
	import { addOnPicks, addPicks } from '$lib/product/add-on-picks.svelte'
	import { holdBooking, isBookable, pickFor } from '$lib/product/booking-pick.svelte'
	import { holdRental, needsDates, rangeProblem, rentalPick } from '$lib/product/rental-pick.svelte'
	import { bumpTotal } from '$lib/product/upsells'
	import { goto } from '$app/navigation'
	import * as Drawer from '$lib/components/ui/drawer/index.js'
	import { needsSize, sizeChoice, sizeChoices, sizeOptionOf, stockSourceOf } from '$lib/product/size-choice.svelte'
	import { chosenPack, packsOf } from '$lib/product/packs.svelte'
	import { cartService } from '$lib/core/services'
	import { fireGTagEvent } from '$lib/core/utils/index.js'
	import { minQtyOf, mixVariants, selectionMin, variantCap } from '$lib/utils/qty'
	import MinQuantity from './min-quantity.svelte'
	import { quantityPricesFor, slabFor } from '$lib/product/quantity-prices'
	import MixQuantity from './mix-quantity.svelte'
	import { clearMix, mixCount, mixLines, mixQty } from '$lib/product/mix-picks.svelte'
	import { cartDrawerHold } from '$lib/components/nav/cart-drawer-hold.svelte'
	import { BUY_NOW_CHECKOUT } from '$lib/product/buy-now'

	/**
	 * `compact` is the sticky mobile bar: CTA only, no secondary link, no wishlist.
	 * `hideCta` drops the Add to bag button (the sticky bar is showing it); the wishlist stays from sm up.
	 * On a phone the title section carries the one heart, so the row's own is always hidden there.
	 * `buyNow` is the shop's Buy now switch (lib/product/buy-now.ts): a second button that adds the
	 * same line and goes straight to checkout.
	 */
	const { showWishlist = true, compact = false, hideCta = false, buyNow = false } = $props()

	const productState = useProductState()
	const wishlistTap = useWishlistTap()
	const enquiryPlugin = $derived(page.data?.store?.plugins?.enquiryMode)
	// GoCommerce D449: the engine sends a guest of a members-only shop no price, and takes no add to
	// bag from them, so the button asks them to sign in instead.
	const pricesHidden = $derived(page.data?.product?.price === null)

	let showEnquiryModal = $state(false)

	// Availability is read from the selected variant with the product record as the fallback, so
	// the CTA is correct during SSR too. It used to be gated on `productState.isLoading`, which is
	// true for the whole server render, so the label carried no availability at all until
	// hydration finished.
	// The rule itself is shared with the product schema (src/lib/product/stock.ts).
	const variant = $derived(productState.selectedVariant?.id ? productState.selectedVariant : null)
	// No size picked yet (size-choice.svelte.ts): the button asks for one, and is out of stock only
	// when every size is. The stock record is the badge's too (stockSourceOf).
	// A minimum made up from any mix of variants (GoCommerce D554): a stepper per variant stands in for
	// the size sheet, the pack picker and the single quantity box.
	const mix = $derived(mixVariants(page.data?.product))
	const askSize = $derived(!mix.length && needsSize(page.data?.product, productState.selectedVariant))
	const sizes = $derived(askSize ? sizeChoices(page.data?.product, productState.selectedVariant) : [])
	// The box or carton chosen in the pack picker (GoCommerce D485), or null for single units.
	const pack = $derived(chosenPack(String(page.data?.product?.id ?? ''), productState.selectedVariant))
	const sellsPacks = $derived(!mix.length && !askSize && packsOf(productState.selectedVariant).length > 0)
	const outOfStock = $derived(
		mix.length
			? mix.every((v) => variantCap(v) === 0)
			: pack
				? !pack.inStock
				: isOutOfStock(stockSourceOf(page.data?.product, productState.selectedVariant))
	)
	let sizeSheetOpen = $state(false)
	let atcButton = $state<HTMLElement | null>(null)
	// Read with the product (+page.ts): the store emails a saved item's list when it is back.
	const restockAlerts = $derived(page.data?.restockAlerts === true)

	const cartCount = $derived(productState.cartState?.cart?.lineItems?.length ?? 0)

	const editor = getContext<EditorHandle | undefined>(EDITOR)
	// Sold only made to a design: Design yours takes Add to bag's place. Sold plain too (D630): Add to
	// bag stays, and Personalise beside it opens the same editor.
	const personalisable = $derived(!!editor?.hasSetup && !editor.required && !madeToDesign(page.data?.product))
	const designable = $derived(madeToDesign(page.data?.product) || (!!editor?.hasSetup && !personalisable))
	let opening = $state(false)

	// Buy now buys what Add to bag would add, so it stands only where Add to bag does: not for a guest
	// of a members-only shop (Sign in takes the place), an enquiry-only shop, or a product that must be
	// designed first (Design yours adds the design itself).
	const offerBuyNow = $derived(buyNow && !pricesHidden && !enquiryPlugin?.active && !designable)
	// From the press until checkout has opened: the add, the add-ons and the navigation.
	let buying = $state(false)
	// In the phone's bar the two share the row, and the price would not fit beside both labels.
	const splitBar = $derived(compact && offerBuyNow)
	// Most themes make Add to bag taller than the row (a min-height on edp-atc), so it hung over
	// whatever came next; with Buy now next, the row takes Add to bag's height instead. A grid, so the
	// buttons' h-full still resolve against it. Without Buy now the row is exactly as it was.
	const buyRow = $derived(
		splitBar
			? 'grid min-h-11 grid-cols-2 gap-2 md:min-h-10'
			: offerBuyNow
				? 'grid min-h-11 grid-flow-col grid-cols-[minmax(0,1fr)] auto-cols-auto gap-2 md:min-h-10'
				: 'flex h-11 items-center gap-2 md:h-10'
	)

	async function design() {
		if (!editor?.hasSetup) {
			opening = true
			await editor?.reloadSetup()
			await tick()
			opening = false
			if (!editor?.hasSetup) {
				toast.error("Couldn't open the designer.", { action: { label: 'Try again', onClick: design } })
				return
			}
		}
		openEditor()
	}

	// The figure on the button: the chosen variant's price and every add-on ticked in "Complete the
	// set" (D133), so the sticky bar on a phone says what the tap will cost.
	const productId = $derived(String(page.data?.product?.id ?? ''))
	const picked = $derived(addOnPicks.productId === productId ? addOnPicks.items : [])
	// Quantity pricing (D566): a single unit costs the slab its quantity reaches; the engine prices
	// the bag line the same way. A pack keeps its own price.
	const slabs = $derived(quantityPricesFor(page.data?.product, productState.selectedVariant))
	const slabPrice = $derived(pack ? null : (slabFor(slabs, Number(productState.qty) || 1)?.price ?? null))
	const unitPrice = $derived(Number(slabPrice || pack?.price || productState.selectedVariant?.price || page.data?.product?.price) || 0)
	const mixUnits = $derived(mix.length ? mixCount(productId) : 0)
	const mixValue = $derived(mix.reduce((n, v) => n + (Number(v.price) || 0) * mixQty(productId, String(v.id)), 0))
	const goodsValue = $derived(mix.length ? mixValue : unitPrice * (productState.qty || 1))
	const buttonPrice = $derived(goodsValue > 0 ? formatPrice(bumpTotal(goodsValue, picked), page.data?.store?.currency?.code) : '')

	// A product sold in a minimum (D436) goes in the bag at that many. The product state outlives a
	// move from one product page to the next, so each product sets its own starting quantity. A
	// variant with its own minimum (D592) starts there when it is picked, as the bag would top it up,
	// and a pack with its own starts at that many packs. The nearest one set replaces the others.
	const minQty = $derived(mix.length ? minQtyOf(page.data?.product) : selectionMin(page.data?.product, productState.selectedVariant, pack))
	$effect(() => {
		const start = minQty
		void productId
		untrack(() => (productState.qty = start))
	})

	const thumbnail = $derived(productState.selectedVariant?.img || productState.selectedVariant?.image || page.data?.product?.thumbnail || '')

	// Success is owned here rather than read from `cartState.addToCartMessage`. The store never
	// sets the 'Added to cart' string the old green style waited for, so that state could not fire;
	// and the message it does set ('Proceed to checkout') used to rewrite the primary button into
	// "Go to bag" for five seconds, so a shopper who picked another size and pressed the button
	// again got the cart drawer instead of a second line item.
	const SUCCESS_MS = 2200
	let justAdded = $state(false)
	// Which face the add button shows; keyed so each change crossfades instead of swapping.
	// Add to bag's own add. A Buy now add shows on Buy now alone; Add to bag only waits for it.
	const adding = $derived(productState.isAdding && !buying)
	const atcState = $derived(adding ? 'adding' : justAdded ? 'added' : outOfStock ? 'oos' : 'idle')
	let wishToggled = $state(false)
	let resetTimer: ReturnType<typeof setTimeout> | undefined

	$effect(() => () => clearTimeout(resetTimer))

	// Which button opened the size sheet, so the pick finishes what the shopper pressed.
	let afterSize: 'bag' | 'buy' = 'bag'

	// The size the sheet's pill names, then the add the shopper asked for in the first place.
	function pickSize(choice: (typeof sizes)[number]) {
		sizeChoice.productId = productId
		productState.selectedVariant = choice.variant
		goto(`?variant_id=${choice.variant.id}`, { replaceState: true, noScroll: true, keepFocus: true })
		sizeSheetOpen = false
		if (afterSize === 'buy') {
			buyNowAndCheckout()
			return
		}
		// The bag panel opens from this size button, gone once the sheet closes, so the bag is told
		// which Add to bag to hand focus back to.
		atcButton?.setAttribute('data-bag-return', '')
		addToBag()
	}

	/**
	 * Adds a variant that is also sold in packs (GoCommerce D485), as the chosen pack or singly. Core's
	 * cart store finds the line to add to by product and variant alone, so it would count a single
	 * onto a box line of the same variant; this posts a new add and lets the engine key the line by
	 * its pack. It stands in for handleAddToCart: the same flags, the same add_to_cart event.
	 */
	async function addPackOrSingle(): Promise<boolean> {
		const cartState = productState.cartState
		const qty = Number(productState.qty) || 1
		productState.isAdding = true
		try {
			const cart = await (cartService as unknown as { addToCart: (q: Record<string, unknown>) => Promise<any> }).addToCart({
				cartId: cartState?.cart?.id || cartState?.retrieveCartId?.() || null,
				productId,
				variantId: String(productState.selectedVariant?.id ?? ''),
				qty,
				packId: pack?.id ?? null
			})
			if (cartState) cartState.cart = cart
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Could not add this to your bag. Please try again.')
			return false
		} finally {
			productState.isAdding = false
		}
		if (cartState) {
			cartState.showCheckout = true
			setTimeout(() => (cartState.showCheckout = false), 5000)
		}
		productState.showAddToCartMessage = true
		setTimeout(() => (productState.showAddToCartMessage = false), 5000)
		fireGTagEvent('add_to_cart', {
			items: [{ ...page.data?.product, qty }],
			total: unitPrice * qty,
			qty,
			user: { id: productState.userState?.user?.id }
		})
		return true
	}

	/** Adds every variant chosen in the mix steppers in one call; the engine takes all or none (D554). */
	async function addMix(): Promise<boolean> {
		const cartState = productState.cartState
		const lines = mixLines(productId)
		const total = mixValue
		productState.isAdding = true
		try {
			const cart = await (cartService as unknown as { addMix: (q: Record<string, unknown>) => Promise<any> }).addMix({
				cartId: cartState?.cart?.id || cartState?.retrieveCartId?.() || null,
				lines
			})
			if (cartState) cartState.cart = cart
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Could not add this to your bag. Please try again.')
			return false
		} finally {
			productState.isAdding = false
		}
		clearMix(productId)
		if (cartState) {
			cartState.showCheckout = true
			setTimeout(() => (cartState.showCheckout = false), 5000)
		}
		productState.showAddToCartMessage = true
		setTimeout(() => (productState.showAddToCartMessage = false), 5000)
		const qty = lines.reduce((n, l) => n + l.qty, 0)
		fireGTagEvent('add_to_cart', {
			items: [{ ...page.data?.product, qty }],
			total,
			qty,
			user: { id: productState.userState?.user?.id }
		})
		return true
	}

	/**
	 * Puts the chosen line in the bag, with everything that rides on it: add-ons, an order file, a
	 * rental's dates and a booking's slot. Add to bag and Buy now both go through it, so each is held
	 * to the same checks. False when the line did not go in; the reason is already on screen.
	 */
	async function addLine(): Promise<boolean> {
		// A product booked by time goes into the bag with its slot (GoCommerce D463).
		const bookable = isBookable(page.data?.product)
		if (bookable && !pickFor(productId)) {
			toast.error('Choose a date and time first')
			document.getElementById('booking-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
			return false
		}
		// Core's cart store catches a failed add itself (it shows the error toast) and
		// handleAddToCart still resolves true, so the store's own flag is the success signal:
		// `showCheckout` turns on only once the cart has accepted the line. It is cleared first so a
		// success from an earlier add, still inside its five-second window, cannot vouch for this one.
		// A product hired out by the day goes into the bag with its dates (GoCommerce ext/rentals).
		const rental = needsDates(productId)
		if (rental) {
			const v = productState.selectedVariant?.id ?? page.data?.product?.variants?.[0]?.id ?? ''
			const problem = rangeProblem(rentalPick.offer!, v, rentalPick.start, rentalPick.end)
			if (problem) {
				toast.error(problem)
				document.getElementById('rental-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
				return false
			}
		}
		const cartState = productState.cartState
		if (cartState) cartState.showCheckout = false
		const added = mix.length ? await addMix() : sellsPacks ? await addPackOrSingle() : await productState.handleAddToCart()
		if (!added || !cartState?.showCheckout) {
			// handleAddToCart raises its desktop "Added to bag" card whenever it resolves true.
			productState.showAddToCartMessage = false
			return false
		}

		await addPicks(productId, productState.cartState)
		await sendPicked(productId, productState.cartState?.cart as any)
		if (rental) {
			const lineVariant = productState.selectedVariant?.id ?? page.data?.product?.variants?.[0]?.id
			// The engine sets the line to the held days, so the bag is read again to show them.
			if (lineVariant && (await holdRental(productId, lineVariant, (cartState?.cart as { id?: string } | undefined)?.id)))
				await (cartState as { refershCart?: () => Promise<unknown> } | undefined)?.refershCart?.()
		}
		if (bookable) {
			const lineVariant = productState.selectedVariant?.id ?? page.data?.product?.variants?.[0]?.id
			if (lineVariant) await holdBooking(productId, lineVariant, (cartState?.cart as { id?: string } | undefined)?.id)
		}
		return true
	}

	async function addToBag() {
		if (mix.length && mixUnits < minQty) return
		if (askSize) {
			afterSize = 'bag'
			sizeSheetOpen = true
			return
		}
		if (!(await addLine())) return

		justAdded = true
		clearTimeout(resetTimer)
		resetTimer = setTimeout(() => (justAdded = false), SUCCESS_MS)

		// The confirmation card below is desktop-only, so phones had no confirmation at all. The
		// shared toast covers them — but only when nothing else is already confirming: the cart
		// sidebar opens itself on `showCheckout`, and a toast on top of the open drawer would be
		// the third acknowledgement of one tap.
		const drawerWillConfirm = !!(productState.cartState?.isOpen || productState.cartState?.showCheckout)
		if (!drawerWillConfirm && typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
			toast.success('Added to bag', {
				description: page.data?.product?.title,
				action: {
					label: 'View bag',
					onClick: () => {
						if (productState.cartState) productState.cartState.isOpen = true
					}
				}
			})
		}
	}

	/**
	 * Buy now: the same line Add to bag would add, then checkout's first step instead of the bag. The
	 * rest of the bag stays in it and is in the checkout's summary: the engine checks out the whole
	 * bag. Sign-in is checkout's to ask for, as from the bag (a store with guest checkout off sends a
	 * guest to sign in and back). add_to_cart fires from the add as it does for Add to bag, and
	 * begin_checkout from the address step.
	 */
	async function buyNowAndCheckout() {
		if (buying || (mix.length && mixUnits < minQty)) return
		if (askSize) {
			afterSize = 'buy'
			sizeSheetOpen = true
			return
		}
		buying = true
		// The bag drawer opens itself on every add (cart-sidebar.svelte); Buy now goes past it.
		cartDrawerHold.count++
		try {
			if (!(await addLine())) return
			// No "Added to bag" card on the way out.
			productState.showAddToCartMessage = false
			await goto(BUY_NOW_CHECKOUT)
		} finally {
			cartDrawerHold.count--
			buying = false
		}
	}
</script>

{#snippet wishlistButton()}
	{#if showWishlist && productState.wishlistPluginEnabled}
		<Button
			variant="outline"
			size="icon"
			class="edp-wish h-full w-11 shrink-0 max-sm:hidden md:w-10"
			onclick={() => {
				wishToggled = true
				wishlistTap(page.data?.product, productState.handleWishlistClick)
			}}
			aria-pressed={!!productState.wishlisted}
			aria-label={productState.wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
		>
			{#if productState.wishlistLoading}
				<Spinner size={5} label="Updating wishlist" class="text-primary" />
			{:else}
				<HeartIcon
					class="!h-5 !w-5 stroke-[1.3] {productState.wishlisted
						? `fill-destructive text-destructive ${wishToggled ? 'motion-pop' : ''}`
						: 'text-foreground'}"
				/>
			{/if}
		</Button>
	{/if}
{/snippet}

<!-- The quieter of the two. It wears the theme's own Add to bag (`edp-atc`: its height, corners, type
     and press, on every theme) and `edp-buynow` turns that into its outline. Held to Add to bag's own
     disabled states; pending from the press until checkout opens. `size` is its height: the bar's
     row, or whatever the theme makes Add to bag (h-auto, stretched by the row under it). -->
{#snippet buyNowButton(size: string)}
	<Button
		variant="outline"
		data-testid={compact ? 'sticky-buy-now-button' : 'buy-now-button'}
		class="edp-atc edp-buynow flex w-full items-center justify-center gap-2 text-sm font-semibold {size} {splitBar ? 'px-3' : ''}"
		size="lg"
		aria-busy={buying}
		disabled={buying || productState.isAdding || outOfStock || (mix.length > 0 && mixUnits < minQty)}
		onclick={buyNowAndCheckout}
	>
		{#key buying}
			<span class="inline-flex items-center gap-2" in:fade>
				{#if buying}
					<Spinner label="Going to checkout" />
				{:else}
					<Zap class="h-4 w-4" aria-hidden="true" />
				{/if}
				<span>Buy now</span>
			</span>
		{/key}
	</Button>
{/snippet}

<!-- Adding to the bag also opens the cart drawer, which shows the same line item with the same
     "View bag" affordance. Two confirmations of one action, stacked on top of each other, so this
     card stands down whenever the drawer is the thing on screen. -->
{#if productState.showAddToCartMessage && !productState.cartState?.isOpen && !compact && !buying}
	<div
		in:fly={{ x: 24 }}
		out:fade
		class="edp-toast fixed right-4 top-24 z-toast hidden w-full max-w-sm rounded-lg border bg-card p-3 shadow-z-10 md:block"
		role="status"
	>
		<div class="flex items-center gap-3">
			{#if thumbnail}
				<div class="h-12 w-12 flex-shrink-0 overflow-hidden rounded-md border bg-muted">
					<img src={thumbnail} alt="" width="48" height="48" class="h-full w-full object-contain" />
				</div>
			{/if}
			<div class="flex flex-1 flex-col gap-1">
				<p class="text-sm font-semibold text-foreground">Added to bag</p>
				<p class="line-clamp-1 text-xs text-muted-foreground">{page.data?.product?.title}</p>
				<p class="text-xs font-bold text-foreground">
					{formatPrice(unitPrice, page.data?.store?.currency?.code)}
				</p>
			</div>
			<Button
				size="sm"
				class="px-4"
				onclick={() => {
					if (productState.cartState) productState.cartState.isOpen = true
				}}
			>
				View bag
			</Button>
		</div>
	</div>
{/if}

<!-- Add to bag with no size picked asks for one here rather than adding the first size. -->
{#if sizes.length}
	<Drawer.Root bind:open={sizeSheetOpen}>
		<Drawer.Content class="mx-auto max-w-lg" data-testid="size-sheet">
			<div class="px-4 pb-[calc(1.5rem_+_env(safe-area-inset-bottom))] pt-3">
				<Drawer.Header class="p-0 pb-3 text-left">
					<Drawer.Title class="text-base font-semibold">Select {String(sizeOptionOf(page.data?.product)?.title || 'size').toLowerCase()}</Drawer.Title
					>
					<Drawer.Description class="sr-only">Choose a size to add {page.data?.product?.title} to your bag.</Drawer.Description>
				</Drawer.Header>
				<div class="flex flex-wrap gap-2" role="group" aria-label="Sizes">
					{#each sizes as choice (choice.value)}
						<Button
							variant="plain"
							data-testid="size-sheet-option"
							disabled={choice.soldOut}
							class="edp-pill h-11 min-w-[3.5rem] border border-border-strong bg-background px-4 text-sm font-medium text-foreground hover:border-foreground"
							onclick={() => pickSize(choice)}
						>
							{choice.value}
							{#if choice.soldOut}<span class="sr-only">— sold out</span>{/if}
						</Button>
					{/each}
				</div>
			</div>
		</Drawer.Content>
	</Drawer.Root>
{/if}

<div class="flex flex-col gap-2">
	{#if mix.length && !compact && !enquiryPlugin?.active && !designable}
		<MixQuantity {productId} variants={mix} min={minQty} currency={page.data?.store?.currency?.code} />
	{:else if (minQty > 1 || slabs.length) && !compact && !enquiryPlugin?.active && !designable}
		<MinQuantity bind:qty={productState.qty} min={minQty} title={page.data?.product?.title ?? ''} packs={!!pack} />
	{/if}
	<div class={buyRow} class:hidden={hideCta && !(showWishlist && productState.wishlistPluginEnabled)} class:max-sm:hidden={hideCta}>
		{#if !hideCta}
		<div class="h-full flex-1">
			{#if pricesHidden}
				<Button href={signInScreen(page.url)} class="edp-atc h-full w-full">{SIGN_IN_FOR_PRICES}</Button>
			{:else if enquiryPlugin?.active}
				<EnquiryModal
					onClose={() => (showEnquiryModal = false)}
					isOpen={showEnquiryModal}
					productId={page.data?.product?.id}
					productTitle={page.data?.product?.title}
				/>
				<Button onclick={() => (showEnquiryModal = true)} class="edp-atc h-full w-full">
					{enquiryPlugin?.buttonText || 'Enquire'}
				</Button>
			{:else if designable}
				<Button
					data-testid="design-yours-button"
					class="edp-atc flex h-full w-full items-center justify-center gap-2 text-sm font-semibold"
					size="lg"
					aria-haspopup="dialog"
					aria-busy={opening}
					disabled={outOfStock || opening}
					onclick={design}
				>
					{#if outOfStock}
						<span>Out of stock</span>
					{:else}
						{#if opening}
							<Spinner label="Opening the designer" />
						{:else}
							<Palette class="h-4 w-4" aria-hidden="true" />
						{/if}
						<span>Design yours</span>
						{#if buttonPrice}
							<span class="tabular-nums" aria-hidden="true">· {buttonPrice}</span>
							<span class="sr-only">for {buttonPrice}</span>
						{/if}
					{/if}
				</Button>
			{:else}
				<!-- One action, one label. Loading, success and out-of-stock are states of this button,
				     never a different button in its place. -->
				<Button
					data-testid={compact ? 'sticky-add-to-cart-button' : 'add-to-cart-button'}
					bind:ref={atcButton}
					class="edp-atc flex h-full w-full items-center justify-center gap-2 text-sm font-semibold {splitBar ? 'px-3' : ''} {justAdded
						? 'bg-success text-success-foreground hover:bg-success'
						: ''}"
					size="lg"
					aria-busy={adding}
					disabled={buying || productState.isAdding || outOfStock || (mix.length > 0 && mixUnits < minQty)}
					onclick={addToBag}
				>
					{#key atcState}
						<span class="inline-flex items-center gap-2" in:fade>
							{#if adding}
								<Spinner label="Adding to bag" />
								<span>Adding…</span>
							{:else if justAdded}
								<Check class="motion-pop-in h-4 w-4" aria-hidden="true" />
								<span>Added</span>
							{:else if outOfStock}
								<span>Out of stock</span>
							{:else}
								<ShoppingBag class="h-4 w-4" aria-hidden="true" />
								<span>Add to bag</span>
								{#if buttonPrice && !splitBar}
									<span class="tabular-nums" aria-hidden="true">· {buttonPrice}</span>
									<span class="sr-only">for {buttonPrice}</span>
								{/if}
							{/if}
						</span>
					{/key}
				</Button>
			{/if}
		</div>
		{#if splitBar}
			<div class="h-full flex-1">{@render buyNowButton('h-full')}</div>
		{/if}
		{/if}

		{@render wishlistButton()}
	</div>

	<!-- Under Add to bag rather than beside it, so a long price never squeezes either label: the
	     phone's bar, which has no price to fit, puts the two side by side instead. -->
	{#if offerBuyNow && !compact && !hideCta}
		<div class="flex min-h-11 md:min-h-10">{@render buyNowButton('h-auto')}</div>
	{/if}

	{#if personalisable && !compact && !pricesHidden && !enquiryPlugin?.active}
		<Button
			variant="outline"
			data-testid="personalise-button"
			class="edp-personalise motion-press flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold md:h-10"
			aria-haspopup="dialog"
			aria-busy={opening}
			disabled={outOfStock || opening}
			onclick={design}
		>
			{#if opening}
				<Spinner label="Opening the editor" />
			{:else}
				<PenLine class="h-4 w-4" aria-hidden="true" />
			{/if}
			<span>{editor?.engraves ? 'Engrave it' : 'Personalise'}</span>
		</Button>
	{/if}

	{#if restockAlerts && outOfStock && !compact && !enquiryPlugin?.active}
		<BackInStock {productId} variantId={variant?.id ?? null} label={variant?.title && variant.title !== 'default' ? variant.title : ''} />
	{/if}

	<!-- A quiet link, not a second primary button: the shopper can reach the bag they already have
	     without the add action ever moving out from under their finger. -->
	{#if !compact && cartCount > 0}
		<Button variant="link" href="/checkout/cart" class="h-auto self-start p-0 text-sm font-medium">
			Go to bag ({cartCount})
		</Button>
	{/if}
	{#if !compact && !enquiryPlugin?.active && page.data?.store?.plugins?.productEnquiries?.active}
		<EnquiryModal
			onClose={() => (showEnquiryModal = false)}
			isOpen={showEnquiryModal}
			productId={page.data?.product?.id}
			productTitle={page.data?.product?.title}
		/>
		<button
			type="button"
			class="self-start py-2 text-sm underline underline-offset-2 transition-opacity duration-200 hover:opacity-70 active:opacity-50"
			onclick={() => (showEnquiryModal = true)}
		>
			Ask about this product
		</button>
	{/if}
</div>

<style>
	/* Refined Editorial — default theme only. Primary fill CTA + bordered ghost wishlist. */
	:global([data-theme='default'] .edp-atc) {
		border-radius: var(--radius-button) !important;
		font-size: var(--type-ui) !important;
		font-weight: var(--weight-button);
		transition:
			transform var(--motion-fast) var(--motion-ease),
			opacity var(--motion-fast) var(--motion-ease),
			background-color var(--motion-fast) var(--motion-ease),
			color var(--motion-fast) var(--motion-ease);
	}

	:global([data-theme='default'] .edp-atc:hover:not(:disabled)) {
		transform: translateY(-2px);
	}

	:global([data-theme='default'] .edp-atc:active:not(:disabled)) {
		transform: scale(0.97);
	}

	:global([data-theme='default'] .edp-wish) {
		border: 1px solid var(--ed-line-strong) !important;
		border-radius: var(--radius-button) !important;
		background: transparent !important;
		transition:
			border-color var(--motion-fast) var(--motion-ease),
			background var(--motion-fast) var(--motion-ease);
	}

	:global([data-theme='default'] .edp-wish:hover) {
		border-color: var(--ed-ink) !important;
		background: hsl(var(--muted)) !important;
	}

	:global([data-theme='default'] .edp-toast) {
		border: 1px solid var(--ed-line) !important;
		border-radius: var(--ed-radius) !important;
		background: var(--ed-surface) !important;
	}

	/* Buy now is Add to bag's outline on every theme. It carries edp-atc, so each theme's Add to bag
	   rules give it their height, corners, type and press; these take the fill away. !important
	   because a theme writes its Add to bag fill at a specificity no one rule here could match for
	   every theme. A theme's own !important border (Playground's ink) still wins, as it should. */
	:global(.edp-atc.edp-buynow) {
		background: hsl(var(--background)) !important;
		color: hsl(var(--foreground)) !important;
		border: 1px solid hsl(var(--foreground)) !important;
	}

	:global(.edp-atc.edp-buynow:hover:not(:disabled)) {
		background: hsl(var(--muted)) !important;
	}

	/* In the phone's bar it is an outline on the bar itself, in the bar's own text colour, as each
	   theme draws the bar's wishlist button: on a dark bar (Circuit, Garnet, Heirloom, Runway) it stays
	   light rather than a second filled button beside Add to bag. */
	:global(.edp-mobilebar .edp-atc.edp-buynow) {
		background: transparent !important;
		color: inherit !important;
		border-color: currentColor !important;
	}

	:global(.edp-mobilebar .edp-atc.edp-buynow:hover:not(:disabled)) {
		background: color-mix(in srgb, currentColor 10%, transparent) !important;
	}

	/* Feedback where a theme gives Add to bag none of its own; a theme's own press wins. */
	:global(.edp-buynow) {
		transition:
			transform var(--motion-fast) var(--motion-ease),
			background-color var(--motion-fast) var(--motion-ease),
			color var(--motion-fast) var(--motion-ease),
			border-color var(--motion-fast) var(--motion-ease),
			opacity var(--motion-fast) var(--motion-ease);
	}

	:global(.edp-buynow:hover:not(:disabled)) {
		transform: translateY(-1px);
	}

	:global(.edp-buynow:active:not(:disabled)) {
		transform: scale(0.97);
	}

	@media (prefers-reduced-motion: reduce) {
		:global([data-theme='default'] .edp-atc:hover:not(:disabled)),
		:global([data-theme='default'] .edp-atc:active:not(:disabled)),
		:global(.edp-buynow:hover:not(:disabled)),
		:global(.edp-buynow:active:not(:disabled)) {
			transform: none;
		}
	}
</style>
