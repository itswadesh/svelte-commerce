<script lang="ts">
	// A product whose minimum counts its variants together in any mix (GoCommerce D554): a stepper for
	// each variant, held to its stock, and the running total against the minimum. The add button
	// reads the same picks (mix-picks.svelte.ts) and turns on once the total reaches the minimum.
	import { Minus, Plus } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { fade } from '$lib/motion'
	import { formatPrice } from '$lib/utils/price'
	import { typedStep, variantCap, type MixVariant } from '$lib/utils/qty'
	import { mixCount, mixQty, setMixQty } from '$lib/product/mix-picks.svelte'
	import { useProductState } from '$lib/core/composables/index.js'

	let { productId, variants, min, currency }: { productId: string; variants: MixVariant[]; min: number; currency: string } = $props()

	// The steppers stand in for the option pills, so a step is the shopper choosing that variant: the
	// gallery reads the selected variant's pictures, and without this it stayed on the first one.
	const productState = useProductState()
	const step = (v: MixVariant, qty: number) => {
		setMixQty(productId, v.id, qty)
		productState.selectedVariant = v
	}

	const total = $derived(mixCount(productId))
	const short = $derived(Math.max(0, min - total))
	const progress = $derived(Math.min(1, total / min))
</script>

<div class="flex flex-col gap-3" data-testid="mix-quantity">
	<ul class="flex flex-col divide-y divide-border rounded-radius border border-border" aria-label="Choose how many of each">
		{#each variants as v (v.id)}
			{@const cap = variantCap(v)}
			{@const qty = mixQty(productId, v.id)}
			<li class="flex items-center gap-3 px-3 py-2" data-testid="mix-row">
				<div class="min-w-0 flex-1">
					<p class="truncate text-sm font-medium text-foreground">{v.title}</p>
					<p class="text-xs tabular-nums text-muted-foreground">
						{#if cap === 0}Sold out{:else if Number(v.price) > 0}{formatPrice(Number(v.price), currency)}{/if}
					</p>
				</div>
				<div class="flex shrink-0 items-center rounded-radius border border-border bg-background">
					<Button
						variant="ghost"
						size="icon"
						class="rounded-r-none border-0 transition-transform duration-150 motion-safe:active:scale-90"
						aria-label="Fewer {v.title}"
						data-testid="mix-decrease"
						disabled={qty <= 0}
						onclick={() => step(v, qty - 1)}
					>
						<Minus class="size-4" />
					</Button>
					<input
						type="text"
						inputmode="numeric"
						pattern="[0-9]*"
						maxlength="3"
						autocomplete="off"
						enterkeyhint="done"
						value={qty}
						disabled={cap === 0}
						aria-label="How many {v.title}"
						data-testid="mix-qty"
						onfocus={(e) => e.currentTarget.select()}
						onkeydown={(e) => {
							if (e.key === 'Enter') e.currentTarget.blur()
						}}
						onchange={(e) => {
							const next = typedStep(e.currentTarget.value, 0, cap, qty)
							e.currentTarget.value = String(next)
							if (next !== qty) step(v, next)
						}}
						class="h-9 w-9 rounded-sm bg-transparent text-center text-sm font-semibold tabular-nums text-foreground transition-[background-color] duration-150 focus:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 motion-reduce:transition-none"
					/>
					<Button
						variant="ghost"
						size="icon"
						class="rounded-l-none border-0 transition-transform duration-150 motion-safe:active:scale-90"
						aria-label="More {v.title}"
						data-testid="mix-increase"
						disabled={qty >= cap}
						onclick={() => step(v, Math.min(cap, qty + 1))}
					>
						<Plus class="size-4" />
					</Button>
				</div>
			</li>
		{/each}
	</ul>
	<div class="flex flex-col gap-1.5">
		<div class="flex items-baseline justify-between gap-2 text-sm">
			<p class="text-muted-foreground" data-testid="mix-min">Minimum order: {min}, in any mix</p>
			<p class="font-semibold tabular-nums {short ? 'text-foreground' : 'text-success'}" aria-live="polite" data-testid="mix-total">
				{#key total}<span in:fade>{total}</span>{/key} of {min}
			</p>
		</div>
		<div class="h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
			<div
				class="h-full origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none {short
					? 'bg-primary'
					: 'bg-success'}"
				style="transform: scaleX({progress})"
			></div>
		</div>
		{#if short}
			<p class="text-xs text-muted-foreground" data-testid="mix-short">Add {short} more to reach the minimum.</p>
		{/if}
	</div>
</div>
