<script lang="ts">
	import { page } from '$app/state'
	import type { ColourSwatch } from '$lib/product/colour'

	/**
	 * The product's other colours (GoCommerce D473): a store that lists each colour of a design as
	 * its own product links them in the panel, and each page shows the same row. A swatch is a link
	 * to that colour's page, not a choice on this one, so it is an <a> a crawler follows and a
	 * shopper can open in a new tab. This product's own swatch is marked and links nowhere.
	 */
	const swatches = $derived((page.data?.colours ?? []) as ColourSwatch[])
	const selfId = $derived(String(page.data?.product?.id ?? ''))
	const current = $derived(swatches.find((s) => s.id === selfId))
</script>

{#if swatches.length}
	<div class="flex flex-col gap-2" data-testid="other-colours">
		<h2 class="edp-opt-label flex items-baseline gap-1.5 text-sm font-semibold text-foreground">
			<span>Colour</span>
			{#if current?.label}<span class="edp-opt-value font-semibold text-foreground">{current.label}</span>{/if}
		</h2>
		<ul class="flex flex-wrap items-center gap-2" aria-label="Other colours">
			{#each swatches as s (s.id)}
				{@const self = s.id === selfId}
				<li>
					<a
						href={self ? undefined : `/products/${encodeURIComponent(s.slug)}`}
						aria-current={self ? 'page' : undefined}
						title={s.label}
						data-sveltekit-noscroll
						class="edp-swatch oc-swatch relative flex size-11 items-center justify-center overflow-hidden border border-border-strong md:size-10 {self
							? 'edp-on'
							: ''} {s.paint || s.picture ? 'p-1' : 'w-auto min-w-11 px-3 text-xs font-medium'}"
					>
						{#if s.paint}
							<span class="block h-full w-full rounded-full" style="background: {s.paint}"></span>
						{:else if s.picture}
							<img src={s.picture} alt="" width="40" height="40" loading="lazy" decoding="async" class="block h-full w-full rounded-full object-cover" />
						{:else}
							<span aria-hidden="true">{s.label}</span>
						{/if}
						<span class="sr-only">{s.label}{self ? ' (this colour)' : ''}</span>
					</a>
				</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	/* A link answers a pointer as a swatch button does: a lift on hover, a press on tap. */
	.oc-swatch[href]:hover {
		transform: translateY(-1px);
	}
	.oc-swatch[href]:focus-visible {
		outline: 2px solid hsl(var(--primary-ink, var(--foreground)));
		outline-offset: 2px;
	}
	.oc-swatch[href]:active {
		transform: scale(0.94);
	}
	@media (prefers-reduced-motion: reduce) {
		.oc-swatch[href]:hover,
		.oc-swatch[href]:active {
			transform: none;
		}
	}
</style>
