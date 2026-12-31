<script lang="ts">
	// The shopper's design laid onto an add-on's own mockup, small, redrawn as the design changes.
	import type { CustomizerSetup, DesignDocument, Side } from './document'
	import { surfaceOf } from './document'
	import { drawDesign, type Pictures } from './draw'
	import { fitDesign, type Fit } from './save'

	type Props = {
		setup: CustomizerSetup
		variantId: string
		images: Map<string, CanvasImageSource>
		pictures: Pictures | null
		source: Side
		doc: DesignDocument
		fit: Fit
		redraws: number
	}

	let { setup, variantId, images, pictures, source, doc, fit, redraws }: Props = $props()
	let canvas = $state<HTMLCanvasElement>()

	$effect(() => {
		void redraws
		const ctx = canvas?.getContext('2d')
		const side = setup.sides[0]
		if (!canvas || !ctx || !pictures || !side) return
		const surface = surfaceOf(setup, side, variantId, null)
		const scale = ((canvas.clientWidth || 56) * (window.devicePixelRatio || 1)) / surface.mockup.width
		canvas.width = Math.round(surface.mockup.width * scale)
		canvas.height = Math.round(surface.mockup.height * scale)
		drawDesign(ctx, fitDesign(doc, source.printArea, side.printArea, fit), surface, { images, photos: pictures.photos, stickers: pictures.stickers }, { kind: 'mockup', scale })
	})
</script>

<canvas bind:this={canvas} class="cz-addon-thumb size-full object-contain" aria-hidden="true"></canvas>

<style>
	.cz-addon-thumb {
		animation: cz-addon-in var(--motion-panel, 220ms) var(--motion-ease, ease-out);
	}
	@keyframes cz-addon-in {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cz-addon-thumb {
			animation: none;
		}
	}
</style>
