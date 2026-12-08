<script lang="ts">
	import { page } from '$app/state'
	import { byDay, bookingPick, loadSlots, type BookingSlot } from '$lib/product/booking-pick.svelte'

	// One picker for a bookable product (GoCommerce D463): a row of days, then that day's times.
	// Read in the browser, so the places left are as fresh as the shopper's visit.
	const productId = $derived(String(page.data?.product?.id ?? ''))
	let days = $state<{ date: string; slots: BookingSlot[] }[] | null>(null)
	let failed = $state(false)

	$effect(() => {
		const id = productId
		if (!id) return
		if (bookingPick.productId !== id) Object.assign(bookingPick, { productId: id, date: '', time: '' })
		loadSlots(id).then((offer) => {
			if (!offer) return (failed = true)
			days = byDay(offer.slots)
			if (!bookingPick.date && days[0]) bookingPick.date = days[0].date
		})
	})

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
		<h2 id="booking-heading" class="text-sm font-semibold">Choose a date and time</h2>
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
								onclick={() => (bookingPick.time = s.time)}
							>
								{s.time}
							</button>
						{/each}
					</div>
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
