<script lang="ts">
	// The "3D view" / "360° view" button over the gallery's picture, and the stage it opens in the
	// picture's own box. Until it is pressed nothing of the view is fetched: no viewer code, no model,
	// no frame. Only what the merchant uploaded is shown, and it is called the piece's own view.
	import { tick } from 'svelte'
	import { Box, Rotate3d } from '@lucide/svelte'
	import Viewer3D from './viewer-3d.svelte'
	import { scale } from '$lib/motion'
	import { pickView, type Engraving, type ProductView } from '$lib/product/views-3d'

	let {
		views = [],
		variantId = null,
		title,
		photo = '',
		engravings = []
	}: {
		views?: ProductView[]
		/** The chosen variant: its own view if it has one, else the one for every variant. */
		variantId?: string | number | null
		title: string
		/** The product's first photo, shown while the view loads when it has no poster. */
		photo?: string
		/** Text at the model's named anchors, from a plugin such as the customizer. */
		engravings?: Engraving[]
	} = $props()

	const view = $derived(pickView(views, variantId))
	let open = $state(false)
	let message = $state('')
	let button: HTMLButtonElement | undefined = $state()
	let hide: ReturnType<typeof setTimeout> | undefined

	// A size or colour with no view of its own, and none for every variant, closes it.
	$effect(() => {
		if (!view && open) open = false
	})

	function show() {
		message = ''
		open = true
	}

	async function close() {
		open = false
		await tick()
		button?.focus()
	}

	// The photos come back with a short word on why; the button stays, for another try.
	function fail() {
		const kind = view?.kind === 'spin' ? '360°' : '3D'
		void close()
		message = `The ${kind} view could not load, so here are the photos.`
		clearTimeout(hide)
		hide = setTimeout(() => (message = ''), 6000)
	}
</script>

{#if view}
	<div class="pointer-events-none absolute inset-0 z-10">
		{#if open}
			<div class="edp-gallery__frame pointer-events-auto absolute inset-0 overflow-hidden rounded-radius bg-card" transition:scale={{ start: 0.98 }}>
				{#key view}
					<Viewer3D {view} {title} {photo} {engravings} onclose={close} onfail={fail} />
				{/key}
			</div>
		{:else}
			<button
				bind:this={button}
				type="button"
				class="pointer-events-auto absolute left-3 top-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card/95 px-3.5 text-sm font-medium text-foreground shadow-z-1 transition-[transform,opacity] duration-fast ease-standard hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95 motion-reduce:active:scale-100 motion-reduce:active:opacity-70"
				data-testid="product-3d-button"
				onclick={show}
			>
				{#if view.kind === 'model'}
					<Box class="size-4" aria-hidden="true" />
					3D view
				{:else}
					<Rotate3d class="size-4" aria-hidden="true" />
					360° view
				{/if}
			</button>
		{/if}
		<p class="absolute left-3 right-3 top-16 flex" role="status">
			{#if message && !open}
				<span class="rounded-md bg-card/95 px-3 py-2 text-xs font-medium text-foreground shadow-z-1" transition:scale={{ start: 0.98 }}
					>{message}</span
				>
			{/if}
		</p>
	</div>
{/if}
