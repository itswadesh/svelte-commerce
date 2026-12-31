<script module lang="ts">
	import { replaceState } from '$app/navigation'
	import { navigating, page } from '$app/state'
	import { framed } from './handle'
</script>

<script lang="ts">
	import { Dialog as DialogPrimitive } from 'bits-ui'
	import { untrack } from 'svelte'
	import { SvelteMap } from 'svelte/reactivity'
	import { afterNavigate } from '$app/navigation'
	import {
		ArrowDown,
		ArrowUp,
		Check,
		Expand,
		Eye,
		ImageUp,
		Layers,
		LayoutTemplate,
		Minus,
		PaintBucket,
		Plus,
		Redo2,
		RotateCcw,
		RotateCw,
		Shapes,
		ShoppingBag,
		Shrink,
		Sticker,
		Trash2,
		Type,
		Undo2,
		X
	} from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade, fly } from '$lib/motion'
	import { useProductState } from '$lib/core/composables/index.js'
	import { getCartState, getUserState } from '$lib/core/stores/index.js'
	import { cartService } from '$lib/core/services'
	import { fireGTagEvent } from '$lib/core/utils/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { addOnPicks, addPicks } from '$lib/product/add-on-picks.svelte'
	import { bumpTotal } from '$lib/product/upsells'
	import { canResize, draftIsEmpty, layerLabel, mockupFor, SIZE_STEP, TURN_STEP, type CustomizerSetup, type Draft, type Panel, type TextLayer } from './document'
	import { Designer } from './designer.svelte'
	import { loadPicture, type Pictures } from './draw'
	import { addPhotoFile } from './photos'
	import { designedTotal, engravedPositions, engravingCharges, printCharges, sumCharges, type ChargeLine } from './price'
	import { fitDesign, addOnSource, saveEngraving, savePrint, TOO_LARGE, wordsProblem, type Engraving } from './save'
	import { loadFonts, loadGlyphs, ShopperError, shopperMessage } from './service'
	import AddOns, { type DesignedPick } from './add-ons.svelte'
	import Engraver from './engraver.svelte'
	import Sides from './sides.svelte'
	import Stage from './stage.svelte'
	import Tools from './tools.svelte'

	let { setup: initial }: { setup: CustomizerSetup } = $props()

	// A design's coordinates are in its setup's mockup pixels, so the editor keeps the setup it was
	// opened with; another product is a new editor (the page keys it by product).
	const designer = new Designer(untrack(() => initial))
	const setup = designer.setup
	const productState = useProductState()
	const cartState = getCartState()
	const userState = getUserState()

	const product = $derived(page.data?.product)
	const currency = $derived(page.data?.store?.currency?.code as string)
	const variantId = $derived(String(productState.selectedVariant?.id || product?.variants?.[0]?.id || ''))
	const unitPrice = $derived(Number(productState.selectedVariant?.price || product?.price) || 0)
	const picked = $derived(addOnPicks.productId === setup.productId ? addOnPicks.items : [])
	const engraves = setup.mode === 'engrave'

	$effect(() => {
		designer.variantId = variantId
	})

	let engraving = $state<Engraving>({ words: {}, fonts: {} })
	let designedPicks = $state<DesignedPick[]>([])

	// What the design adds, side by side or place by place, as the setup says; the engine's own sum,
	// once a save answers it, replaces the estimate for that design.
	const charges = $derived<ChargeLine[]>(engraves ? engravingCharges(setup, engraving.words) : printCharges(setup, designer.draft))
	const addOnsTotal = $derived(designedPicks.map((p) => ({ price: p.option.price + (p.setup.sides[0]?.charge?.amount ?? 0) })))
	const empty = $derived(engraves ? !engravedPositions(setup, engraving.words).length : draftIsEmpty(setup, designer.draft))

	// The charge pill bumps each time the figure changes, and the change is said once.
	let bump = $state(0)
	let lastCharge = -1
	$effect(() => {
		const sum = sumCharges(charges)
		untrack(() => {
			if (lastCharge >= 0 && sum !== lastCharge) {
				bump++
				announce(sum > 0 ? `Personalisation adds ${formatPrice(sum, currency)}` : 'No charge for personalisation')
			}
			lastCharge = sum
		})
	})

	const tools = $derived(
		[
			{ panel: 'templates' as const, label: 'Templates', icon: LayoutTemplate, on: setup.templates.length > 0 },
			{ panel: 'upload' as const, label: 'Upload', icon: ImageUp, on: setup.tools.upload },
			{ panel: 'text' as const, label: 'Text', icon: Type, on: setup.tools.text && setup.fonts.length > 0 },
			{ panel: 'shapes' as const, label: 'Shapes', icon: Shapes, on: setup.tools.shapes },
			{ panel: 'background' as const, label: 'Background', icon: PaintBucket, on: setup.tools.background },
			{ panel: 'stickers' as const, label: 'Stickers', icon: Sticker, on: setup.tools.stickers && setup.stickers.length > 0 },
			{ panel: 'layers' as const, label: 'Layers', icon: Layers, on: true }
		].filter((t) => t.on)
	)

	const emptyHint = $derived.by(() => {
		const others = [
			setup.tools.text && 'words',
			setup.tools.shapes && 'shapes',
			setup.tools.stickers && setup.stickers.length > 0 && 'stickers',
			setup.tools.background && 'a background'
		].filter((x): x is string => !!x)
		if (!others.length) return ''
		const list = others.length > 1 ? `${others.slice(0, -1).join(', ')} and ${others.at(-1)}` : others[0]
		return `${setup.tools.upload ? 'or add' : 'Add'} ${list}`
	})

	let open = $state(false)
	let editorEntry: number | undefined

	$effect(() => {
		if (!page.state.customizerOpen) return
		untrack(() => {
			open = true
			editorEntry = history.state?.['sveltekit:history']
		})
	})

	// The product composable canonicalises the URL with a replaceState goto that drops page.state,
	// and can land after Design yours: claim the entry back, so Back closes and Forward reopens.
	afterNavigate(({ type }) => {
		if (!open || type === 'popstate' || page.state.customizerOpen) return
		if (history.state?.['sveltekit:history'] === editorEntry) replaceState('', { ...page.state, customizerOpen: true })
		else shut()
	})

	let closing: Promise<void> | null = null
	let closed = () => {}
	let closeFallback: ReturnType<typeof setTimeout> | undefined
	let addedTimer: ReturnType<typeof setTimeout> | undefined

	function shut() {
		open = false
		clearTimeout(closeFallback)
		clearTimeout(addedTimer)
		closing = null
		closed()
	}

	// A reload keeps the editor's history entry but not page.state or the design, so the next Back
	// would land on this product again: step off the entry now.
	$effect(() => {
		if (!framed() && history.state?.['sveltekit:states']?.customizerOpen) history.back()
	})

	// The entry's own state: SvelteKit updates page.state for another page only once that page has
	// loaded. Shut after the event: the bag drawer closes itself on any popstate it sees while open.
	function onpopstate(e: PopStateEvent) {
		if (!e.state?.['sveltekit:states']?.customizerOpen) setTimeout(shut)
	}

	function close(): Promise<void> {
		if (!open) return Promise.resolve()
		if (framed()) {
			replaceState('', { ...page.state, customizerOpen: false })
			shut()
			return Promise.resolve()
		}
		closing ??= new Promise<void>((resolve) => {
			closed = resolve
			closeFallback = setTimeout(shut, 500)
			history.back()
		})
		return closing
	}

	let panel = $state<Panel | null>(null)
	let previewing = $state(false)
	let zoom = $state(1)
	let announcement = $state('')
	let loadError = $state(false)

	type Status = { state: 'idle' } | { state: 'saving' } | { state: 'error'; message: string }
	let status = $state<Status>({ state: 'idle' })

	const selected = $derived(designer.selected)
	const softPhoto = $derived(selected?.type === 'image' ? designer.lowResPhotos[selected.upload_id] : undefined)

	// A design saved once is added again as it is; an engraving is keyed by its words and fonts.
	const designIds = new SvelteMap<Draft | string, Record<string, { id: string; charge: number }>>()
	const designKey = $derived<Draft | string>(engraves ? JSON.stringify(engraving) : designer.draft)
	const saved = $derived(designIds.get(designKey)?.[variantId])
	// Once saved, the design costs what the engine said; the bag line will hold the same.
	const total = $derived(designedTotal(bumpTotal(unitPrice, picked), saved ? saved.charge : sumCharges(charges), addOnsTotal))
	const price = $derived(unitPrice > 0 ? formatPrice(total, currency) : '')
	const reusable = $derived(saved?.id)
	const lineOf = (cart: any, designId: string) => cart?.lineItems?.find((l: { designId?: string }) => l.designId === designId)
	const bagButton = $derived(status.state === 'saving' ? 'saving' : reusable && lineOf(cartState?.cart, reusable) ? 'added' : 'add')

	function announce(message: string) {
		announcement = ''
		queueMicrotask(() => (announcement = message))
	}

	const images = new Map<string, CanvasImageSource>()

	// Every picture the editor draws for this variant: each side's mockup in its colour, overlays and
	// template frames, or each engraving position's photo. Another variant loads only what it lacks.
	const neededUrls = (variant: string) =>
		engraves
			? setup.positions.map((p) => p.photo.url)
			: [
					...setup.sides.flatMap((s) => [mockupFor(s, variant).url, s.overlayUrl]),
					...setup.templates.map((t) => t.frame?.url)
				].filter((u): u is string => !!u)

	async function loadPictures() {
		loadError = false
		try {
			const missing = [...new Set(neededUrls(variantId))].filter((u) => !images.has(u))
			const [loaded, stickers] = await Promise.all([
				Promise.all(missing.map(async (u) => [u, await loadPicture(u)] as const)),
				designer.pictures ? Promise.resolve(null) : Promise.all(setup.stickers.map(async (s) => [s.id, await loadPicture(s.url)] as const))
			])
			for (const [u, img] of loaded) images.set(u, img)
			designer.pictures = { images, photos: designer.photos, stickers: stickers ? new Map(stickers) : designer.pictures!.stickers }
			designer.redraws++
		} catch {
			loadError = true
		}
	}

	$effect(() => {
		if (!open) return
		void variantId
		untrack(() => {
			if (!designer.pictures) designer.fontsReady = loadFonts(setup).then(() => void designer.redraws++)
			if (!designer.pictures || neededUrls(variantId).some((u) => !images.has(u))) loadPictures()
		})
	})

	$effect(() => {
		if (!open) untrack(() => designer.prune())
	})

	let destroyed = false
	let home = ''

	$effect(() => {
		home = location.pathname
		return () => {
			destroyed = true
			shut()
			designer.dispose()
		}
	})

	// A link changes the address only once its page has loaded, so a page still loading counts as gone.
	const onThisPage = () => !destroyed && location.pathname === home && (navigating.to?.url.pathname ?? home) === home

	function togglePanel(p: Panel) {
		previewing = false
		panel = panel === p ? null : p
	}

	function undo() {
		designer.undo()
		announce('Undone')
	}

	function redo() {
		designer.redo()
		announce('Redone')
	}

	function shortcuts(e: KeyboardEvent) {
		if ((e.target as HTMLElement).closest('input, textarea, select')) return
		const mod = e.ctrlKey || e.metaKey
		const key = e.key.toLowerCase()
		if (mod && key === 'z') {
			e.preventDefault()
			if (e.shiftKey) redo()
			else undo()
		} else if (mod && key === 'y') {
			e.preventDefault()
			redo()
		}
	}

	const ZOOMS = [1, 1.25, 1.5, 2, 3]
	const zoomBy = (by: 1 | -1) => (zoom = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoom) + by))])

	let fileInput = $state<HTMLInputElement>()
	let slotTarget: string | undefined
	let slotError = $state('')

	function chooseSlotPhoto(slot: string) {
		slotTarget = slot
		slotError = ''
		fileInput?.click()
	}

	async function slotChosen(e: Event) {
		const input = e.currentTarget as HTMLInputElement
		const file = input.files?.[0]
		input.value = ''
		if (!file) return
		slotError = await addPhotoFile(designer, file, slotTarget)
		announce(slotError || 'Photo added')
	}

	/** Saves the shopper's design as it stands, and answers its id and the charge the engine set. */
	async function saveCurrent(variant: string): Promise<{ id: string; charge: number }> {
		if (engraves) {
			await designer.fontsReady
			const out = await saveEngraving(setup, variant, engraving, images)
			return { id: out.designId, charge: out.charge?.amount ?? 0 }
		}
		const pictures = designer.pictures!
		const problem = wordsProblem(setup, designer.draft)
		if (problem) throw new ShopperError(problem)
		await designer.fontsReady
		const words = Object.values(designer.draft.sides).flatMap((d) => d.layers.filter((l): l is TextLayer => l.type === 'text'))
		await loadGlyphs({ fonts: designer.surface?.fonts ?? setup.fonts }, words)
		const out = await savePrint(setup, designer.draft, variant, pictures)
		return { id: out.designId, charge: out.charge?.amount ?? 0 }
	}

	/** An add-on made to the design: the design laid onto the add-on's print area and saved for its own product. */
	async function saveAddOn(pick: DesignedPick, pictures: Pictures): Promise<string> {
		const source = addOnSource(setup, designer.draft, designer.side)
		const side = pick.setup.sides[0]
		if (!source || !side) throw new ShopperError('The add-on could not take your design.')
		const doc = fitDesign(designer.draft.sides[source.key], source.printArea, side.printArea, pick.fit)
		const draft: Draft = { template: null, sides: { [side.key]: doc } }
		const addOnImages = new Map(images)
		for (const u of [mockupFor(side, pick.option.variantId).url, side.overlayUrl].filter((x): x is string => !!x)) {
			if (!addOnImages.has(u)) addOnImages.set(u, await loadPicture(u))
		}
		const out = await savePrint(pick.setup, draft, pick.option.variantId, { ...pictures, images: addOnImages })
		return out.designId
	}

	const showBag = () => {
		if (onThisPage() && cartState) cartState.isOpen = true
	}

	let notice = $state('')

	async function addToBag(variant: string, shownPrice: number) {
		const pictures = designer.pictures
		if ((!pictures && !engraves) || status.state === 'saving') return
		designer.endGesture()
		status = { state: 'saving' }
		notice = ''
		try {
			const key = designKey
			const bag = cartService as unknown as {
				addToCart: (q: Record<string, unknown>) => Promise<any>
				addAddOn?: (q: Record<string, unknown>) => Promise<any>
				getCartByCartId: (cartId: string) => Promise<any>
			}
			const cartId = cartState?.retrieveCartId() || cartState?.cart?.id
			const reuse = saved
			let cart = reuse && cartId ? await bag.getCartByCartId(cartId) : null
			const design = reuse ?? (await saveCurrent(variant))
			designIds.set(key, { ...designIds.get(key), [variant]: design })
			// The engine adds the charges up: a sum other than the one shown is shown first, and the
			// next press adds the design at it.
			const estimate = sumCharges(charges)
			if (!reuse && Math.abs(design.charge - estimate) > 0.004) {
				notice = design.charge > 0 ? `Personalising this costs ${formatPrice(design.charge, currency)} now. Press Add to bag to add it at that price.` : 'Personalising this is now free. Press Add to bag to add it.'
				status = { state: 'idle' }
				announce(notice)
				return
			}
			if (!lineOf(cart, design.id)) {
				cart = await bag.addToCart({ cartId: cartState?.cart?.id || null, productId: setup.productId, variantId: variant, qty: 1, designId: design.id })
			}
			if (!lineOf(cart, design.id)) throw new Error('The bag came back without the design')
			if (cartState) cartState.cart = cart
			for (const pick of designedPicks) {
				try {
					if (!pictures || typeof bag.addAddOn !== 'function') throw new Error('no add-ons')
					const designId = await saveAddOn(pick, pictures)
					const next = await bag.addAddOn({ addOnId: pick.option.id, designId })
					if (next && cartState) cartState.cart = next
				} catch (err) {
					notice = `${pick.option.title} could not be added with your design. ${shopperMessage(err, 'Please try adding it again.')}`
				}
			}
			designedPicks = []
			await addPicks(setup.productId, cartState)
			fireGTagEvent('add_to_cart', { items: [{ ...product, qty: 1 }], total: shownPrice, qty: 1, user: { id: userState?.user?.id } })
			status = { state: 'idle' }
			if (!onThisPage()) return
			if (!open) return showBag()
			announce('Your design is in your bag')
			if (notice) return
			addedTimer = setTimeout(() => close().then(showBag), 900)
		} catch (err) {
			status = { state: 'error', message: shopperMessage(err, 'Your design could not be added to your bag. Please try again.', TOO_LARGE) }
		}
	}
