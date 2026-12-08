<script lang="ts">
	// Delivery slots (GoCommerce D435): the days and windows the store still has for the PIN code on
	// the bag's address. Full and closed ones are not offered at all. The choice is kept with the bag
	// and sent with the order, where the engine checks it again and counts it against the window's
	// cap. A connector from before D435 has no getDeliverySlots, and then nothing is drawn.
	import { untrack } from 'svelte'
	import { getCartState } from '$lib/core/stores/index.js'
	import { cartService, checkoutService } from '$lib/core/services/index.js'
	import { toast } from '@misiki/kitcommerce-core'
	import { CalendarClock } from '@lucide/svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade } from '$lib/motion'
	import { slotOffer, type Slot } from '$lib/checkout/delivery-slots.svelte'

	const cartState = getCartState()
	const cart = $derived(cartState?.cart as any)
	const zip = $derived(String(cart?.shippingAddress?.zip ?? '').trim())
	const pickup = $derived(!!cart?.pickup)
	const chosen = $derived(cart?.deliverySlot as { date: string; window: string } | null | undefined)
	const keyOf = (s: { date: string; window: string }) => `${s.date} ${s.window}`
	let saving = $state('')

	const days = $derived.by(() => {
		const byDay = new Map<string, Slot[]>()
		for (const s of slotOffer.slots) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s])
		return [...byDay.values()]
	})

	// Asked again when the bag, its PIN code or pickup changes, and not on every save of the bag.
	$effect(() => {
		const id = cart?.id
		zip
		pickup
		untrack(() => load(id))
	})

	async function load(cartId: string | undefined) {
		const get = (checkoutService as any)?.getDeliverySlots
		if (!get || !cartId) return
		try {
			const offer = await get.call(checkoutService, { cartId })
			slotOffer.required = !!offer?.required
			slotOffer.slots = offer?.slots ?? []
		} catch {
			// Unknown: checkout itself still says if a slot was needed.
			slotOffer.required = false
			slotOffer.slots = []
		}
		slotOffer.loaded = true
		// A slot this address no longer has (a new PIN code, or it filled up meanwhile) is let go.
		const was = untrack(() => chosen)
		if (was && !slotOffer.slots.some((s) => keyOf(s) === keyOf(was))) await choose(null)
	}

	async function choose(slot: Slot | null) {
		if (!cartState?.cart?.id) return
		saving = slot ? keyOf(slot) : 'clear'
		try {
			cartState.cart = await (cartService as any).updateCart2({
				cartId: cartState.cart.id,
				deliverySlot: slot ? { date: slot.date, window: slot.window } : null
			})
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not save your delivery slot. Please try again.')
		} finally {
			saving = ''
		}
	}
</script>

{#if !pickup && slotOffer.required}
	<section class="space-y-2 sm:space-y-4" in:fade aria-labelledby="delivery-slot-title">
		<h2 id="delivery-slot-title" class="text-base font-bold text-foreground" style="font-family: var(--font-body);">
			Choose a delivery slot
		</h2>
		{#if !slotOffer.slots.length}
			<p role="status" class="rounded-radius border border-border bg-muted/40 p-3 text-sm font-medium text-foreground" in:fade>
				Every delivery slot for this PIN code is taken. Please try again later.
			</p>
		{:else}
			{#each days as day (day[0].date)}
				<fieldset class="min-w-0">
					<legend class="mb-2 text-sm font-semibold text-foreground">{day[0].label.split(', ')[0]}</legend>
					<div class="flex flex-wrap gap-2">
						{#each day as s (s.window)}
							{@const on = !!chosen && keyOf(chosen) === keyOf(s)}
							<label
								class="motion-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors duration-fast ease-standard focus-within:ring-2 focus-within:ring-ring hover:border-primary {on
									? 'border-primary bg-primary/5 text-foreground'
									: 'border-border bg-background text-muted-foreground'}"
							>
								<input
									type="radio"
									name="delivery-slot"
									class="sr-only"
									checked={on}
									disabled={!!saving}
									onchange={() => choose(s)}
									aria-label={s.label}
									data-testid="delivery-slot"
								/>
								<CalendarClock class="size-4 shrink-0" aria-hidden="true" />
								{s.window.replace('-', '–')}
								{#if saving === keyOf(s)}<Spinner label="Saving your delivery slot" />{/if}
							</label>
						{/each}
					</div>
				</fieldset>
			{/each}
		{/if}
	</section>
{/if}
