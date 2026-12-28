<script lang="ts" module>
	/**
	 * Pages a festive band never decorates: paying, signing in and the shopper's own account. The bag
	 * lives at /checkout/cart and keeps the band; every other checkout step does not.
	 */
	export const FESTIVAL_EXCLUDED = /^\/(checkout$|checkout\/(?!cart\/?$)|(my|profile|auth|sign-in|order|subscription-success|payment)(\/|$))/
</script>

<script lang="ts">
	/**
	 * Festival Mode's band (GoCommerce ext/festival): a strip above the store's own header in the
	 * festival's colours, with its greeting and, when the store chose one, a button to a collection.
	 *
	 * It is an overlay. It sets nothing on the theme, so the store's header, colours and fonts are what
	 * they always are, and removing the band shows the latest base theme. Its height is fixed and it is
	 * drawn on the server, so the page never shifts when it appears. The artwork is inline SVG drawn for
	 * these packs (no request, no third-party picture); every decorative layer is aria-hidden and takes
	 * no pointer events, and nothing sits over a product picture, a control or a dialog.
	 *
	 * Motion is the pack's one gesture (a lamp's glow, a few snowflakes), animated with transform and
	 * opacity only. It stops for reduced motion, for a data saver, while the tab is hidden, and on the
	 * band's own pause button, which is remembered for the visit.
	 *
	 * The engine names the next start or end. At that moment, or when the tab comes back after it, the
	 * layout's data is read again, so an open tab drops or picks up the look without a reload. A preview
	 * is a fixed moment and does none of that.
	 */
	import { onMount } from 'svelte'
	import { invalidateAll } from '$app/navigation'
	import { page } from '$app/state'
	import type { FestivalManifest } from '$lib/server/festival'

	let { look }: { look: FestivalManifest } = $props()

	const PAUSE_KEY = 'festival-motion-paused'
	let paused = $state(false)
	let hidden = $state(false)
	let saveData = $state(false)
	let ended = $state(false)

	const shown = $derived(!ended && !FESTIVAL_EXCLUDED.test(page.url.pathname))
	const moving = $derived(look.motion !== 'off' && !paused && !saveData)
	const flakes = $derived(look.motion === 'festive' ? 14 : 7)

	onMount(() => {
		try {
			paused = sessionStorage.getItem(PAUSE_KEY) === '1'
		} catch {
			// Storage refused: the button still works for this page.
		}
		saveData = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
		hidden = document.hidden
		let timer: ReturnType<typeof setTimeout> | undefined
		const refresh = () => {
			if (look.preview) return
			if (Date.now() >= look.endsAt) ended = true
			invalidateAll()
		}
		const due = () => !look.preview && ((look.next !== null && Date.now() >= look.next) || Date.now() >= look.endsAt)
		const arm = () => {
			clearTimeout(timer)
			if (look.preview) return
			const at = Math.min(look.next ?? Infinity, look.endsAt)
			// setTimeout cannot wait longer than about 24.8 days; a later boundary is met on return.
			const wait = at - Date.now()
			if (wait <= 0) refresh()
			else if (wait < 2 ** 31 - 1) timer = setTimeout(refresh, wait + 250)
		}
		const onVisible = () => {
			hidden = document.hidden
			if (!hidden && due()) refresh()
		}
		document.addEventListener('visibilitychange', onVisible)
		arm()
		return () => {
			clearTimeout(timer)
			document.removeEventListener('visibilitychange', onVisible)
		}
	})

	function toggle() {
		paused = !paused
		try {
			sessionStorage.setItem(PAUSE_KEY, paused ? '1' : '0')
		} catch {
			// Not remembered past this page.
		}
	}
</script>

