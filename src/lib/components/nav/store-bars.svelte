<script lang="ts">
	import { untrack } from 'svelte'
	/**
	 * The store's own strips above the header (Themes › Storefront extras): its hello bar and its news
	 * ticker, each on its own, on every page, without the theme's announcement line. Both used to be
	 * missing whenever that line was off (a store's report, 10 Dec 2026): the connector never passed
	 * them on, and the ticker had no place in the page at all.
	 */
	type HelloBar = { active?: boolean; content?: string; content2?: string; content3?: string; background?: string | null }
	type Ticker = { active?: boolean; items?: string[] }

	let { hello, ticker }: { hello?: HelloBar | null; ticker?: Ticker | null } = $props()

	// Only with words: an active-but-empty bar used to draw a stray dark band.
	const lines = $derived([hello?.content, hello?.content2, hello?.content3].filter((x): x is string => !!x))
	const helloShown = $derived(!!hello?.active && lines.length > 0)
	// The store's own colour, with text that reads on it.
	const background = $derived(hello?.background && /^#[0-9a-f]{3,8}$/i.test(hello.background) ? hello.background : null)
	const ink = $derived(background ? readableInk(background) : null)
	const tickerItems = $derived(ticker?.active && Array.isArray(ticker.items) ? ticker.items.filter(Boolean) : [])

	// The notices move at one steady speed, however few or long they are, and a short list is repeated
	// until one run is wider than the strip, so the loop never shows a gap. With a fixed 40 s per run, one
	// short notice crawled about 5 px a second and looked still (a store's report, 11 Dec 2026).
	const SPEED = 60 // px per second
	let stripWidth = $state(0)
	let runWidth = $state(0)
	let reps = $state(1)
	$effect(() => {
		if (!stripWidth || !runWidth) return
		const want = Math.max(1, Math.ceil(stripWidth / (runWidth / untrack(() => reps))))
		if (want !== untrack(() => reps)) reps = want
	})
	const duration = $derived(runWidth ? Math.max(runWidth / SPEED, 6) : 40)

	// The server's page starts the strip at 40 s a run, before anything is measured. Swapping in the
	// measured speed by restyling the strip kept the animation's elapsed time and changed its length,
	// so on load the notices jumped 35 to 45 px sideways in one frame. The new speed is handed to the
	// running animation instead, at the spot it has reached; repeating the notices (a wider run) maps
	// that spot onto the new run, where the same words sit.
	let track: HTMLElement | undefined = $state()
	let shownRun = 0
	$effect(() => {
		const seconds = duration
		const run = runWidth
		if (!track || !run) return
		const animation = track.getAnimations?.()[0]
		if (!animation?.effect) {
			track.style.animationDuration = `${seconds}s`
			return
		}
		const progress = animation.effect.getComputedTiming().progress ?? 0
		const offset = progress * (shownRun || run)
		animation.effect.updateTiming({ duration: seconds * 1000 })
		animation.currentTime = ((offset % run) / run) * seconds * 1000
		shownRun = run
	})

	/** Black or white, whichever reads better on a #rgb or #rrggbb colour. */
	function readableInk(hex: string): string {
		const h = hex.replace('#', '')
		const full = h.length === 3 || h.length === 4 ? [...h.slice(0, 3)].map((c) => c + c).join('') : h.slice(0, 6)
		const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
		return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#111111' : '#ffffff'
	}
</script>

{#if helloShown}
	<div
		class="hello-strip ed-announce bg-primary text-center text-xs text-primary-foreground sm:text-sm"
		data-target="secondary"
		data-testid="hello-bar"
		style:background-color={background}
		style:color={ink}
	>
		{#if lines.length > 1}
			<!-- Several lines take turns; one simply stands. -->
			<ul class="sliding-list" style="--item-count: {lines.length}; --anim-duration: {lines.length * 4}s;">
				{#each lines as line, i (i)}
					<li style="--index: {i + 1};">{@html line}</li>
				{/each}
			</ul>
		{:else}
			<p class="hello-line">{@html lines[0]}</p>
		{/if}
	</div>
{/if}

{#if tickerItems.length}
	<!-- The notices move slowly across, twice over so the loop has no gap; the copy is hidden from
	     screen readers. Hover pauses it. It moves even for a visitor who turned animations off:
	     the owner's call, since a still strip read as broken (11 Dec 2026, docs/decisions.md). -->
	<div
		class="news-ticker border-b border-border bg-muted text-xs text-foreground"
		data-testid="news-ticker"
		aria-label="Notices"
		bind:clientWidth={stripWidth}
	>
		<div class="news-ticker__track" bind:this={track}>
			{#each [0, 1] as copy (copy)}
				{#if copy === 0}
					<ul class="news-ticker__run" bind:clientWidth={runWidth}>
						{#each { length: reps } as _, r (r)}
							{#each tickerItems as item, i (i)}
								<li class:news-ticker__echo={r > 0} aria-hidden={r > 0 ? 'true' : undefined}>{item}</li>
							{/each}
						{/each}
					</ul>
				{:else}
					<ul class="news-ticker__run" aria-hidden="true">
						{#each { length: reps } as _, r (r)}
							{#each tickerItems as item, i (i)}
								<li>{item}</li>
							{/each}
						{/each}
					</ul>
				{/if}
			{/each}
		</div>
	</div>
{/if}

<style>
	/* One 30px line at every width, like the announcement strip: long text ends in an ellipsis. */
	.hello-strip {
		height: 1.875rem;
		overflow: hidden;
	}
	.hello-line,
	.sliding-list li {
		display: block;
		height: 100%;
		margin: 0;
		padding-inline: 16px;
		line-height: 1.875rem;
		text-align: center;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.hello-line :global(a),
	.sliding-list li :global(a) {
		color: inherit;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.hello-line :global(a:active),
	.sliding-list li :global(a:active) {
		opacity: 0.6;
	}
	.sliding-list li :global(:is(p, div)) {
		display: inline;
	}
	.sliding-list li :global(br) {
		display: none;
	}
	:global(.ed) .ed-announce {
		font-size: var(--type-dense);
		font-weight: 500;
	}

	.sliding-list {
		list-style: none;
		margin: 0;
		padding: 0;
		height: 100%;
		position: relative;
	}
	/* Hidden lines are also visibility: hidden, so an invisible one on top takes no clicks. */
	.sliding-list li {
		position: absolute;
		top: 0;
		width: 100%;
		opacity: 0;
		visibility: hidden;
		animation: slideUp var(--anim-duration) linear infinite;
		animation-delay: calc(var(--index) * (var(--anim-duration) / var(--item-count)));
	}
	.sliding-list li:first-child {
		opacity: 1;
		visibility: visible;
	}
	@keyframes slideUp {
		0%,
		3% {
			transform: translateY(100%);
			opacity: 0;
			visibility: hidden;
		}
		5%,
		33% {
			transform: none;
			opacity: 1;
			visibility: visible;
		}
		36%,
		100% {
			transform: translateY(-100%);
			opacity: 0;
			visibility: hidden;
		}
	}
	@keyframes fadeSwap {
		0%,
		3%,
		36%,
		100% {
			opacity: 0;
			visibility: hidden;
		}
		5%,
		33% {
			opacity: 1;
			visibility: visible;
		}
	}

	.news-ticker {
		overflow: hidden;
		white-space: nowrap;
		line-height: 1.875rem;
	}
	.news-ticker__track {
		display: flex;
		width: max-content;
		animation: news-ticker 40s linear infinite;
	}
	/* Only a real pointer pauses it: a tap on a phone leaves :hover stuck, which froze the strip. */
	@media (hover: hover) {
		.news-ticker:hover .news-ticker__track {
			animation-play-state: paused;
		}
	}
	.news-ticker__run {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.news-ticker__run li {
		padding-inline: 1.5rem;
	}
	@keyframes news-ticker {
		to {
			transform: translateX(-50%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.sliding-list li {
			animation-name: fadeSwap;
		}
	}
</style>
