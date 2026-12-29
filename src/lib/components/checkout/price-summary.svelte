<script lang="ts">
	import { page } from '$app/state'
	import { cn } from '$lib/core/utils'
	import { formatPrice, totalLabel, type PaymentFee, type QuotedCoupon, type QuotedGiftCard, type QuotedPoints } from '$lib/utils/price'
	import { Skeleton } from '$lib/components/ui/skeleton/index.js'
	import { Button } from '$lib/components/ui/button'
	import { fade, slide } from '$lib/motion'

	/**
	 * The one money block for cart, checkout and order confirmation. The same five rows were
	 * hand-written four times over — cart, address, payment, review — and drifted: only review
	 * names the coupon on the discount row, only the cart and address steps admit that shipping
	 * is unknown, and none of them shows tax (UX-088, UX-284).
	 *
	 * It takes figures, never a cart: the confirmation screen has an order, not a cart, and a
	 * component that reached for a store could not serve it.
	 *
	 * `shippingResolved` is the whole reason the label moves. Until a shipping address exists the
	 * shipping cost is unknown, so the bottom line is an estimate and says so; calling it "Total"
	 * one row under "Address required" is the defect this closes.
	 */
	let {
		subtotal = 0,
		mrpSaving = 0,
		discount = 0,
		discountLabel = 'Discount',
		shipping = 0,
		fee = null,
		giftWrap = null,
		tax = 0,
		total = 0,
		currencyCode = '',
		shippingResolved = false,
		taxPending = false,
		unresolvedShippingText = 'Address required',
		estimatedNote = 'Shipping is added once we have your address.',
		freeDelivery = false,
		loading = false,
		coupon = null,
		giftCard = null,
		points = null,
		storeCredit = null,
		roundOff = null,
		pending = false,
		error = '',
		onretry,
		pickup = false,
		class: className = ''
	}: {
		/** Collected from the shop (GoCommerce D271): there is no delivery, so no delivery row. */
		pickup?: boolean
		subtotal?: number | null
		/** What the lines save on their MRP (compare-at). Above zero, the MRP and its discount get rows of their own. */
		mrpSaving?: number | null
		discount?: number | null
		/** Review names the code, e.g. `Discount (SAVE10)`; the other steps just say Discount. */
		discountLabel?: string
		shipping?: number | null
		fee?: PaymentFee | null
		/** What gift wrapping adds (GoCommerce D429): null when not asked for, 0 when the store wraps free. */
		giftWrap?: number | null
		tax?: number | null
		total?: number | null
		currencyCode?: string
		/** False until a shipping address is on the cart. Drives both the shipping row and the total label. */
		shippingResolved?: boolean
		taxPending?: boolean
		unresolvedShippingText?: string
		estimatedNote?: string
		/**
		 * The bag already qualifies for the store's free delivery (free-delivery-bar.svelte says so above
		 * the lines). Before an address the row said "Address required" under a banner saying "FREE
		 * delivery on this order"; it says Free now, as the banner does.
		 */
		freeDelivery?: boolean
		loading?: boolean
		/** The code a checkout quote applies. Its row shows even at no saving, when the code frees delivery. */
		coupon?: QuotedCoupon | null
		/** What a gift card pays. It comes off last, after tax, so `total` is what is left to pay. */
		giftCard?: QuotedGiftCard | null
		/** What reward points pay (GoCommerce D454), as the engine quoted them: after tax, before a gift card. */
		points?: QuotedPoints | null
		/** What store credit pays (GoCommerce D488). Like a gift card it comes off last. */
		storeCredit?: number | null
		/** The store's Round Off (GoCommerce D576), already inside `total`: negative when it takes paise off. */
		roundOff?: number | null
		/** A new total is being worked out; the figures on screen are the last one's. */
		pending?: boolean
		/** Checkout's reason it would refuse the order now. While set, no figure is shown. */
		error?: string
		onretry?: () => void
		class?: string
	} = $props()

	const money = (value?: number | null) => formatPrice(Number(value) || 0, currencyCode)

	let requoted = $state(false)
	$effect(() => {
		if (pending) requoted = true
	})
	const figure = $derived(pending ? 'opacity-60 transition-opacity delay-150 duration-fast' : requoted ? 'transition-opacity duration-fast' : '')

	const hasDiscount = $derived(Number(discount) > 0)
	const hasMrpSaving = $derived(Number(mrpSaving) > 0)
	const hasTax = $derived(Number(tax) > 0)
	const isFreeShipping = $derived(shippingResolved && !Number(shipping))
	// GoCommerce D418: a store may keep quiet about free delivery at checkout. The row goes only
	// when it would have said Free; a delivery charge always shows.
	const quietFree = $derived(!!page.data?.store?.plugins?.hideFreeDelivery?.active && (isFreeShipping || (!shippingResolved && freeDelivery)))
	const label = $derived(totalLabel(shippingResolved, taxPending))
