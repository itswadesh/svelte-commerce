<script lang="ts">
	import { page } from '$app/state'
	import { useProductState } from '$lib/core/composables/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { addDays, loadRental, rangeProblem, rentalDays, rentalPick, type Money } from '$lib/product/rental-pick.svelte'

	// Pickup and return dates for a product hired out by the day (GoCommerce ext/rentals). Read in the
	// browser, so the booked days are as fresh as the shopper's visit. The bag line's quantity is the
	// number of days, so the price shown is the day's price times the days. The deposit is the shop's
	// to take at pickup: it is shown, never added to the bag.
	const productId = $derived(String(page.data?.product?.id ?? ''))
	const productState = useProductState()
	let failed = $state(false)

	$effect(() => {
		const id = productId
		if (!id) return
		if (rentalPick.productId !== id) Object.assign(rentalPick, { productId: id, start: '', end: '', offer: null })
		loadRental(id).then((offer) => {
			if (id !== productId) return
			if (!offer) return (failed = true)
			rentalPick.offer = offer
		})
	})

	const offer = $derived(rentalPick.productId === productId ? rentalPick.offer : null)
	const variantId = $derived(productState.selectedVariant?.id ?? page.data?.product?.variants?.[0]?.id ?? '')
	const days = $derived(rentalDays(rentalPick.start, rentalPick.end))
	const problem = $derived(offer && rentalPick.start && rentalPick.end ? rangeProblem(offer, variantId, rentalPick.start, rentalPick.end) : '')

	// The days go into the bag as its quantity, so the buy box's price and the add are for the range.
	$effect(() => {
		if (offer && days > 0 && !problem) productState.qty = days
	})

	function setStart(v: string) {
		rentalPick.start = v
		if (offer && v && (!rentalPick.end || rentalPick.end < v)) rentalPick.end = addDays(v, Math.max(1, offer.min_days))
	}

	const majorOf = (m: Money) => {
		const digits = new Intl.NumberFormat('en', { style: 'currency', currency: m.currency || 'USD' }).resolvedOptions().maximumFractionDigits ?? 2
		return m.amount_minor / 10 ** digits
	}
	const unitPrice = $derived(Number(productState.selectedVariant?.price ?? page.data?.product?.price ?? 0))
	const currency = $derived(page.data?.store?.currency?.code || offer?.deposit?.currency || 'USD')
	const fullSoon = $derived.by(() => {
		const full = offer?.variants.find((v) => String(v.variant_id) === String(variantId))?.full ?? []
		return full.filter((d) => offer && d <= addDays(offer.today, 30)).slice(0, 8)
	})
	const label = (iso: string) => {
		const [y, m, d] = iso.split('-').map(Number)
		return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
	}
</script>

{#if offer && !failed}
	<section id="rental-picker" class="rental mt-4" aria-labelledby="rental-heading">
		<h2 id="rental-heading" class="text-sm font-semibold">Choose your rental dates</h2>
		<p class="mt-1 text-xs text-muted-foreground">
			Priced per day{offer.min_days > 1 ? `, at least ${offer.min_days} days` : ''}. Pick up Monday and return Wednesday is two days.
		</p>
		<div class="dates mt-2">
			<label class="field">
				<span class="text-xs text-muted-foreground">Pickup</span>
				<input type="date" min={offer.today} max={offer.last} value={rentalPick.start} oninput={(e) => setStart(e.currentTarget.value)} />
			</label>
			<label class="field">
				<span class="text-xs text-muted-foreground">Return</span>
				<input
					type="date"
					min={rentalPick.start || offer.today}
					max={rentalPick.start ? addDays(rentalPick.start, offer.max_days) : undefined}
					bind:value={rentalPick.end}
				/>
			</label>
		</div>
		{#key `${rentalPick.start}|${rentalPick.end}|${problem}`}
			<div class="summary mt-2" aria-live="polite">
				{#if problem}
					<p class="text-sm text-destructive">{problem}</p>
				{:else if days > 0}
					<p class="text-sm">
						<span class="font-semibold">{days} {days === 1 ? 'day' : 'days'}</span>
						{#if unitPrice > 0}<span class="text-muted-foreground"> · {formatPrice(unitPrice * days, currency)}</span>{/if}
					</p>
				{/if}
			</div>
		{/key}
		{#if fullSoon.length}
			<p class="mt-2 text-xs text-muted-foreground">Already booked: {fullSoon.map(label).join(', ')}</p>
		{/if}
		{#if offer.deposit?.amount_minor > 0}
			<div class="deposit mt-3">
				<p class="text-sm">
					<span class="font-semibold">Refundable security deposit: {formatPrice(majorOf(offer.deposit), offer.deposit.currency)}</span>
				</p>
				<p class="text-xs text-muted-foreground">Not part of this payment.{offer.deposit_terms ? ` ${offer.deposit_terms}` : ''}</p>
			</div>
		{/if}
	</section>
{/if}

<style>
	.dates {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.field input {
		min-height: 44px;
		width: 100%;
		padding: 6px 8px;
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius, 6px);
		background: transparent;
		font-size: 0.875rem;
		transition:
			border-color 150ms ease,
			box-shadow 150ms ease;
	}
	.field input:hover {
		border-color: hsl(var(--foreground) / 0.5);
	}
	.field input:focus-visible {
		outline: 2px solid hsl(var(--ring, var(--foreground)));
		outline-offset: 2px;
	}
	.summary {
		min-height: 1.25rem;
		animation: appear 200ms ease-out;
	}
	.deposit {
		padding: 8px 10px;
		border: 1px dashed hsl(var(--border));
		border-radius: var(--radius, 6px);
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.summary {
			animation: none;
		}
		.field input {
			transition: none;
		}
	}
</style>
