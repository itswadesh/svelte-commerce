<script lang="ts">
	// A product sold in a minimum (GoCommerce D436): how many go in the bag, starting at the minimum
	// and never under it. A product priced by quantity (D566) shows it too, from 1. `min` is the
	// chosen variant's or pack's own minimum when it has one; with a pack chosen it counts packs.
	import { Minus, Plus } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { fly } from '$lib/motion'
	import { MAX_QTY, typedStep } from '$lib/utils/qty'

	let {
		qty = $bindable(),
		min,
		title,
		packs = false
	}: { qty: number; min: number; title: string; packs?: boolean } = $props()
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
		<!-- Typed as well as stepped, as in the bag: the number pad on a phone, set on blur or Enter. -->
		<input
			type="text"
			inputmode="numeric"
			pattern="[0-9]*"
			maxlength="3"
			autocomplete="off"
			enterkeyhint="done"
			value={qty}
			aria-label="Quantity of {title}"
			data-testid="pdp-qty"
			onfocus={(e) => e.currentTarget.select()}
			onkeydown={(e) => {
				if (e.key === 'Enter') e.currentTarget.blur()
			}}
			onchange={(e) => {
				qty = typedStep(e.currentTarget.value, min, MAX_QTY, qty)
				e.currentTarget.value = String(qty)
			}}
			class="h-9 w-10 rounded-sm bg-transparent text-center text-sm font-semibold tabular-nums text-foreground transition-[background-color] duration-150 focus:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
		/>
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
	<!-- Keyed on the number: a variant or pack with its own minimum changes it, and the line rises in
	     anew so the shopper sees why the quantity moved. fly drops the movement under reduced motion
	     and keeps the fade. -->
	{#key `${min}:${packs}`}
		{#if min > 1}<p class="text-sm text-muted-foreground" data-testid="pdp-min-qty" in:fly={{ y: 4 }}>
				Minimum order: {min}{packs ? ' packs' : ''}
			</p>{/if}
	{/key}
</div>
