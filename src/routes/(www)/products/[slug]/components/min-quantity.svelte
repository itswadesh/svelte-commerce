<script lang="ts">
	// A product sold in a minimum (GoCommerce D436): how many go in the bag, starting at the minimum
	// and never under it. A product priced by quantity (D566) shows it too, from 1.
	import { Minus, Plus } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { fade } from '$lib/motion'
	import { MAX_QTY } from '$lib/utils/qty'

	let { qty = $bindable(), min, title }: { qty: number; min: number; title: string } = $props()
</script>

<div class="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="min-quantity">
	<div class="flex items-center rounded-radius border border-border bg-background">
		<Button
			variant="ghost"
			size="icon"
			class="rounded-r-none border-0 transition-transform duration-150 motion-safe:active:scale-90"
			aria-label="Decrease quantity of {title}"
			data-testid="pdp-decrease"
			disabled={qty <= min}
			onclick={() => (qty = Math.max(min, qty - 1))}
		>
			<Minus class="size-4" />
		</Button>
		<span class="grid min-w-10 place-items-center text-sm font-semibold tabular-nums text-foreground" aria-live="polite" data-testid="pdp-qty">
			{#key qty}<span in:fade>{qty}</span>{/key}
			<span class="sr-only">of {title}</span>
		</span>
		<Button
			variant="ghost"
			size="icon"
			class="rounded-l-none border-0 transition-transform duration-150 motion-safe:active:scale-90"
			aria-label="Increase quantity of {title}"
			data-testid="pdp-increase"
			disabled={qty >= MAX_QTY}
			onclick={() => (qty = Math.min(MAX_QTY, qty + 1))}
		>
			<Plus class="size-4" />
		</Button>
	</div>
	{#if min > 1}<p class="text-sm text-muted-foreground" data-testid="pdp-min-qty">Minimum order: {min}</p>{/if}
</div>