</script>

{#snippet bar(label: string, onclick: () => void, Icon: typeof Type, disabled = false, pressed: boolean | undefined = undefined, keys?: string)}
	<Button
		variant="plain"
		size="icon"
		aria-label={label}
		aria-pressed={pressed}
		aria-keyshortcuts={keys}
		{disabled}
		{onclick}
		class="motion-press shrink-0 rounded-md hover:bg-muted {pressed ? 'bg-muted text-primary' : ''}"
	>
		<Icon aria-hidden="true" />
	</Button>
{/snippet}

<svelte:window {onpopstate} />

<DialogPrimitive.Root
	bind:open={
		() => open,
		(next) => {
			if (!next) close()
		}
	}
>
	<DialogPrimitive.Portal>
		<DialogPrimitive.Overlay
			class="fixed inset-0 z-modal bg-foreground/40 data-[state=closed]:duration-exit data-[state=open]:duration-panel data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
		/>
		<DialogPrimitive.Content
			data-testid="customizer"
			class="fixed inset-0 z-modal flex flex-col overflow-hidden bg-background data-[state=closed]:duration-exit data-[state=open]:duration-panel data-[state=closed]:ease-exit data-[state=open]:ease-standard data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:slide-in-from-bottom-4 md:inset-6 md:mx-auto md:max-w-6xl md:rounded-xl md:border md:shadow-z-10"
			onkeydown={shortcuts}
		>
			<header class="flex h-14 shrink-0 items-center gap-1 border-b px-2">
				<DialogPrimitive.Close
					class="motion-press flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-muted md:size-9"
					aria-label="Close the editor"
				>
					<X class="size-5" aria-hidden="true" />
				</DialogPrimitive.Close>
				<DialogPrimitive.Title class="min-w-0 flex-1 truncate px-1 text-sm font-semibold text-foreground {engraves ? '' : 'max-sm:sr-only'}"
					>{engraves ? 'Engrave yours' : setup.required ? 'Design yours' : 'Personalise'}</DialogPrimitive.Title
				>
				{#if engraves}
					<DialogPrimitive.Description class="sr-only">
						Type the words a line at a time, pick a font and where they go, then add your piece to your bag.
					</DialogPrimitive.Description>
				{:else}
					<span class="flex-1 sm:hidden" aria-hidden="true"></span>
					<DialogPrimitive.Description class="sr-only">
						Add a photo, words, shapes or stickers, then add your design to your bag. Arrow keys move the selected layer, plus and minus resize it, the
						bracket keys turn it, and Delete removes it.
					</DialogPrimitive.Description>
					{@render bar('Undo', undo, Undo2, !designer.canUndo)}
					{@render bar('Redo', redo, Redo2, !designer.canRedo)}
					<div class="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true"></div>
					{@render bar('Zoom out', () => zoomBy(-1), Minus, zoom === ZOOMS[0])}
					<span class="w-11 text-center text-xs font-medium tabular-nums text-foreground max-[379px]:hidden" aria-live="polite">{Math.round(zoom * 100)}%</span>
					{@render bar('Zoom in', () => zoomBy(1), Plus, zoom === ZOOMS.at(-1))}
					{@render bar('Preview', () => ((previewing = !previewing), (panel = null)), Eye, false, previewing)}
				{/if}
			</header>

			{#if engraves}
				<Engraver {setup} bind:engraving images={designer.pictures?.images ?? null} {variantId} {currency} {announce} />
			{:else}
			<div class="flex min-h-0 flex-1 flex-col md:flex-row">
				<nav
					class="order-3 flex shrink-0 overflow-x-auto border-t md:order-1 md:w-24 md:flex-col md:overflow-y-auto md:border-r md:border-t-0"
					aria-label="Tools"
				>
					{#each tools as t (t.panel)}
						{@const Icon = t.icon}
						<button
							type="button"
							class="motion-press flex min-h-14 min-w-11 flex-auto flex-col items-center justify-center gap-1 px-1 py-1.5 text-xs transition-colors hover:bg-muted md:flex-none md:py-3 {panel ===
							t.panel
								? 'bg-muted font-semibold text-primary'
								: 'text-foreground'}"
							aria-pressed={panel === t.panel}
							onclick={() => togglePanel(t.panel)}
						>
							<Icon class="size-5" aria-hidden="true" />
							{t.label}
						</button>
					{/each}
				</nav>

				{#if panel && !previewing}
					<section
						class="order-2 max-h-56 shrink-0 overflow-y-auto border-t md:max-h-none md:w-80 md:border-r md:border-t-0"
						aria-label={tools.find((t) => t.panel === panel)?.label}
						transition:fly={{ y: 12 }}
					>
						{#key panel}
							<Tools {designer} {panel} {announce} />
						{/key}
					</section>
				{/if}

				<div class="order-1 flex min-h-0 flex-1 flex-col md:order-3">
					<Sides {designer} {currency} {announce} />
					{#if loadError}
						<div class="flex flex-1 flex-col items-center justify-center gap-3 bg-muted p-6 text-center" role="alert" in:fade>
							<p class="text-sm text-foreground">The editor could not load this product's pictures.</p>
							<Button variant="outline" onclick={loadPictures}>Try again</Button>
						</div>
					{:else}
						<Stage {designer} {zoom} {previewing} {emptyHint} onaddphoto={() => togglePanel('upload')} onslotphoto={chooseSlotPhoto} />
					{/if}
					{#if slotError}
						<p class="border-t px-3 py-2 text-sm text-destructive" role="alert" transition:fly={{ y: 4 }}>{slotError}</p>
					{/if}

					{#if selected && !previewing}
						{@const name = layerLabel(selected)}
						<div class="flex shrink-0 flex-col gap-1 border-t px-3 py-1.5" data-testid="customizer-layer-bar" transition:fly={{ y: 8 }}>
							<div class="flex items-center gap-1">
								<div class="flex min-w-0 flex-1 items-center gap-1 max-sm:hidden">
									<p class="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{name}</p>
									{#if selected.type === 'text' && panel !== 'text'}
										<Button variant="outline" size="sm" class="h-9" onclick={() => (panel = 'text')}>Edit words</Button>
									{/if}
								</div>
								<div class="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
									{@render bar(
										`Make ${name} smaller`,
										() => designer.resize(selected.id, 1 / SIZE_STEP),
										Shrink,
										!canResize(selected, 1 / SIZE_STEP),
										undefined,
										'-'
									)}
									{@render bar(`Make ${name} bigger`, () => designer.resize(selected.id, SIZE_STEP), Expand, false, undefined, 'Plus')}
									{@render bar(`Turn ${name} left`, () => designer.turn(selected.id, -TURN_STEP), RotateCcw, false, undefined, '[')}
									{@render bar(`Turn ${name} right`, () => designer.turn(selected.id, TURN_STEP), RotateCw, false, undefined, ']')}
									<div class="mx-0.5 hidden h-6 w-px bg-border sm:block" aria-hidden="true"></div>
									{@render bar(`Move ${name} up`, () => designer.move(selected.id, 'up'), ArrowUp, designer.doc.layers.at(-1)?.id === selected.id)}
									{@render bar(`Move ${name} down`, () => designer.move(selected.id, 'down'), ArrowDown, designer.doc.layers[0]?.id === selected.id)}
									{@render bar(`Delete ${name}`, () => (designer.remove(selected.id), announce('Deleted')), Trash2, false, undefined, 'Delete')}
								</div>
							</div>
							{#if softPhoto}
								<p class="text-xs text-muted-foreground" data-testid="customizer-soft-photo">
									This photo is {softPhoto.width} × {softPhoto.height} pixels and may print soft. A photo at least {setup.minPhotoPx} pixels on its shorter
									side prints sharp.
								</p>
							{/if}
						</div>
					{/if}
				</div>
			</div>
			<input bind:this={fileInput} type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" onchange={slotChosen} />
			<AddOns {designer} productId={setup.productId} slug={String(product?.slug ?? '')} {currency} bind:picks={designedPicks} {announce} />
			{/if}

			<footer class="flex shrink-0 flex-col gap-2 border-t p-3 md:flex-row md:items-center md:justify-end">
				{#if status.state === 'error'}
					<p class="text-sm text-destructive md:mr-auto" role="alert" in:fly={{ y: 4 }}>{status.message}</p>
				{:else if notice}
					<p class="text-sm text-foreground md:mr-auto" role="status" in:fly={{ y: 4 }} data-testid="customizer-notice">{notice}</p>
				{/if}
				{#if charges.length}
					<p class="cz-charges flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground md:mr-auto" data-testid="customizer-charges">
						{#each charges as c (c.key)}
							<span class="whitespace-nowrap" in:fade>{c.label} <span class="tabular-nums text-foreground">+{formatPrice(c.amount, currency)}</span></span>
						{/each}
					</p>
				{/if}
				<Button
					data-testid="customizer-add-to-bag"
					size="lg"
					class="edp-atc h-11 w-full gap-2 text-sm font-semibold md:w-auto md:min-w-72 {bagButton === 'added'
						? 'bg-success text-success-foreground hover:bg-success'
						: ''}"
					disabled={empty || !designer.pictures || bagButton !== 'add'}
					aria-busy={bagButton === 'saving'}
					onclick={() => addToBag(variantId, total)}
				>
					{#key bagButton}
						<span class="inline-flex items-center gap-2" in:fade>
							{#if bagButton === 'saving'}
								<Spinner label="Saving your design" />
								<span>Saving your design…</span>
							{:else if bagButton === 'added'}
								<Check class="motion-pop-in h-4 w-4" aria-hidden="true" />
								<span>Added</span>
							{:else}
								<ShoppingBag class="h-4 w-4" aria-hidden="true" />
								<span>Add to bag</span>
								{#if price}
									{#key bump}
										<span class="cz-price tabular-nums" aria-hidden="true" data-testid="customizer-price">· {price}</span>
									{/key}
									<span class="sr-only">for {price}</span>
								{/if}
							{/if}
						</span>
					{/key}
				</Button>
			</footer>

			<p class="sr-only" aria-live="polite" data-testid="customizer-announcement">{announcement}</p>
		</DialogPrimitive.Content>
	</DialogPrimitive.Portal>
</DialogPrimitive.Root>

<style>
	.cz-price {
		display: inline-block;
		animation: cz-bump var(--motion-emphasis, 240ms) var(--motion-ease, ease-out);
	}
	@keyframes cz-bump {
		40% {
			transform: scale(1.12);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cz-price {
			animation: none;
		}
	}
</style>
