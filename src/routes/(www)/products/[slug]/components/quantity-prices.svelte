<script lang="ts">
	// "Buy more, pay less" (GoCommerce D566): the product's quantity slabs, the row the chosen
	// quantity reaches marked, and that quantity's price per unit. Nothing when it has none.
	import { page } from '$app/state'
	import { useProductState } from '$lib/core/composables/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { fade } from '$lib/motion'
	import { quantityPricesOf, slabFor, slabRange } from '$lib/product/quantity-prices'

	const productState = useProductState()
	const slabs = $derived(quantityPricesOf(page.data?.product))
	const currency = $derived(page.data?.store?.currency?.code)
	const qty = $derived(Number(productState.qty) || 1)
	const active = $derived(slabFor(slabs, qty))
	const unit = $derived(active?.price ?? (Number(productState.selectedVariant?.price || page.data?.product?.price) || 0))
</script>

{#if slabs.length}
	<section class="rounded-radius border border-border p-3" data-testid="quantity-prices" aria-labelledby="qp-title">
		<h2 id="qp-title" class="mb-2 text-sm font-semibold text-foreground">Buy more, pay less</h2>
		<table class="w-full text-sm tabular-nums">
			<thead class="sr-only">
				<tr><th scope="col">Quantity</th><th scope="col">Price each</th></tr>
			</thead>
			<tbody>
				{#each slabs as s (s.from)}
					{@const on = s === active}
					<tr
						class="qp-row border-t border-border first:border-t-0 {on ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground'}"
						aria-current={on ? 'true' : undefined}
						data-testid="qp-row"
					>
						<td class="px-2 py-1.5">Buy {slabRange(s)}</td>
						<td class="px-2 py-1.5 text-right">{formatPrice(s.price, currency)} each</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="mt-2 text-sm text-foreground" aria-live="polite" data-testid="qp-unit">
			{#key unit}<span in:fade>{qty} at {formatPrice(unit, currency)} each</span>{/key}
		</p>
	</section>
{/if}

<style>
	.qp-row {
		transition:
			background-color 200ms ease,
			color 200ms ease;
	}
	@media (prefers-reduced-motion: reduce) {
		.qp-row {
			transition: none;
		}
	}
</style>