</script>

<div class={cn('space-y-4', className)} aria-busy={loading || pending}>
	{#if loading}
		<!-- Skeletons in the shape of the rows they replace, so the card does not resize when the
		     figures arrive. -->
		<div class="space-y-3 border-b border-border pb-6">
			{#each ['Subtotal', 'Shipping'] as row (row)}
				<div class="flex items-center justify-between gap-4">
					<Skeleton class="h-4 w-20" />
					<Skeleton class="h-4 w-16" />
				</div>
			{/each}
		</div>
		<div class="flex items-center justify-between gap-4 pt-2">
			<Skeleton class="h-5 w-24" />
			<Skeleton class="h-6 w-24" />
		</div>
		<span class="sr-only">Loading order totals</span>
	{:else if error}
		<div role="alert" class="rounded-radius border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive" in:fade>
			<p>{error}</p>
			{#if onretry}
				<Button variant="outline" size="sm" class="mt-3" disabled={pending} onclick={onretry}>{pending ? 'Trying again…' : 'Try again'}</Button>
			{/if}
		</div>
	{:else}
		<dl class="space-y-2 border-b border-border pb-3 sm:space-y-3 sm:pb-6">
			{#if hasMrpSaving}
				<!-- The breakup a shopper in India expects: what the items list at, what comes off that,
				     then what they cost. Only when the store set compare-at prices above the price. -->
				<div class="flex items-center justify-between gap-4 text-sm">
					<dt class="font-medium text-muted-foreground">Total MRP</dt>
					<dd class={['font-bold text-foreground', figure]}>{money(Number(subtotal) + Number(mrpSaving))}</dd>
				</div>
				<div class="flex items-center justify-between gap-4 text-sm">
					<dt class="font-medium text-muted-foreground">Discount on MRP</dt>
					<dd class={['font-bold text-success', figure]}>-{money(mrpSaving)}</dd>
				</div>
			{/if}
			<div class="flex items-center justify-between gap-4 text-sm">
				<dt class="font-medium text-muted-foreground">Subtotal</dt>
				<dd class={['font-bold text-foreground', figure]}>{money(subtotal)}</dd>
			</div>

			{#if coupon}
				<div class="flex items-center justify-between gap-4 text-sm" transition:slide>
					<dt class="font-medium text-muted-foreground">
						Discount ({coupon.code})
						{#if coupon.autoApplied}
							<span class="block text-[length:var(--type-dense,0.8125rem)]">Applied automatically</span>
						{/if}
					</dt>
					<dd class={['font-bold text-success', figure]}>
						{#if !Number(discount) && coupon.freeShipping}Free delivery{:else}-{money(discount)}{/if}
					</dd>
				</div>
			{:else if hasDiscount}
				<div class="flex items-center justify-between gap-4 text-sm">
					<dt class="font-medium text-muted-foreground">{discountLabel}</dt>
					<!-- A saving reads as success, not as the raw orange it used to carry. -->
					<dd class={['font-bold text-success', figure]}>-{money(discount)}</dd>
				</div>
			{/if}

			{#if !pickup && !quietFree}
				<div class="flex items-center justify-between gap-4 text-sm">
					<dt class="font-medium text-muted-foreground">Shipping</dt>
					<dd class={['font-bold text-foreground', figure]}>
						{#if !shippingResolved && !freeDelivery}
							<span class="font-medium text-muted-foreground">{unresolvedShippingText}</span>
						{:else if isFreeShipping || !shippingResolved}
							<span class="rounded-radius bg-success/5 px-2 py-0.5 text-xs font-bold text-success ring-1 ring-inset ring-success/30"> Free </span>
						{:else}
							{money(shipping)}
						{/if}
					</dd>
				</div>
			{/if}

			{#if fee}
				<div class="flex items-center justify-between gap-4 text-sm" transition:slide>
					<dt class="font-medium text-muted-foreground">{fee.label}</dt>
					<dd class={['font-bold text-foreground', figure]}>{money(fee.amount)}</dd>
				</div>
			{/if}{#if giftWrap != null}
				<div class="flex items-center justify-between gap-4 text-sm" transition:slide>
					<dt class="font-medium text-muted-foreground">Gift wrapping</dt>
					<dd class={['font-bold text-foreground', figure]}>{giftWrap > 0 ? money(giftWrap) : 'Free'}</dd>
				</div>
			{/if}

			<!-- Only when the store actually charges it; a permanent "Tax $0.00" row is noise. -->
			{#if hasTax}
				<div class="flex items-center justify-between gap-4 text-sm">
					<dt class="font-medium text-muted-foreground">Tax</dt>
					<dd class={['font-bold text-foreground', figure]}>{money(tax)}</dd>
				</div>
			{/if}{#if points?.used}
				<div class="flex items-center justify-between gap-4 text-sm" transition:slide data-testid="points-row">
					<dt class="font-medium text-muted-foreground">Reward points ({points.used.toLocaleString('en-IN')})</dt>
					<dd class={['font-bold text-success', figure]}>−{money(points.amount)}</dd>
				</div>
			{/if}{#if giftCard}
				<div class="flex items-center justify-between gap-4 text-sm" transition:slide>
					<dt class="font-medium text-muted-foreground">Gift card …{giftCard.last4}</dt>
					<dd class={['font-bold text-success', figure]}>−{money(giftCard.amount)}</dd>
				</div>
			{/if}{#if storeCredit}
				<div class="flex items-center justify-between gap-4 text-sm" transition:slide data-testid="store-credit-row">
					<dt class="font-medium text-muted-foreground">Store credit</dt>
					<dd class={['font-bold text-success', figure]}>−{money(storeCredit)}</dd>
				</div>
			{/if}{#if roundOff}
				<div class="flex items-center justify-between gap-4 text-sm" transition:slide data-testid="round-off-row">
					<dt class="font-medium text-muted-foreground">Round Off</dt>
					<dd class={['font-bold tabular-nums text-foreground', figure]}>{roundOff < 0 ? '−' : ''}{money(Math.abs(roundOff))}</dd>
				</div>
			{/if}
		</dl>

		<dl class="pt-2">
			<div class="flex items-start justify-between gap-4">
				<dt class="flex flex-col gap-1">
					<span class="text-sm font-bold text-foreground">{label}</span>
					{#if !shippingResolved && !freeDelivery}
						<span class="text-xs font-normal text-muted-foreground">{estimatedNote}</span>
					{/if}
					{#if taxPending}
						<span class="text-xs font-normal text-muted-foreground">Any tax is added when you place your order.</span>
					{/if}
				</dt>
				<dd class={['shrink-0 text-lg font-bold text-foreground sm:text-xl', figure]}>{money(total)}</dd>
			</div>
		</dl>
	{/if}
</div>
