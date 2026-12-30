<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte'
	import SectionHead from '../SectionHead.svelte'
	import LookItem from '../LookItem.svelte'
	import { hexColor, lookItems, type ComposerSection } from '../helpers.js'

	/**
	 * Shop the look (GoCommerce D282), rebuilt phone first (owner, 21 Dec 2026: "not user
	 * friendly"). Each look is one card: the photo, and right under it every piece it is made of,
	 * with its price, a colour/size picker when it needs one, and one Add button. Nothing hides
	 * behind a hover or a second strip. On a phone the cards are a strip that snaps one at a time,
	 * the next peeking in; on a wide screen up to four stand side by side, arrows when more.
	 */
	let { section, priority = false }: { section: ComposerSection; priority?: boolean } = $props()

	const s = $derived(section.settings ?? {})
	const looks = $derived(lookItems(section))
	const background = $derived(hexColor(s.background))
	const base = $derived(`stl-${section.id}`)

	let strip: HTMLElement | undefined = $state()
	let atStart = $state(true)
	let atEnd = $state(true)
	let frame = 0

	function measure() {
		cancelAnimationFrame(frame)
		frame = requestAnimationFrame(() => {
			if (!strip) return
			const max = strip.scrollWidth - strip.clientWidth
			atStart = strip.scrollLeft <= 4
			atEnd = strip.scrollLeft >= max - 4
		})
	}

	$effect(() => {
		if (!strip) return
		measure()
		const ro = new ResizeObserver(measure)
		ro.observe(strip)
		return () => ro.disconnect()
	})

	const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

	function step(dir: 1 | -1) {
		const card = strip?.firstElementChild as HTMLElement | null
		if (!strip || !card) return
		const gap = parseFloat(getComputedStyle(strip).columnGap || '0') || 0
		strip.scrollBy({ left: dir * (card.offsetWidth + gap), behavior: still() ? 'auto' : 'smooth' })
	}

	const pieces = (n: number) => (n === 1 ? '1 piece' : `${n} pieces`)
</script>

{#if looks.length}
	<section class="cmp-band stl" style:--stl-bg={background || null}>
		<div class="page-width">
			<div class="stl__top">
				<SectionHead settings={s} />
				{#if !(atStart && atEnd)}
					<div class="stl__arrows">
						<button
							type="button"
							class="stl__arrow"
							aria-label="Previous look"
							aria-controls="{base}-list"
							disabled={atStart}
							onclick={() => step(-1)}
						>
							<ChevronLeft aria-hidden="true" />
						</button>
						<button type="button" class="stl__arrow" aria-label="Next look" aria-controls="{base}-list" disabled={atEnd} onclick={() => step(1)}>
							<ChevronRight aria-hidden="true" />
						</button>
					</div>
				{/if}
			</div>
			<ul class="stl__list" id="{base}-list" bind:this={strip} onscroll={measure} aria-label="Looks">
				{#each looks as look, i (i)}
					<li class="stl__look">
						<figure class="stl__photo" class:stl__photo--tinted={!!background}>
							<img
								class="stl__img"
								src={look.image}
								alt={look.alt}
								width="600"
								height="900"
								loading={priority && i === 0 ? 'eager' : 'lazy'}
								fetchpriority={priority && i === 0 ? 'high' : undefined}
								decoding="async"
							/>
							<figcaption class="stl__cap">
								<h3 class="stl__name">{look.label}</h3>
								{#if look.products.length}<span class="stl__count">{pieces(look.products.length)}</span>{/if}
							</figcaption>
						</figure>
						{#if look.products.length}
							<ul class="stl__items" aria-label="In the {look.label} look">
								{#each look.products as product (product.id)}
									<LookItem {product} uid="{base}-{i}-{product.id}" />
								{/each}
							</ul>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	</section>
{/if}

<style>
	.stl__top {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1rem;
	}

	.stl__top > :global(.cmp-head) {
		min-width: 0;
		flex: 1 1 auto;
	}

	.stl__arrows {
		display: none;
		flex: none;
		gap: 0.5rem;
		margin-bottom: var(--space-head, 1.25rem);
	}

	.stl__arrow {
		display: inline-flex;
		width: 2.75rem;
		height: 2.75rem;
		align-items: center;
		justify-content: center;
		border: 1px solid hsl(var(--border));
		border-radius: 999px;
		background: hsl(var(--background));
		color: inherit;
		cursor: pointer;
		transition:
			transform var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			opacity var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			border-color var(--motion-fast, 150ms) var(--motion-ease, ease-out);
	}

	.stl__arrow:hover:not(:disabled) {
		border-color: hsl(var(--foreground) / 0.6);
	}

	.stl__arrow:active:not(:disabled) {
		transform: scale(0.92);
	}

	.stl__arrow:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.stl__arrow:focus-visible {
		outline: 2px solid hsl(var(--ring, var(--primary)));
		outline-offset: 2px;
	}

	.stl__arrow :global(svg) {
		width: 1.25rem;
		height: 1.25rem;
	}

	/* A phone: one look at a time, the next peeking in so the strip reads as one to swipe. */
	.stl__list {
		/* Holds its hidden labels: unpositioned, they escape the scroll clip and widen the page. */
		position: relative;
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: 84%;
		column-gap: 0.75rem;
		align-items: start;
		margin: 0 calc(var(--container-gutter, 1rem) * -1);
		padding: 0 var(--container-gutter, 1rem) 0.25rem;
		list-style: none;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: var(--container-gutter, 1rem);
		scrollbar-width: none;
	}

	.stl__list::-webkit-scrollbar {
		display: none;
	}

	.stl__look {
		min-width: 0;
		scroll-snap-align: start;
	}

	.stl__photo {
		position: relative;
		overflow: hidden;
		margin: 0;
		aspect-ratio: 4 / 5;
		border-radius: var(--radius, 0.5rem);
		background: hsl(var(--muted));
	}

	.stl__photo--tinted {
		background: var(--stl-bg);
	}

	.stl__img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 40%;
		transition: transform 300ms var(--motion-ease, ease-out);
	}

	/* The name sits on the photo, on a soft shade so it reads over any picture. */
	.stl__cap {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 2.5rem 0.875rem 0.75rem;
		background: linear-gradient(to top, rgb(0 0 0 / 0.55), transparent);
		color: #fff;
	}

	.stl__name {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.2;
	}

	.stl__count {
		flex: none;
		font-size: 0.8125rem;
		opacity: 0.9;
	}

	.stl__items {
		margin: 0.25rem 0 0;
		padding: 0;
		list-style: none;
	}

	.stl__items > :global(li:first-child) {
		border-top: 0;
	}

	@media (hover: hover) {
		.stl__look:hover .stl__img {
			transform: scale(1.03);
		}
	}

	/* Wider: three or four looks side by side; arrows when there are more than fit. */
	@media (min-width: 768px) {
		.stl__arrows {
			display: flex;
		}

		.stl__list {
			grid-auto-columns: calc((100% - 2 * 1.25rem) / 3);
			column-gap: 1.25rem;
			margin: 0;
			padding: 0 0 0.25rem;
			scroll-padding-inline: 0;
		}
	}

	@media (min-width: 1200px) {
		.stl__list {
			grid-auto-columns: calc((100% - 3 * 1.5rem) / 4);
			column-gap: 1.5rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.stl__img {
			transition: none;
		}
		.stl__look:hover .stl__img {
			transform: none;
		}
		.stl__arrow:active:not(:disabled) {
			transform: none;
		}
	}
</style>
