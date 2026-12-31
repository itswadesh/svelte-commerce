<script lang="ts" module>
	import type { AddOnOption } from '$lib/product/upsells'
	import type { CustomizerSetup } from './document'
	import type { Fit } from './save'

	/** An add-on made to the shopper's design: its own product's setup, and how the design sits on it. */
	export type DesignedPick = { option: AddOnOption; setup: CustomizerSetup; fit: Fit }
</script>

<script lang="ts">
	// "With your design" (D630): the product's add-ons that can be printed too, each with a thumbnail
	// of the shopper's design laid onto it, filling its print area. Tick to add it with the design;
	// Adjust moves or resizes the design on that piece alone.
	import { untrack } from 'svelte'
	import { services } from 'kitcommerce.config'
	import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Minus, Plus, RotateCcw } from '@lucide/svelte'
	import { productService } from '$lib/core/services'
	import { formatPrice } from '$lib/utils/price'
	import { slide } from '$lib/motion'
	import { isPicked, togglePick } from '$lib/product/add-on-picks.svelte'
	import { mockupFor } from './document'
	import { loadPicture } from './draw'
	import AddOnThumb from './addon-thumb.svelte'
	import type { Designer } from './designer.svelte'
	import { addOnSource, fitDesign, NO_FIT, takesDesign } from './save'
	import { loadSetup } from './service'

	type Props = {
		designer: Designer
		productId: string
		slug: string
		currency: string
		picks: DesignedPick[]
		announce: (message: string) => void
	}

	let { designer, productId, slug, currency, picks = $bindable(), announce }: Props = $props()

	type Offer = { option: AddOnOption; setup: CustomizerSetup; images: Map<string, CanvasImageSource> }
	let offers = $state<Offer[]>([])

	$effect(() => {
		const id = productId
		const s = slug
		let live = true
		untrack(async () => {
			const svc = productService as unknown as { listAddOns?: (q: { product: string; productId?: string }) => Promise<AddOnOption[]> }
			if (!s || typeof svc.listAddOns !== 'function') return
			const options = (await svc.listAddOns({ product: s, productId: id }).catch(() => [])) ?? []
			const found: Offer[] = []
			for (const option of options.filter((o) => o.inStock)) {
				const setup = await loadSetup(services as object, option.productId)
				if (!setup || setup.mode !== 'print' || !setup.sides.length) continue
				const side = setup.sides[0]
				const urls = [mockupFor(side, option.variantId).url, side.overlayUrl].filter((u): u is string => !!u)
				const images = new Map<string, CanvasImageSource>()
				await Promise.all(urls.map(async (u) => images.set(u, await loadPicture(u).catch(() => new Image()))))
				found.push({ option, setup, images })
			}
			if (live) offers = found
		})
		return () => {
			live = false
		}
	})

	const source = $derived(addOnSource(designer.setup, designer.draft, designer.side))
	const sourceDoc = $derived(source ? designer.draft.sides[source.key] : null)
	const takes = $derived(offers.filter((o) => sourceDoc && takesDesign(o.setup, sourceDoc)))

	// A piece that can no longer take the design (a sticker it lacks, say) is dropped from the picks.
	$effect(() => {
		const ok = new Set(takes.map((o) => o.option.id))
		if (untrack(() => picks).some((p) => !ok.has(p.option.id))) picks = untrack(() => picks).filter((p) => ok.has(p.option.id))
	})

	const pickOf = (id: string) => picks.find((p) => p.option.id === id)
	let adjusting = $state<string | null>(null)

	function toggle(o: Offer) {
		if (pickOf(o.option.id)) {
			picks = picks.filter((p) => p.option.id !== o.option.id)
			announce(`${o.option.title} removed`)
		} else {
			// Ticked here, it is bought made to the design, not plain as "Complete the set" ticks it.
			if (isPicked(o.option.id)) togglePick(productId, o.option)
			picks = [...picks, { option: o.option, setup: o.setup, fit: { ...NO_FIT } }]
			announce(`${o.option.title} added with your design`)
		}
	}

	function nudge(id: string, patch: (f: Fit) => Fit) {
		picks = picks.map((p) => (p.option.id === id ? { ...p, fit: patch(p.fit) } : p))
	}

	const ZOOM = 1.1
	const STEP = 0.05

	const chargeOf = (o: Offer) => o.setup.sides[0]?.charge?.amount ?? 0

