<script lang="ts">
	import { page } from '$app/state'
	import type { ColourSwatch } from '$lib/product/colour'
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'

	/**
	 * The product's other colours (GoCommerce D473): a store that lists each colour of a design as
	 * its own product links them in the panel, and each page shows the same row. A swatch is a link
	 * to that colour's page, not a choice on this one, so it is an <a> a crawler follows and a
	 * shopper can open in a new tab. This product's own swatch is marked and links nowhere.
	 *
	 * Each swatch is that colour's own lead photo, as shopping apps show it (asked for Suyaki,
	 * 12 Dec 2026): a dot says "navy", the photo shows the navy kurta. The store's hex, or the colour
	 * its name says, stands in only for a product without a photo. `data-vt-product-media` lets the
	 * route transition morph the tapped photo into the next page's gallery.
	 */
	const swatches = $derived((page.data?.colours ?? []) as ColourSwatch[])
	const selfId = $derived(String(page.data?.product?.id ?? ''))
	const current = $derived(swatches.find((s) => s.id === selfId))
</script>

{#if swatches.length}
	<div class="flex min-w-0 flex-col gap-2" data-testid="other-colours">
		<h2 class="edp-opt-label flex items-baseline gap-1.5 text-sm font-semibold text-foreground">
			<span>Colour</span>
			{#if current?.label}<span class="edp-opt-value font-semibold text-foreground">{current.label}</span>{/if}
		</h2>
		<!-- One line that scrolls sideways when long, never wrapping into a block or widening a phone. -->
		<ul class="oc-row relative -mx-1 flex gap-2 overflow-x-auto p-1" aria-label="Other colours">
			{#each swatches as s (s.id)}
				{@const self = s.id === selfId}
				<li class="shrink-0">
					<a
						href={self ? undefined : `/products/${encodeURIComponent(s.slug)}`}
						aria-current={self ? 'page' : undefined}
						title={s.label}
						data-sveltekit-noscroll
						data-vt-product-media={self ? undefined : s.slug}
						class="oc-swatch flex items-center justify-center overflow-hidden border border-border-strong {s.picture
							? 'oc-photo'
							: s.paint
								? 'oc-dot p-1'
								: 'oc-dot px-3 text-xs font-medium'} {self ? 'oc-on' : ''}"
					>
						{#if s.picture}
							<img
								src={getImageCDNUrl(s.picture, 96)}
								alt=""
								width="44"
								height="56"
								loading="lazy"
								decoding="async"
								class="block h-full w-full object-cover"
							/>
						{:else if s.paint}
							<span class="block h-full w-full rounded-full" style="background: {s.paint}"></span>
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
	.oc-row {
		scrollbar-width: none;
		overscroll-behavior-x: contain;
	}
	.oc-row::-webkit-scrollbar {
		display: none;
	}
	/* 44px at the least each way; a photo is a portrait 44x56, as a garment's picture is. */
	.oc-swatch {
		height: 2.75rem;
		min-width: 2.75rem;
		transition:
			border-color var(--motion-fast, 150ms) ease,
			box-shadow var(--motion-fast, 150ms) ease,
			transform var(--motion-fast, 150ms) ease;
	}
	.oc-photo {
		width: 2.75rem;
		height: 3.5rem;
		border-radius: 0.375rem;
	}
	.oc-dot {
		border-radius: 9999px;
	}
	/* The current colour: a two-pixel ink frame. Box shadow, not a thicker border, so the photo
	   inside keeps its size and the row does not shift. */
	.oc-on {
		border-color: hsl(var(--primary-ink, var(--foreground)));
		box-shadow: 0 0 0 1px hsl(var(--primary-ink, var(--foreground)));
	}
	.oc-swatch[href]:hover {
		border-color: hsl(var(--primary-ink, var(--foreground)));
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