{#if shown}
	<div
		class="festival-band"
		data-festival={look.pack}
		data-motion={moving ? look.motion : 'off'}
		class:fb-hidden-tab={hidden}
		style="--fb-bg:{look.tokens.band_bg};--fb-fg:{look.tokens.band_fg};--fb-accent:{look.tokens.accent};--fb-accent-fg:{look.tokens.accent_fg};--fb-motif:{look.tokens.motif}"
	>
		<div class="fb-art fb-art-start" aria-hidden="true">
			{#if look.pack === 'diwali'}
				<svg viewBox="0 0 96 32" width="96" height="32" focusable="false">
					{#each [8, 40, 72] as x, i (x)}
						<g transform="translate({x} 6)">
							<ellipse class="fb-glow" style="animation-delay:{i * 0.6}s" cx="8" cy="8" rx="8" ry="9" fill="var(--fb-motif)" opacity="0.35" />
							<path d="M8 1c2.6 3.4 3.2 6 0 9.5C4.8 7 5.4 4.4 8 1z" fill="var(--fb-motif)" />
							<path d="M0 13h16c-.8 5-4 8-8 8s-7.2-3-8-8z" fill="var(--fb-accent)" />
							<path d="M2 15h12" stroke="var(--fb-bg)" stroke-width="1" stroke-dasharray="1.5 2" />
						</g>
					{/each}
				</svg>
			{:else}
				<svg viewBox="0 0 40 32" width="40" height="32" focusable="false">
					<path class="fb-star" d="M20 3l3.6 7.6 8.2 1-6 5.7 1.6 8.2L20 21.4l-7.4 4.1 1.6-8.2-6-5.7 8.2-1z" fill="var(--fb-motif)" />
				</svg>
			{/if}
		</div>
		<!-- On a narrow phone there is no room for both, so the greeting itself is the link there and the
		     button is not drawn (display: none, so a screen reader meets one link, never two). -->
		{#if look.cta && look.href}
			<a class="fb-greeting fb-greeting-link" href={look.href} lang={look.locale}>{look.greeting}<span aria-hidden="true"> ›</span></a>
			<p class="fb-greeting fb-greeting-wide" lang={look.locale}>{look.greeting}</p>
			<a class="fb-cta" href={look.href} data-sveltekit-preload-data="hover">{look.cta}</a>
		{:else}
			<p class="fb-greeting" lang={look.locale}>{look.greeting}</p>
		{/if}
		<div class="fb-art fb-art-end" aria-hidden="true">
			{#if look.pack === 'diwali'}
				<svg viewBox="0 0 64 32" width="64" height="32" focusable="false">
					{#each [0, 16, 32, 48] as x (x)}
						<g transform="translate({x} 10)">
							<circle cx="8" cy="6" r="6" fill="var(--fb-motif)" />
							<circle cx="8" cy="6" r="2.2" fill="var(--fb-accent)" />
						</g>
					{/each}
				</svg>
			{:else}
				<svg viewBox="0 0 48 32" width="48" height="32" focusable="false">
					<path d="M6 20c6-8 14-8 18 0-6 4-12 4-18 0zM24 20c4-8 12-8 18 0-6 4-12 4-18 0z" fill="var(--fb-fg)" opacity="0.85" />
					<circle cx="21" cy="17" r="3.2" fill="var(--fb-accent)" />
					<circle cx="27" cy="17" r="3.2" fill="var(--fb-accent)" />
					<circle cx="24" cy="12.5" r="3.2" fill="var(--fb-accent)" />
				</svg>
			{/if}
		</div>
		{#if look.pack === 'christmas' && moving}
			<div class="fb-snow" aria-hidden="true">
				{#each Array(flakes) as _, i (i)}
					<span style="left:{(i * 37) % 100}%;animation-delay:{(i * 0.7) % 5}s;animation-duration:{5 + (i % 4)}s"></span>
				{/each}
			</div>
		{/if}
		{#if look.motion !== 'off' && !saveData}
			<button type="button" class="fb-pause" aria-pressed={paused} aria-label={paused ? 'Play the festive animation' : 'Pause the festive animation'} onclick={toggle}>
				<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
					{#if paused}<path d="M5 3l8 5-8 5z" fill="currentColor" />{:else}<path d="M4 3h3v10H4zM9 3h3v10H9z" fill="currentColor" />{/if}
				</svg>
			</button>
		{/if}
	</div>
{/if}

<style>
	.festival-band {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		/* Reserved: drawn on the server at this height, so nothing below it moves. */
		height: 44px;
		padding: 0 2.75rem 0 0.75rem;
		overflow: hidden;
		background: var(--fb-bg);
		color: var(--fb-fg);
		border-bottom: 3px solid var(--fb-motif);
		contain: layout paint;
	}
	@media (min-width: 768px) {
		.festival-band {
			height: 48px;
		}
	}
	.fb-art {
		display: flex;
		flex: none;
		pointer-events: none;
	}
	.fb-art-end {
		display: none;
	}
	@media (min-width: 640px) {
		.fb-art-end {
			display: flex;
		}
	}
	.fb-greeting {
		margin: 0;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-weight: 600;
		font-size: 0.875rem;
		letter-spacing: 0.01em;
	}
	.fb-greeting-link {
		color: inherit;
		text-decoration: underline;
		text-decoration-color: var(--fb-motif);
		text-underline-offset: 4px;
		min-height: 32px;
		display: inline-flex;
		align-items: center;
		transition: opacity 160ms ease;
	}
	.fb-greeting-link:hover {
		opacity: 0.85;
	}
	.fb-greeting-wide,
	.fb-cta {
		display: none !important;
	}
	@media (min-width: 520px) {
		.fb-greeting-link {
			display: none;
		}
		.fb-greeting-wide {
			display: block !important;
		}
		.fb-cta {
			display: inline-flex !important;
		}
	}
	.fb-cta {
		flex: none;
		align-items: center;
		min-height: 32px;
		padding: 0 0.75rem;
		border-radius: var(--radius, 6px);
		background: var(--fb-accent);
		color: var(--fb-accent-fg);
		font-size: 0.8125rem;
		font-weight: 600;
		text-decoration: none;
		transition:
			transform 160ms ease,
			opacity 160ms ease;
	}
	.fb-cta:hover {
		opacity: 0.9;
	}
	.fb-cta:active {
		transform: scale(0.97);
	}
	.fb-cta:focus-visible,
	.fb-greeting-link:focus-visible,
	.fb-pause:focus-visible {
		outline: 2px solid var(--fb-fg);
		outline-offset: 2px;
	}
	@media (max-width: 380px) {
		.fb-art-start {
			display: none;
		}
	}
	.fb-pause {
		position: absolute;
		right: 0.375rem;
		top: 50%;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		margin-top: -16px;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--fb-fg);
		opacity: 0.75;
		cursor: pointer;
		transition:
			opacity 160ms ease,
			transform 160ms ease;
	}
	.fb-pause:hover {
		opacity: 1;
	}
	.fb-pause:active {
		transform: scale(0.92);
	}

	/* Motion: one gesture per pack, transform and opacity only. */
	.fb-glow {
		transform-box: fill-box;
		transform-origin: center;
	}
	[data-motion='subtle'] .fb-glow {
		animation: fb-glow 3.2s ease-in-out infinite;
	}
	[data-motion='festive'] .fb-glow {
		animation: fb-glow 1.8s ease-in-out infinite;
	}
	@keyframes fb-glow {
		0%,
		100% {
			opacity: 0.2;
			transform: scale(0.85);
		}
		50% {
			opacity: 0.55;
			transform: scale(1.1);
		}
	}
	.fb-snow {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.fb-snow span {
		position: absolute;
		top: -6px;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: var(--fb-fg);
		opacity: 0;
		animation: fb-snow linear infinite;
	}
	@keyframes fb-snow {
		0% {
			opacity: 0;
			transform: translate3d(0, 0, 0);
		}
		15% {
			opacity: 0.8;
		}
		100% {
			opacity: 0;
			transform: translate3d(8px, 56px, 0);
		}
	}
	.fb-hidden-tab .fb-glow,
	.fb-hidden-tab .fb-snow span {
		animation-play-state: paused;
	}
	@media (prefers-reduced-motion: reduce) {
		.fb-glow,
		.fb-snow span {
			animation: none !important;
		}
		.fb-snow {
			display: none;
		}
		.fb-cta,
		.fb-pause {
			transition: opacity 160ms ease;
		}
		.fb-cta:active,
		.fb-pause:active {
			transform: none;
		}
	}
</style>