</script>

{#if takes.length}
	<fieldset class="flex flex-col gap-1 border-t px-3 py-2" transition:slide data-testid="customizer-add-ons">
		<legend class="sr-only">With your design</legend>
		<p class="text-xs font-semibold text-foreground" aria-hidden="true">With your design</p>
		<ul class="flex gap-2 overflow-x-auto pb-1">
			{#each takes as o (o.option.id)}
				{@const pick = pickOf(o.option.id)}
				{@const charge = chargeOf(o)}
				<li class="flex shrink-0 flex-col gap-1">
					<div class="flex items-center gap-2 rounded-md border p-1.5 pr-2 {pick ? 'border-primary' : ''}">
						<button
							type="button"
							class="motion-press relative size-14 shrink-0 overflow-hidden rounded-sm bg-muted"
							aria-label="Adjust your design on {o.option.title}"
							aria-expanded={adjusting === o.option.id}
							onclick={() => {
								if (!pick) toggle(o)
								adjusting = adjusting === o.option.id ? null : o.option.id
							}}
						>
							{#if source && sourceDoc}
								<AddOnThumb
									setup={o.setup}
									variantId={o.option.variantId}
									images={o.images}
									pictures={designer.pictures}
									{source}
									doc={sourceDoc}
									fit={pick?.fit ?? NO_FIT}
									redraws={designer.redraws}
								/>
							{/if}
						</button>
						<label class="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
							<input type="checkbox" class="size-4 accent-primary" checked={!!pick} onchange={() => toggle(o)} data-testid="customizer-add-on" />
							<span class="flex flex-col leading-tight">
								<span class="max-w-36 truncate font-medium text-foreground">{o.option.title}</span>
								<span class="text-xs tabular-nums text-muted-foreground">
									+{formatPrice(o.option.price + charge, currency)}
								</span>
							</span>
						</label>
						{#if pick}
							<Check class="motion-pop-in size-4 text-primary" aria-hidden="true" />
						{/if}
					</div>
					{#if adjusting === o.option.id && pick}
						<div class="flex flex-wrap items-center gap-1" role="group" aria-label="Adjust on {o.option.title}" transition:slide>
							{#each [
								{ label: 'Smaller', icon: Minus, fn: (f: Fit) => ({ ...f, zoom: f.zoom / ZOOM }) },
								{ label: 'Bigger', icon: Plus, fn: (f: Fit) => ({ ...f, zoom: f.zoom * ZOOM }) },
								{ label: 'Move left', icon: ChevronLeft, fn: (f: Fit) => ({ ...f, dx: f.dx - STEP }) },
								{ label: 'Move right', icon: ChevronRight, fn: (f: Fit) => ({ ...f, dx: f.dx + STEP }) },
								{ label: 'Move up', icon: ChevronUp, fn: (f: Fit) => ({ ...f, dy: f.dy - STEP }) },
								{ label: 'Move down', icon: ChevronDown, fn: (f: Fit) => ({ ...f, dy: f.dy + STEP }) },
								{ label: 'Fit again', icon: RotateCcw, fn: () => ({ ...NO_FIT }) }
							] as b (b.label)}
								{@const Icon = b.icon}
								<button
									type="button"
									class="motion-press flex size-11 items-center justify-center rounded-md border text-foreground hover:bg-muted"
									aria-label="{b.label} on {o.option.title}"
									onclick={() => nudge(o.option.id, b.fn)}
								>
									<Icon class="size-4" aria-hidden="true" />
								</button>
							{/each}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</fieldset>
{/if}

