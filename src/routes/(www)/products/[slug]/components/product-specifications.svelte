<script lang="ts">
	import { useProductState } from '$lib/core/composables/index.js'
	import { getSettingState } from '$lib/core/stores/index.js'
	import QrCodeDisplayer from '$lib/core/components/common/qr-code.svelte'
	import { page } from '$app/state'
	import { ChevronDown } from '@lucide/svelte'
	import { slide } from '$lib/motion'
	import { themeOptions } from '$lib/composer/theme-options.js'
	import { measureLabel } from '$lib/product/measure.js'
	import { chosenPack, packBarcode, packSku, packWeight } from '$lib/product/packs.svelte'

	const productState = useProductState()
	const settingState = getSettingState()
	const data = $derived(page.data)

	let isOpen = $state(true)

	// Every value is "selected variant, else the product record" — resolved once here instead of
	// repeating the pair inside the markup, where it was written out twelve times and made the
	// dimensions row an unreadable chain of nested {#if}s.
	const variant = $derived<Record<string, any> | null>(productState.selectedVariant ?? null)
	const product = $derived<Record<string, any> | null>(data?.product ?? null)
	const pick = (key: string) => variant?.[key] || product?.[key]

	// A variant held without its size (size-choice.svelte.ts) has no SKU yet, and the product's own is
	// one size's, so none is shown until a size is picked.
	// A box or carton chosen in the pack picker (D485) is sold under its own SKU and barcode when it
	// has them, else under the variant's.
	const pack = $derived(chosenPack(String(product?.id ?? ''), variant))
	const sku = $derived(variant && !variant.id ? '' : packSku(pack, pick('sku')))
	const barcode = $derived(packBarcode(pack, pick('barcode')))
	// A weight is shown only with its unit: "Weight 520" could be grams or kilograms (SNX-012), and
	// the product schema leaves a unitless weight out by the same rule.
	// GoCommerce gives each variant's weight in the unit it was saved in, "500 ml" or "1.5 L"
	// (connector 0.113.0; before it, always grams, so a bottle read "1500 g"); other backends name
	// one store-wide.
	// A chosen pack shows its own weight (the variant's 34 g is one biscuit, not the box of 12).
	const measure = $derived(
		packWeight(pack, pick('weight'), pick('weightUnit') || page?.data?.store?.weight_unit || settingState?.selectedStore?.weight_unit || '')
	)
	const weightUnit = $derived(measure.unit)
	const weight = $derived(measure.weight)
	const qrcode = $derived(pick('qrcode'))
	const originCountry = $derived(product?.originCountry)

	/** W-… x H-… x L-…, with only the measurements the backend actually sent. */
	const dimensions = $derived(
		[
			['W', pick('width')],
			['H', pick('height')],
			['L', pick('length')]
		]
			.filter(([, value]) => value !== undefined && value !== null && value !== '')
			.map(([axis, value]) => `${axis}-${value}`)
			.join(' x ')
	)

	// `attributes` is optional on several connectors; iterating it raw threw on any product
	// without one. With the store's highlights grid on, the Key highlights card lists them instead.
	const attributes = $derived<{ name: string; value: string }[]>(
		themeOptions(data?.themeSettings).pdp_highlights_grid ? [] : (product?.attributes ?? [])
	)

	// A bordered header reading "Product Specifications" over nothing at all is worse than no
	// section, so the whole block stands down when the backend sent no specs.
	const hasSpecs = $derived(!!(sku || barcode || dimensions || weight || originCountry || attributes.length || qrcode))
</script>

