<script lang="ts">
	import { page } from '$app/state'
	import { CalendarDays } from '@lucide/svelte'
	import { fade } from '$lib/motion'

	/**
	 * The shop's manufacturing and expiry months (GoCommerce D542), already "08/2026" from the
	 * connector, or null. A blank one draws nothing; an expired product is shown as it is, with
	 * its date, and is not hidden: the shopper reads the date and decides.
	 */
	const product = $derived(page.data?.product)
	const made = $derived(typeof product?.manufactured === 'string' ? product.manufactured : '')
	const expires = $derived(typeof product?.expires === 'string' ? product.expires : '')
</script>

{#if made || expires}
	<p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground" data-testid="product-dates" in:fade>
		<CalendarDays class="size-4 shrink-0" aria-hidden="true" />
		{#if made}<span class="whitespace-nowrap">Manufactured <span class="font-medium text-foreground">{made}</span></span>{/if}
		{#if expires}<span class="whitespace-nowrap">Expires <span class="font-medium text-foreground">{expires}</span></span>{/if}
	</p>
{/if}
