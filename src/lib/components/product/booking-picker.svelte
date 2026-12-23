<script lang="ts">
	import { page } from '$app/state'
	import { useProductState } from '$lib/core/composables/index.js'
	import { byDay, bookingPick, loadSlots, windowOf, type BookingSlot, type StaffOption } from '$lib/product/booking-pick.svelte'

	// One picker for a bookable product (GoCommerce D463): a row of days, then that day's times.
	// Read in the browser, so the places left are as fresh as the shopper's visit. At a restaurant
	// (D572) the guests come first: they are the line's quantity, and a time shows only when a free
	// table seats them. At a salon (D582) the shopper first chooses who, or anyone, and the times are
	// that person's free ones. At a bakery (D625) the slot is the cake's delivery window, and the
	// shopper types the message to write on it, up to the store's length.
	const productId = $derived(String(page.data?.product?.id ?? ''))
	const productState = useProductState()
	let days = $state<{ date: string; slots: BookingSlot[] }[] | null>(null)
	let maxParty = $state(0)
	let failed = $state(false)
	let staff = $state<StaffOption[]>([])
	let minutes = $state(0)
	const cake = $derived(bookingPick.cakeMax >= 0)

	$effect(() => {
		const id = productId
		if (!id) return
		if (bookingPick.productId !== id) Object.assign(bookingPick, { productId: id, date: '', time: '', staffId: 0, cakeMax: -1, message: '' })
		const who = bookingPick.staffId
		loadSlots(id, who).then((offer) => {
			if (id !== productId || who !== bookingPick.staffId) return
			if (!offer) return (failed = true)
			days = byDay(offer.slots)
			maxParty = offer.maxParty
			minutes = offer.minutes
			bookingPick.cakeMax = offer.cakeMax
			if (!who) staff = offer.staff
			if (!days.some((d) => d.date === bookingPick.date)) bookingPick.date = days[0]?.date ?? ''
			if (!days.some((d) => d.date === bookingPick.date && d.slots.some((s) => s.time === bookingPick.time))) bookingPick.time = ''
		})
	})

	function choosePerson(id: number) {
		bookingPick.staffId = id
	}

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
		<h2 id="booking-heading" class="text-sm font-semibold">{maxParty ? 'Book a table' : cake ? 'Choose a delivery date and time' : 'Choose a date and time'}</h2>
		{#if staff.length}
			<span id="who-label" class="mt-2 block text-sm">Who would you like?</span>
			<div class="who mt-1" role="radiogroup" aria-labelledby="who-label">
				{#each [{ id: 0, name: 'Anyone' }, ...staff] as p (p.id)}
					<button
						type="button"
						role="radio"
						aria-checked={bookingPick.staffId === p.id}
						class="chip"
						class:on={bookingPick.staffId === p.id}
						onclick={() => choosePerson(p.id)}
					>
						{p.name}
					</button>
				{/each}
			</div>
		{/if}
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
			<p class="mt-2 text-sm text-muted-foreground">
				{bookingPick.staffId ? 'They have no free times in the coming days. Choose someone else, or anyone.' : 'No times are free in the coming days. Please check back soon.'}
			</p>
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
								{cake ? windowOf(s.time, minutes) : s.time}
							</button>
						{/each}
					</div>
					{#if maxParty && !day.slots.some(fits)}
						<p class="mt-2 text-sm text-muted-foreground">No table for {guests} is free this day. Try another day or fewer guests.</p>
					{/if}
				{/key}
			{/if}
			{#if cake && bookingPick.cakeMax > 0}
				<label class="mt-3 block text-sm" for="cake-message">Message on the cake <span class="text-muted-foreground">(optional)</span></label>
				<div class="message mt-1">
					<input
						id="cake-message"
						type="text"
						class="message-input"
						maxlength={bookingPick.cakeMax}
						autocomplete="off"
						enterkeyhint="done"
						placeholder="Happy birthday"
						aria-describedby="cake-message-left"
						bind:value={bookingPick.message}
					/>
					<span id="cake-message-left" class="left text-xs text-muted-foreground" aria-live="polite">
						{bookingPick.cakeMax - [...bookingPick.message].length} left
					</span>
				</div>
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
	.who {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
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
	.message {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.message-input {
		flex: 1 1 auto;
		min-width: 0;
		min-height: 44px;
		padding: 8px 10px;
		border: 1px solid hsl(var(--border));
		border-radius: var(--radius, 6px);
		background: transparent;
		font-size: 1rem;
		transition: border-color 150ms ease;
	}
	.message-input:focus-visible {
		outline: 2px solid hsl(var(--ring, var(--foreground)));
		outline-offset: 2px;
		border-color: hsl(var(--foreground));
	}
	.left {
		flex: none;
		font-variant-numeric: tabular-nums;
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
		.chip,
		.message-input {
			transition: none;
		}
		.chip:active {
			transform: none;
		}
	}
</style>