{#if hasSpecs}
	<div class="edp-spec">
		<button
			type="button"
			class="flex min-h-11 w-full items-center justify-between gap-3 py-2.5 text-left md:min-h-10"
			aria-expanded={isOpen}
			aria-controls="product-specifications-panel"
			onclick={() => (isOpen = !isOpen)}
		>
			<span class="edp-acc-label text-sm font-semibold text-foreground">Product specifications</span>

			<ChevronDown
				class="size-4 shrink-0 text-muted-foreground transition-transform duration-panel ease-standard motion-reduce:transition-none {isOpen
					? 'rotate-180'
					: ''}"
				aria-hidden="true"
			/>
		</button>

		{#if isOpen}
			<div id="product-specifications-panel" class="overflow-hidden" transition:slide>
				<!-- A definition list, because that is what this is: it gives assistive technology the
				     label/value pairing that a grid of loose <p> tags did not. -->
				<dl class="grid grid-cols-2 gap-x-4 gap-y-3 pb-3 lg:grid-cols-3">
					{#if sku}
						<div class="edp-spec-row">
							<dt class="edp-spec-key">SKU</dt>
							<!-- Keyed, so picking a pack with its own SKU fades the new one in. -->
							{#key sku}
								<dd class="edp-spec-val sku-swap break-words">{sku}</dd>
							{/key}
						</div>
					{/if}

					{#if barcode}
						<div class="edp-spec-row">
							<dt class="edp-spec-key">Barcode</dt>
							<!-- Keyed like the SKU, so a pack's own barcode fades in when it is picked. -->
							{#key barcode}
								<dd class="edp-spec-val sku-swap break-words">{barcode}</dd>
							{/key}
						</div>
					{/if}

					{#if dimensions}
						<div class="edp-spec-row">
							<dt class="edp-spec-key">Dimensions</dt>
							<dd class="edp-spec-val">{dimensions}</dd>
						</div>
					{/if}

					{#if weight}
						<div class="edp-spec-row">
							<dt class="edp-spec-key">{measureLabel(weightUnit)}</dt>
							<!-- Keyed like the SKU, so a pack's own weight fades in when it is picked. -->
							{#key `${weight} ${weightUnit}`}
								<dd class="edp-spec-val sku-swap" data-testid="spec-weight">{weight} {weightUnit}</dd>
							{/key}
						</div>
					{/if}

					{#if originCountry}
						<div class="edp-spec-row">
							<dt class="edp-spec-key">Origin</dt>
							<dd class="edp-spec-val">{originCountry}</dd>
						</div>
					{/if}

					{#each attributes as { name, value }}
						<div class="edp-spec-row">
							<dt class="edp-spec-key">{name.replaceAll('_', ' ')}</dt>
							<dd class="edp-spec-val">{value}</dd>
						</div>
					{/each}
				</dl>

				{#if qrcode}
					<div class="edp-spec-qr mb-4 flex flex-col items-center gap-2 rounded-lg border bg-muted p-3">
						<p class="text-xs font-medium text-muted-foreground">Product authenticity</p>
						<QrCodeDisplayer base64Data={qrcode} />
					</div>
				{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.sku-swap {
		animation: sku-swap-in 200ms ease-out;
	}
	@keyframes sku-swap-in {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sku-swap {
			animation: none;
		}
	}

	/* Refined Editorial — default theme only. */
	:global([data-theme='default'] .edp-spec) {
		border-top: 1px solid var(--ed-line);
	}

	:global([data-theme='default'] .edp-spec .edp-acc-label) {
		font-family: var(--ed-body);
		font-size: var(--type-ui);
		font-weight: 600;
		color: var(--ed-ink);
	}

	/* Base (all themes): the labels were `text-[10px] ... uppercase`, i.e. 10px all-caps, under
	   the 12px supporting-text floor and hard to read. 12px sentence case instead. */
	.edp-spec-row {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.edp-spec-key {
		font-size: 0.75rem;
		line-height: 1.4;
		color: hsl(var(--muted-foreground));
	}

	.edp-spec-val {
		font-size: 0.875rem;
		line-height: 1.45;
		font-weight: 500;
		color: hsl(var(--foreground));
	}

	:global([data-theme='default'] .edp-spec .edp-spec-key) {
		color: var(--ed-soft);
	}

	:global([data-theme='default'] .edp-spec .edp-spec-val) {
		color: var(--ed-ink);
	}

	:global([data-theme='default'] .edp-spec-qr) {
		border: 1px solid var(--ed-line);
		border-radius: var(--ed-radius);
		background: var(--ed-canvas);
	}
</style>
