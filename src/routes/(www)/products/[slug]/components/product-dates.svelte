<script lang="ts">
	import { page } from '$app/state'
	import { CalendarDays } from '@lucide/svelte'
	import { useProductState } from '$lib/core/composables/index.js'
	import { fade } from '$lib/motion'

	/**
	 * The shop's manufacturing and expiry months (GoCommerce D542), already "08/2026" from the
	 * connector, or null. A blank one draws nothing; an expired product is shown as it is, with
	 * its date, and is not hidden: the shopper reads the date and decides.
	 *
	 * The picked variant's pair wins (D551): the connector gives each variant its own months or
	 * else the product's, so this swaps when the shopper picks another size. With no variant picked,
	 * or a connector older than D551 (no months on the variant), the product's are shown: the
	 * connector sets those to the lead variant's pair.
	 */
	const productState = useProductState()
	const product = $derived(page.data?.product)
	const source = $derived(
		productState.selectedVariant?.id && productState.selectedVariant.manufactured !== undefined ? productState.selectedVariant : product
	)
	const made = $derived(typeof source?.manufactured === 'string' ? source.manufactured : '')
	const expires = $derived(typeof source?.expires === 'string' ? source.expires : '')
</script>

{#if made || expires}
	{#key `${made}|${expires}`}
	<p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground" data-testid="product-dates" in:fade>
		<CalendarDays class="size-4 shrink-0" aria-hidden="true" />
		{#if made}<span class="whitespace-nowrap">Manufactured <span class="font-medium text-foreground">{made}</span></span>{/if}
		{#if expires}<span class="whitespace-nowrap">Expires <span class="font-medium text-foreground">{expires}</span></span>{/if}
	</p>
	{/key}
{/if}
