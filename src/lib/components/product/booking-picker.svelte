<script lang="ts">
	import { page } from '$app/state'
	import { useProductState } from '$lib/core/composables/index.js'
	import { byDay, bookingPick, loadSlots, type BookingSlot } from '$lib/product/booking-pick.svelte'

	// One picker for a bookable product (GoCommerce D463): a row of days, then that day's times.
	// Read in the browser, so the places left are as fresh as the shopper's visit. At a restaurant
	// (D572) the guests come first: they are the line's quantity, and a time shows only when a free
	// table seats them.
	const productId = $derived(String(page.data?.product?.id ?? ''))
	const productState = useProductState()
	let days = $state<{ date: string; slots: BookingSlot[] }[] | null>(null)
	let maxParty = $state(0)
	let failed = $state(false)

	$effect(() => {
		const id = productId
		if (!id) return
		if (bookingPick.productId !== id) Object.assign(bookingPick, { productId: id, date: '', time: '' })
		loadSlots(id).then((offer) => {
			if (!offer) return (failed = true)
			days = byDay(offer.slots)
			maxParty = offer.maxParty
			if (!bookingPick.date && days[0]) bookingPick.date = days[0].date
		})
	})

	const guests = $derived(Math.max(1, Number(productState.qty) || 1))
	function setGuests(n: number) {
		productState.qty = Math.min(Math.max(1, n), maxParty)
		const slot = day?.slots.find((s) => s.time === bookingPick.time)
		if (slot && slot.left < productState.qty) bookingPick.time = ''
	}
	const fits = (s: BookingSlot) => !maxParty || s.left >= guests

	const day = $derived(days?.find((d) => d.date === bookingPick.date) ?? null)
	const label = (iso: string) => {
		const [y, m, d] = iso.split('-').map(Number)
		const date = new Date(y, m - 1, d)
		return {
			week: date.toLocaleDateString(undefined, { weekday: 'short' }),
			day: date.getDate(),
			month: date.toLocaleDateString(undefined, { month: 'short' })
		}
	}
	function chooseDay(date: string) {
		bookingPick.date = date
		bookingPick.time = ''
	}
</script>

{#if days && !failed}
	<section id="booking-picker" class="booking mt-4" aria-labelledby="booking-heading">
		<h2 id="booking-heading" class="text-sm font-semibold">{maxParty ? 'Book a table' : 'Choose a date and time'}</h2>
		{#if maxParty}
			<div class="guests mt-2">
				<span id="guests-label" class="text-sm">Guests</span>
				<div class="stepper" role="group" aria-labelledby="guests-label">
					<button type="button" class="chip step" aria-label="Fewer guests" disabled={guests <= 1} onclick={() => setGuests(guests - 1)}>−</button>
					<output class="count" aria-live="polite">{guests}</output>
					<button type="button" class="chip step" aria-label="More guests" disabled={guests >= maxParty} onclick={() => setGuests(guests + 1)}>+</button>
				</div>
			</div>
			<p class="mt-1 text-xs text-muted-foreground">For more than {maxParty}, please contact us.</p>
		{/if}
		{#if !days.length}
			<p class="mt-2 text-sm text-muted-foreground">No times are free in the coming days. Please check back soon.</p>
		{:else}
			<div class="days mt-2" role="radiogroup" aria-label="Date">
				{#each days as d (d.date)}
					{@const l = label(d.date)}
					<button
						type="button"
						role="radio"
						aria-checked={bookingPick.date === d.date}
						class="chip day"
						class:on={bookingPick.date === d.date}
						onclick={() => chooseDay(d.date)}
					>
						<span class="text-xs text-muted-foreground">{l.week}</span>
						<span class="text-base font-semibold">{l.day}</span>
						<span class="text-xs text-muted-foreground">{l.month}</span>
					</button>
				{/each}
			</div>
			{#if day}
				{#key day.date}
					<div class="times mt-3" role="radiogroup" aria-label="Time">
						{#each day.slots as s (s.time)}
							<button
								type="button"
								role="radio"
								aria-checked={bookingPick.time === s.time}
								class="chip"
								class:on={bookingPick.time === s.time}
								disabled={!fits(s)}
								onclick={() => (bookingPick.time = s.time)}
							>
								{s.time}
							</button>
						{/each}
					</div>
					{#if maxParty && !day.slots.some(fits)}
						<p class="mt-2 text-sm text-muted-foreground">No table for {guests} is free this day. Try another day or fewer guests.</p>
					{/if}
				{/key}
			{/if}
		{/if}
	</section>
{/if}

<style>
	.days {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding-bottom: 4px;
		scroll-snap-type: x mandatory;
	}
	.day {
		flex: 0 0 64px;
		flex-direction: column;
		scroll-snap-align: start;
	}
	.times {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
		gap: 8px;
		animation: appear 200ms ease-out;
	}
	.chip {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 6px 8px;
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius, 6px);
		background: transparent;
		font-size: 0.875rem;
		cursor: pointer;
		transition:
			border-color 150ms ease,
			background-color 150ms ease,
			transform 150ms ease;
	}
	.chip:hover {
		border-color: hsl(var(--foreground) / 0.5);
	}
	.chip:active {
		transform: scale(0.97);
	}
	.chip:focus-visible {
		outline: 2px solid hsl(var(--ring, var(--foreground)));
		outline-offset: 2px;
	}
	.chip.on {
		border-color: hsl(var(--foreground));
		background: hsl(var(--muted));
		font-weight: 600;
	}
	.chip:disabled {
		opacity: 0.4;
		cursor: not-allowed;
		transform: none;
	}
	.guests {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	.stepper {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.step {
		width: 44px;
		font-size: 1.125rem;
	}
	.count {
		min-width: 2ch;
		text-align: center;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.times {
			animation: none;
		}
		.chip {
			transition: none;
		}
		.chip:active {
			transform: none;
		}
	}
</style>
