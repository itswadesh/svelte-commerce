<script lang="ts">
	// `<Viewer3D view title engravings focus />`: a product's own 3D model or 360° photos on a stage the
	// shape of the gallery's picture. The stage code (three.js for a model) is fetched only now, when
	// the shopper has asked for the view; the poster, or the product's first photo, shows meanwhile.
	import { onMount, tick, type Component } from 'svelte'
	import { Minus, Plus, RotateCcw, X } from '@lucide/svelte'
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'
	import { isReducedMotion } from '$lib/motion'
	import type { Engraving, ProductView } from '$lib/product/views-3d'

	type Stage = { turn(x: number, y?: number): void; zoom(direction: 1 | -1): void; reset(): void }

	let {
		view,
		title,
		engravings = [],
		focus = null,
		photo = '',
		onclose,
		onfail
	}: {
		view: ProductView
		title: string
		/** Words cut into the model at its named anchors, from a plugin such as the customizer. */
		engravings?: Engraving[]
		/** The anchor to turn to and read, such as the place the shopper is engraving. */
		focus?: string | null
		/** The product's first photo, shown while the view loads when the merchant gave no poster. */
		photo?: string
		onclose?: () => void
		onfail?: (err: unknown) => void
	} = $props()

	const isModel = $derived(view.kind === 'model')
	const name = $derived(isModel ? '3D view' : '360° view')
	const label = $derived(`${name} of ${title}, use arrow keys to turn`)
	// The merchant's poster, else the first photo; one that fails to load gives way to the next, and
	// with neither the stage simply waits empty rather than showing a broken picture.
	const posters = $derived([view.poster?.url ? getImageCDNUrl(view.poster.url, 1280, 0) : '', photo].filter(Boolean))
	let posterFailed = $state(0)
	const poster = $derived(posters[posterFailed] ?? '')

	let StageView: Component<any, Stage> | null = $state(null)
	let stage: Stage | null = $state(null)
	let ready = $state(false)
	let progress = $state(0)
	let touched = $state(false)
	let surface: HTMLDivElement
	const reducedMotion = isReducedMotion()

	onMount(() => {
		let gone = false
		const load = isModel ? import('./model-stage.svelte') : import('./spin-stage.svelte')
		load.then(
			(m) => {
				if (!gone) StageView = m.default
			},
			(err) => !gone && onfail?.(err)
		)
		void tick().then(() => surface?.focus({ preventScroll: true }))
		return () => (gone = true)
	})

	function keys(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault()
			e.stopPropagation()
			return onclose?.()
		}
		if (e.target !== surface || !stage) return
		const act: Record<string, () => void> = {
			ArrowLeft: () => stage!.turn(-1, 0),
			ArrowRight: () => stage!.turn(1, 0),
			ArrowUp: () => stage!.turn(0, -1),
			ArrowDown: () => stage!.turn(0, 1),
			'+': () => stage!.zoom(1),
			'=': () => stage!.zoom(1),
			'-': () => stage!.zoom(-1),
			_: () => stage!.zoom(-1),
			Home: () => stage!.reset(),
			'0': () => stage!.reset()
		}
		const run = act[e.key]
		if (!run) return
		e.preventDefault()
		touched = true
		run()
	}

	const control =
		'grid size-11 place-items-center rounded-full bg-card/95 text-foreground shadow-z-1 transition-[transform,opacity] duration-fast ease-standard hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-90 motion-reduce:active:scale-100 motion-reduce:active:opacity-70 disabled:opacity-40'
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="absolute inset-0" role="group" aria-label={name} data-viewer-stage onkeydown={keys}>
	{#if poster}
		<img
			src={poster}
			alt=""
			class="viewer-poster pointer-events-none absolute inset-0 h-full w-full object-contain object-center"
			class:viewer-poster--gone={ready}
			onerror={() => posterFailed++}
		/>
	{/if}

	<!-- The stage takes the arrow keys, + and -, and Esc; a screen reader hears what it is and how to turn it.
	     An application is a widget that handles its own keys, so it is in the tab order. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div bind:this={surface} class="group absolute inset-0 outline-none" role="application" aria-label={label} aria-busy={!ready} tabindex="0">
		{#if StageView}
			{#if isModel}
				<StageView
					bind:this={stage}
					url={view.model?.url}
					anchors={view.model?.anchors ?? []}
					{engravings}
					{focus}
					{reducedMotion}
					onready={() => (ready = true)}
					onerror={onfail}
					onprogress={(f: number) => (progress = f)}
					oninteract={() => (touched = true)}
				/>
			{:else}
				<StageView
					bind:this={stage}
					frames={view.frames}
					{title}
					{reducedMotion}
					onready={() => (ready = true)}
					onerror={onfail}
					onprogress={(f: number) => (progress = f)}
					oninteract={() => (touched = true)}
				/>
			{/if}
		{/if}
		<!-- The focus ring is drawn above the stage: a 360° photo fills the box and would hide an inset ring. -->
		<span
			aria-hidden="true"
			class="pointer-events-none absolute inset-0 group-focus-visible:ring-2 group-focus-visible:ring-inset group-focus-visible:ring-ring"
		></span>
	</div>

	{#if !ready || (!isModel && progress < 1)}
		<div
			class="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-foreground/10"
			role="progressbar"
			aria-label="Loading the {name}"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={Math.round(progress * 100)}
		>
			<div class="viewer-progress h-full origin-left bg-primary" style:transform="scaleX({Math.max(progress, 0.04)})"></div>
		</div>
	{/if}

	{#if ready && !touched}
		<p
			class="viewer-hint pointer-events-none absolute bottom-3 left-3 rounded-full bg-card/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-z-1"
		>
			Drag to turn
		</p>
	{/if}

	{#if onclose}
		<button type="button" class="{control} absolute left-3 top-3" aria-label="Close the {name}" onclick={onclose}>
			<X class="size-5" aria-hidden="true" />
		</button>
	{/if}

	<div class="absolute bottom-3 right-3 flex flex-col gap-2">
		<button type="button" class={control} aria-label="Zoom in" disabled={!ready} onclick={() => stage?.zoom(1)}>
			<Plus class="size-5" aria-hidden="true" />
		</button>
		<button type="button" class={control} aria-label="Zoom out" disabled={!ready} onclick={() => stage?.zoom(-1)}>
			<Minus class="size-5" aria-hidden="true" />
		</button>
		<button type="button" class={control} aria-label="Reset the view" disabled={!ready} onclick={() => stage?.reset()}>
			<RotateCcw class="size-5" aria-hidden="true" />
		</button>
	</div>
</div>

<style>
	.viewer-poster {
		transition: opacity var(--motion-emphasis) var(--motion-ease);
	}
	.viewer-poster--gone {
		opacity: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.viewer-progress {
			transition: transform var(--motion-fast) linear;
		}
		.viewer-hint {
			animation: viewer-hint-in var(--motion-panel) var(--motion-ease) both;
		}
		@keyframes viewer-hint-in {
			from {
				opacity: 0;
				transform: translateY(4px);
			}
		}
	}
</style>
