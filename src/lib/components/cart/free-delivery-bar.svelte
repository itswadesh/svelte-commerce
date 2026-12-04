<script lang="ts" module>
	import { cartService } from '$lib/core/services'
	import type { FreeDelivery } from '$lib/product/upsells'

	/**
	 * The engine's free-delivery answer for the bag, or null from a connector without one. The
	 * address step asks it too, so its price summary says Free where the bag already did.
	 */
	export function askFreeDelivery(country = ''): Promise<FreeDelivery> {
		const svc = cartService as unknown as { getFreeShipping?: (q: { country?: string }) => Promise<FreeDelivery> }
		if (typeof svc.getFreeShipping !== 'function') return Promise.resolve(null)
		return svc.getFreeShipping(country ? { country } : {}).then((f) => f ?? null, () => null)
	}
</script>

<script lang="ts">
	import { page } from '$app/state'
	import { formatPrice } from '$lib/utils/price'
	import { fade } from '$lib/motion'
	import { freeDeliveryState } from '$lib/product/upsells'
	import { Truck } from '@lucide/svelte'

	/**
	 * "Add ₹270 more for FREE delivery" (GoCommerce D133). The threshold is the store's own free
	 * delivery rate, read by the engine for the bag's country; with no such rate there is no bar.
	 * Re-asked whenever the subtotal moves.
	 */
	// `qualifies` tells the page the bag has reached free delivery, so its price summary can say so too.
	// `quiet` (GoCommerce D418): the store hides free-delivery messages at checkout, so the bar still
	// tells the page whether the bag qualifies but draws nothing.
	let { subtotal = 0, country = '', qualifies = $bindable(false), quiet = false }: { subtotal?: number | null; country?: string; qualifies?: boolean; quiet?: boolean } = $props()

	let answer = $state<FreeDelivery>(null)
	const currencyCode = $derived(page?.data?.store?.currency?.code)
	const bar = $derived(freeDeliveryState(answer))
	$effect(() => {
		qualifies = !!bar?.qualifies
	})

	$effect(() => {
		void subtotal
		let live = true
		askFreeDelivery(country).then((f) => {
			if (live) answer = f
		})
		return () => {
			live = false
		}
	})
</script>

{#if bar && !quiet}
	<div class="fdb mb-2 rounded-radius border border-border bg-background px-3 py-2 sm:mb-4 sm:px-4 sm:py-3" in:fade data-testid="free-delivery-bar" role="status">
		<p class="flex items-center gap-2 text-sm text-foreground">
			<Truck class="size-4 shrink-0 {bar.qualifies ? 'text-success' : 'text-muted-foreground'}" aria-hidden="true" />
			{#if bar.qualifies}
				<span><span class="font-semibold text-success">FREE delivery</span> on this order</span>
			{:else}
				<span>Add <span class="font-semibold">{formatPrice(bar.remaining, currencyCode)}</span> more for <span class="font-semibold">FREE delivery</span></span>
			{/if}
		</p>
		<div class="fdb-track mt-1.5 h-1 overflow-hidden rounded-full bg-muted sm:mt-2 sm:h-1.5" aria-hidden="true">
			<div class="fdb-fill h-full w-full origin-left rounded-full {bar.qualifies ? 'bg-success' : 'bg-primary-ink'}" style="transform: scaleX({bar.progress})"></div>
		</div>
	</div>
{/if}

<style>
	/* transform, not width: the bar fills without a layout per frame. */
	.fdb-fill {
		transition: transform var(--motion-emphasis, 300ms) cubic-bezier(0.22, 1, 0.36, 1);
	}
	@media (prefers-reduced-motion: reduce) {
		.fdb-fill {
			transition: none;
		}
	}
</style>
