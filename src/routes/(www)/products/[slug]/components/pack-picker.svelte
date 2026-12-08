<script lang="ts">
	import { page } from '$app/state'
	import { useProductState } from '$lib/core/composables/index.js'
	import { themeOptions } from '$lib/composer/theme-options.js'
	import { formatPrice } from '$lib/utils/price'
	import { needsSize } from '$lib/product/size-choice.svelte'
	import { chosenPack, packChoice, packsLeft, packsOf } from '$lib/product/packs.svelte'

	/**
	 * Single, or one of the variant's boxes and cartons (GoCommerce D485). Real radios, so arrow keys
	 * move between them and a screen reader hears one group with one choice. Hidden until a size is
	 * picked: the packs belong to one variant, and the size sheet would otherwise drop the choice.
	 */
	const productState = useProductState()
	const productId = $derived(String(page.data?.product?.id ?? ''))
	const variant = $derived(productState.selectedVariant)
	const packs = $derived(needsSize(page.data?.product, variant) ? [] : packsOf(variant))
	const chosen = $derived(chosenPack(productId, variant))
	const currency = $derived(page.data?.store?.currency?.code)
	const lowStockAt = $derived(themeOptions(page.data?.themeSettings).pdp_low_stock_at)
	const singlePrice = $derived(Number(variant?.price) || 0)

	function choose(packId: string) {
		packChoice.productId = productId
		packChoice.packId = packId
	}
</script>

{#snippet choice(id: string, name: string, price: number, left: number, soldOut: boolean)}
	{@const on = (chosen?.id ?? '') === id}
	<span class="inline-flex flex-col items-start gap-0.5">
		<label
			class="pack-choice inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-radius border px-4 text-sm font-medium md:min-h-10 {on
				? 'border-primary bg-primary text-primary-foreground'
				: 'border-border-strong bg-background text-foreground hover:border-foreground'} {soldOut ? 'cursor-not-allowed opacity-50' : ''}"
			data-testid="pack-option"
		>
			<input type="radio" class="sr-only" name="pack-{productId}" value={id} checked={on} disabled={soldOut} onchange={() => choose(id)} />
			<span class={soldOut ? 'line-through' : ''}>{name}</span>
			{#if price > 0}<span class="tabular-nums" aria-hidden="true">·</span><span class="tabular-nums">{formatPrice(price, currency)}</span>{/if}
			{#if soldOut}<span class="sr-only">— sold out</span>{:else if left}<span class="sr-only">, {left} left</span>{/if}
		</label>
		{#if left}
			<span class="text-[length:var(--type-dense,0.8125rem)] font-semibold leading-4 text-warning" aria-hidden="true" data-testid="pack-left"
				>{left} left</span
			>
		{/if}
	</span>
{/snippet}

{#if packs.length}
	<fieldset class="flex flex-col gap-2" data-testid="pack-picker">
		<legend class="edp-opt-label mb-2 text-sm font-semibold text-foreground">Buy as</legend>
		<div class="flex flex-wrap items-start gap-2">
			{@render choice('', 'Single', singlePrice, 0, false)}
			{#each packs as p (p.id)}
				{@render choice(p.id, p.name, p.price, packsLeft(p, variant, lowStockAt), !p.inStock)}
			{/each}
		</div>
	</fieldset>
{/if}

<style>
	/* The chosen state and the focus ring are on the label, since the radio itself is hidden. An
	   outline rather than a box shadow, because the default theme flattens buttons' shadows. */
	.pack-choice {
		transition:
			border-color var(--motion-fast, 150ms) var(--motion-ease, ease),
			background-color var(--motion-fast, 150ms) var(--motion-ease, ease),
			color var(--motion-fast, 150ms) var(--motion-ease, ease),
			transform var(--motion-fast, 150ms) var(--motion-ease, ease);
	}

	.pack-choice:has(:focus-visible) {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}

	/* The fill alone is faint on white, so the chosen one also takes an ink edge, as the size pills do. */
	.pack-choice:has(:checked) {
		box-shadow: inset 0 0 0 1px hsl(var(--primary-ink, var(--foreground)));
	}

	@media (prefers-reduced-motion: no-preference) {
		.pack-choice:active:not(:has(:disabled)) {
			transform: scale(0.97);
		}
	}

	:global([data-theme='default']) .pack-choice {
		border-radius: var(--ed-radius);
		font-size: var(--type-ui);
	}
</style>
