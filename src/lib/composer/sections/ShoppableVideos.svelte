<script lang="ts">
	import { productHref } from '$lib/product/href'
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { Play } from '@lucide/svelte'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import ReelViewer from '$lib/components/reels/reel-viewer.svelte'
	import { slideVideo } from '$lib/actions/slide-video'
	import { formatPrice } from '$lib/utils/price'
	import SectionHead from '../SectionHead.svelte'
	import type { ComposerSection } from '../helpers.js'

	/**
	 * Shop the video (GoCommerce D503): the products' own videos as a row of tall cards, each the
	 * product's picture in a fixed-shape box so nothing moves as the page loads. Once the shopper
	 * scrolls, taps or types, one card at a time plays, muted: the first that is well in view. No
	 * video is fetched before that, so a page opened and not touched costs a phone only pictures
	 * (a 6 MB clip in the row made a home page 12 MB in Lighthouse); with Data Saver or reduced
	 * motion the row never plays. A tap opens them all full screen, like reels, at the one tapped.
	 */
	let { section, priority = false }: { section: ComposerSection; priority?: boolean } = $props()

	const s = $derived(section.settings ?? {})
	const reels = $derived((section.products ?? []).filter((p: any) => p?.videos?.length))
	const currency = $derived(page?.data?.store?.currency?.code)
	let open = $state(-1)
	let inView = $state<Record<number, boolean>>({})
	let engaged = $state(false)
	// The one card playing: the first well in view, once the shopper has done something on the page.
	const playing = $derived(engaged && open < 0 ? reels.findIndex((_: any, i: number) => inView[i]) : -1)

	onMount(() => {
		const saveData = (navigator as any).connection?.saveData === true
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches
		if (saveData || still) return
		// A shopper who scrolled before the page was ready has already done something.
		if (scrollY > 0) return void (engaged = true)
		const start = () => (engaged = true)
		const events = ['scroll', 'pointerdown', 'keydown'] as const
		for (const e of events) addEventListener(e, start, { once: true, passive: true })
		return () => events.forEach((e) => removeEventListener(e, start))
	})

	const priceOf = (p: any) => {
		const prices = (Array.isArray(p?.variants) ? p.variants : []).map((v: any) => Number(v?.price)).filter((n: number) => Number.isFinite(n) && n > 0)
		return prices.length ? Math.min(...prices) : p?.price
	}

	/** Keeps inView[i] to whether the card is well in view. */
	function watch(node: HTMLElement, i: number) {
		if (typeof IntersectionObserver === 'undefined') return
		const visible = new IntersectionObserver(([e]) => (inView[i] = e.isIntersecting), { threshold: 0.6 })
		visible.observe(node)
		return { destroy: () => visible.disconnect() }
	}
</script>

{#if reels.length}
	<section class="cmp-band svx" data-testid="shoppable-videos">
		<div class="page-width">
			<SectionHead settings={s} />
			<ul class="svx__row" aria-label="Product videos">
				{#each reels as p, i (p.id)}
					<li class="svx__item">
						<button type="button" class="svx__card" use:watch={i} onclick={() => (open = i)} aria-label="Play the video of {p.title || p.name}">
							<span class="svx__fill">
								<LazyImg
									src={p.thumbnail || p.image_url}
									alt=""
									class="svx__poster"
									data-vt-product-media={p.slug}
									sizes="(min-width: 1024px) 200px, 42vw"
									priority={priority && i === 0}
								/>
							</span>
							{#if playing === i}
								<video class="svx__video" muted playsinline preload="auto" use:slideVideo={{ active: true }}>
									<source src={p.videos[0]} />
								</video>
							{/if}
							<span class="svx__play" aria-hidden="true"><Play class="size-4 fill-current" /></span>
						</button>
						<a class="svx__title" href={productHref(p.slug)}>{p.title || p.name}</a>
						<span class="svx__price">{formatPrice(priceOf(p), currency)}</span>
					</li>
				{/each}
			</ul>
		</div>
	</section>
{/if}

{#if open >= 0}
	<ReelViewer products={reels} start={open} onclose={() => (open = -1)} />
{/if}

<style>
	.svx__row {
		display: flex;
		gap: 0.75rem;
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
		padding-bottom: 0.25rem;
	}
	.svx__row::-webkit-scrollbar {
		display: none;
	}
	.svx__item {
		/* min-width 0: a long name, kept to one line, would otherwise widen its card. */
		min-width: 0;
		flex: 0 0 42vw;
		max-width: 200px;
		scroll-snap-align: start;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	/* The card's box is fixed from the first paint, picture or video, so nothing shifts. */
	.svx__card {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 9 / 16;
		overflow: hidden;
		border-radius: var(--radius, 0.5rem);
		background: var(--color-muted, #eee);
		transition: transform 200ms ease;
	}
	.svx__card:hover {
		transform: translateY(-2px);
	}
	.svx__card:active {
		transform: scale(0.98);
	}
	.svx__card:focus-visible {
		outline: 2px solid var(--color-primary, currentColor);
		outline-offset: 2px;
	}
	/* The picture fills the card: its own box keeps the store's picture shape otherwise. */
	.svx__fill,
	.svx__fill :global(div),
	.svx__fill :global(img),
	.svx__video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.svx__play {
		position: absolute;
		left: 0.5rem;
		top: 0.5rem;
		display: grid;
		width: 1.75rem;
		height: 1.75rem;
		place-items: center;
		border-radius: 9999px;
		background: rgb(0 0 0 / 0.5);
		color: #fff;
	}
	.svx__title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.875rem;
		font-weight: 500;
	}
	.svx__title:hover {
		text-decoration: underline;
	}
	.svx__price {
		font-size: 0.875rem;
		color: var(--color-muted-foreground, inherit);
	}
	@media (min-width: 1024px) {
		.svx__item {
			flex-basis: 200px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.svx__card {
			transition: none;
		}
		.svx__card:hover,
		.svx__card:active {
			transform: none;
		}
	}
</style>
