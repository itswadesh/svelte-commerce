<script lang="ts">
	import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Ban, Circle, Heart, ImageUp, LayoutTemplate, Palette, Square, Star, Trash2 } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { Textarea } from '$lib/components/ui/textarea'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade, slide } from '$lib/motion'
	import {
		centredBox,
		layerId,
		layerLabel,
		SHAPE_NAMES,
		PRINT_COLOURS,
		type Align,
		type Panel,
		type ShapeKind,
		type ShapeLayer,
		type TextLayer
	} from './document'
	import { slotFontSize, textBox } from './draw'
	import { countChars, textProblem } from './engraving'
	import { addPhotoFile } from './photos'
	import { radioTab, roveRadios } from './radio'
	import { loadGlyphs } from './service'
	import type { Designer } from './designer.svelte'

	type Props = { designer: Designer; panel: Panel; announce: (message: string) => void }
	let { designer, panel, announce }: Props = $props()

	const setup = $derived(designer.setup)
	const surface = $derived(designer.surface!)
	const area = $derived(surface.printArea)
	const selected = $derived(designer.selected)
	const selectedText = $derived(selected?.type === 'text' ? selected : undefined)
	const selectedShape = $derived(selected?.type === 'shape' ? selected : undefined)

	let measurer: CanvasRenderingContext2D | undefined
	const measure = (layer: Pick<TextLayer, 'text' | 'font' | 'font_size'>) => {
		measurer ??= document.createElement('canvas').getContext('2d')!
		return textBox(measurer, layer, surface)
	}

	// The template's box the selected words fill, if any: its font, colour and size, at most its characters.
	const box = $derived(selectedText?.slot ? surface.template?.textSlots.find((s) => s.id === selectedText.slot) : undefined)
	const wordsFont = (key: string) => surface.fonts.find((f) => f.key === key)
	let wordsError = $state('')

	function checkWords(text: string, fontKey: string, most: number) {
		const font = wordsFont(fontKey)
		if (countChars(text) > most) return `These words are ${countChars(text)} characters; they take ${most}.`
		const problem = setup.version === 2 && font ? textProblem(text, font, true) : ''
		return problem ? problem.charAt(0).toUpperCase() + problem.slice(1) + '.' : ''
	}

	let fileInput = $state<HTMLInputElement>()
	let uploading = $state(false)
	let uploadError = $state('')

	async function choose(e: Event) {
		const input = e.currentTarget as HTMLInputElement
		const file = input.files?.[0]
		input.value = ''
		if (!file) return
		uploading = true
		uploadError = ''
		uploadError = await addPhotoFile(designer, file)
		if (!uploadError) announce('Photo added')
		uploading = false
	}

	let draft = $state('')
	let font = $state('')
	let colour = $state(PRINT_COLOURS[0].hex)
	let align = $state<Align>('center')
	let editedGlyphs = Promise.resolve()
	const currentFont = $derived(selectedText?.font ?? (font || setup.fonts[0]?.key || ''))
	const currentColour = $derived(selectedText?.color ?? selectedShape?.color ?? colour)

	let addingWords = $state(false)

	async function addWords() {
		const submitted = draft
		const text = submitted.trim()
		if (!text || addingWords) return
		wordsError = checkWords(text, currentFont, 200)
		if (wordsError) return
		addingWords = true
		try {
			await designer.fontsReady
			const words = { text, font: currentFont, font_size: Math.round(area.height / 14) }
			await loadGlyphs(surface, [words])
			const box = measure(words)
			const fitted = Math.min(1, (area.width * 0.9) / box.width)
			const font_size = words.font_size * fitted
			const size = measure({ ...words, font_size })
			designer.add({
				id: layerId('text'),
				type: 'text',
				...words,
				font_size,
				color: colour,
				align,
				rotation: 0,
				opacity: 1,
				...centredBox(area, size.width / size.height, size.width / area.width)
			})
			if (draft === submitted) draft = ''
			announce('Words added')
		} finally {
			addingWords = false
		}
	}

	function rewriteKeepingCentre(layer: TextLayer, patch: Partial<TextLayer>, live = false) {
		const next = { ...layer, ...patch }
		const slot = layer.slot ? surface.template?.textSlots.find((s) => s.id === layer.slot) : undefined
		if (slot) {
			// Words in a box keep the box and its size, smaller only where they would overflow it.
			measurer ??= document.createElement('canvas').getContext('2d')!
			const font_size = slotFontSize(measurer, next, slot, slot.fontSize, surface)
			const fitted = { ...patch, font_size, x: slot.x, y: slot.y, width: slot.width, height: slot.height }
			if (live) designer.updateLive(layer.id, fitted)
			else designer.update(layer.id, fitted)
			return
		}
		const size = measure(next)
		const resized = { ...patch, x: layer.x + (layer.width - size.width) / 2, y: layer.y + (layer.height - size.height) / 2, ...size }
		if (live) designer.updateLive(layer.id, resized)
		else designer.update(layer.id, resized)
	}

	function setColour(hex: string) {
		colour = hex
		if (selectedText) rewriteKeepingCentre(selectedText, { color: hex })
		else if (selectedShape) designer.update(selectedShape.id, { color: hex })
	}

	function setAlign(value: Align) {
		align = value
		if (selectedText) designer.update(selectedText.id, { align: value })
	}

	function pickTemplate(id: string | null) {
		designer.useTemplate(id)
		const t = setup.templates.find((x) => x.id === id)
		announce(t ? `${t.name} template on the ${t.side === surface.key ? surface.label.toLowerCase() : t.side}` : 'Template removed')
	}

	function addShape(shape: ShapeKind) {
		const layer: ShapeLayer = { id: layerId('shape'), type: 'shape', shape, color: colour, rotation: 0, opacity: 1, ...centredBox(area, 1, 0.3) }
		designer.add(layer)
		announce(`${SHAPE_NAMES[shape]} added`)
	}

	function addSticker(sticker: (typeof setup.stickers)[number]) {
		designer.add({
			id: layerId('sticker'),
			type: 'sticker',
			sticker_media_id: sticker.id,
			rotation: 0,
			opacity: 1,
			...centredBox(area, sticker.width / sticker.height, 0.35)
		})
		announce('Sticker added')
	}

	const SHAPES: { shape: ShapeKind; icon: typeof Square }[] = [
		{ shape: 'rect', icon: Square },
		{ shape: 'circle', icon: Circle },
		{ shape: 'heart', icon: Heart },
		{ shape: 'star', icon: Star }
	]
	const ALIGNS: { value: Align; label: string; icon: typeof AlignLeft }[] = [
		{ value: 'left', label: 'Align left', icon: AlignLeft },
		{ value: 'center', label: 'Align centre', icon: AlignCenter },
		{ value: 'right', label: 'Align right', icon: AlignRight }
	]
	const layersTopFirst = $derived([...designer.doc.layers].reverse())
</script>

{#snippet swatches(current: string | undefined, pick: (hex: string) => void, label: string)}
	<fieldset class="flex flex-col gap-2">
		<legend class="mb-2 text-xs font-semibold text-foreground">{label}</legend>
		<div class="flex flex-wrap items-center gap-2">
			{#each PRINT_COLOURS as swatch (swatch.hex)}
				<button
					type="button"
					class="cz-swatch motion-press size-9 rounded-full border max-md:size-11 {current === swatch.hex
						? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
						: ''}"
					style="background-color:{swatch.hex}"
					aria-label={swatch.name}
					aria-pressed={current === swatch.hex}
					onclick={() => pick(swatch.hex)}
				></button>
			{/each}
			<label class="relative flex size-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border max-md:size-11">
				<span class="sr-only">Another colour</span>
				<input
					type="color"
					class="absolute inset-0 size-full cursor-pointer opacity-0"
					value={current ?? '#000000'}
					onchange={(e) => pick(e.currentTarget.value)}
				/>
				<Palette class="size-5 text-foreground" aria-hidden="true" />
			</label>
		</div>
	</fieldset>
{/snippet}

<div class="flex flex-col gap-4 p-4" in:slide>
	{#if panel === 'upload'}
		<h3 class="text-sm font-semibold text-foreground">Photo</h3>
		<p class="text-sm text-muted-foreground" data-testid="customizer-consent">{setup.consent}</p>
		<input bind:this={fileInput} type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" onchange={choose} />
		<Button class="h-11 w-full gap-2 font-semibold md:h-10" disabled={uploading} aria-busy={uploading} onclick={() => fileInput?.click()}>
			{#if uploading}
				<Spinner label="Uploading your photo" />
				<span>Uploading…</span>
			{:else}
				<ImageUp aria-hidden="true" />
				<span>Choose a photo</span>
			{/if}
		</Button>
		{#if uploadError}
			<p class="text-sm text-destructive" role="alert" transition:slide>{uploadError}</p>
		{/if}
	{:else if panel === 'text'}
		<h3 class="text-sm font-semibold text-foreground">{selectedText ? 'Edit words' : 'Words'}</h3>
		{@const most = box?.maxChars ?? 200}
		{@const typed = selectedText?.text ?? draft}
		<label class="flex flex-col gap-1.5 text-xs font-semibold text-foreground">
			<span class="flex items-baseline justify-between gap-2">
				<span>{box ? 'Words in this box' : 'Your words'}</span>
				{#if box}
					<span class="tabular-nums font-normal {countChars(typed) > most ? 'text-destructive' : 'text-muted-foreground'}" data-testid="customizer-words-count"
						>{countChars(typed)}/{most}</span
					>
				{/if}
			</span>
			{#if selectedText}
				<Textarea
					rows={2}
					value={selectedText.text}
					aria-invalid={!!wordsError}
					aria-describedby={wordsError ? 'cz-words-error' : undefined}
					oninput={(e) => {
						const text = e.currentTarget.value
						wordsError = checkWords(text, selectedText.font, most)
						if (!text.trim() || wordsError) return
						rewriteKeepingCentre(selectedText, { text }, true)
						editedGlyphs = loadGlyphs(surface, [{ ...selectedText, text }]).then(() => {
							if (selectedText?.text === text) rewriteKeepingCentre(selectedText, {}, true)
						})
					}}
					onchange={() => editedGlyphs.then(() => designer.endGesture())}
					class="text-base font-normal md:text-sm"
				/>
			{:else}
				<Textarea
					rows={2}
					bind:value={draft}
					aria-invalid={!!wordsError}
					aria-describedby={wordsError ? 'cz-words-error' : undefined}
					oninput={() => (wordsError = checkWords(draft.trim(), currentFont, 200))}
					class="text-base font-normal md:text-sm"
				/>
			{/if}
		</label>
		{#if wordsError}
			<p id="cz-words-error" class="text-sm text-destructive" role="alert" transition:slide data-testid="customizer-words-error">{wordsError}</p>
		{/if}
		{#if box}
			<p class="text-xs text-muted-foreground">In {box.font.family}, as the template sets it.</p>
		{:else}
		<label class="flex flex-col gap-1.5 text-xs font-semibold text-foreground">
			Font
			<select
				class="h-11 w-full rounded-md border border-input bg-background px-3 text-base font-normal md:h-10 md:text-sm"
				value={currentFont}
				onchange={async (e) => {
					font = e.currentTarget.value
					await designer.fontsReady
					if (selectedText) await loadGlyphs(surface, [{ ...selectedText, font }])
					if (selectedText) rewriteKeepingCentre(selectedText, { font })
					wordsError = checkWords(selectedText?.text ?? draft.trim(), font, 200)
				}}
			>
				{#each setup.fonts as f (f.key)}
					<option value={f.key}>{f.family}</option>
				{/each}
			</select>
		</label>
		{/if}
		{@render swatches(currentColour, setColour, 'Colour')}
		<div class="flex items-center gap-2" role="group" aria-label="Alignment">
			{#each ALIGNS as a (a.value)}
				{@const Icon = a.icon}
				{@const on = (selectedText?.align ?? align) === a.value}
				<Button
					variant="outline"
					size="icon"
					aria-label={a.label}
					aria-pressed={on}
					class={on ? 'border-primary text-primary' : ''}
					onclick={() => setAlign(a.value)}
				>
					<Icon aria-hidden="true" />
				</Button>
			{/each}
		</div>
		{#if !selectedText}
			<Button class="h-11 w-full gap-2 font-semibold md:h-10" disabled={!draft.trim() || addingWords || !!wordsError} aria-busy={addingWords} onclick={addWords}>
				{#key addingWords}
					<span class="inline-flex items-center gap-2" in:fade>
						{#if addingWords}
							<Spinner label="Adding your words" />
							<span>Adding…</span>
						{:else}
							Add words
						{/if}
					</span>
				{/key}
			</Button>
		{/if}
	{:else if panel === 'shapes'}
		<h3 class="text-sm font-semibold text-foreground">Shapes</h3>
		<div class="grid grid-cols-4 gap-2">
			{#each SHAPES as s (s.shape)}
				{@const Icon = s.icon}
				<button
					type="button"
					class="motion-press flex h-14 flex-col items-center justify-center gap-1 rounded-md border text-xs text-foreground transition-colors hover:bg-muted"
					onclick={() => addShape(s.shape)}
				>
					<Icon class="size-5" aria-hidden="true" />
					{SHAPE_NAMES[s.shape]}
				</button>
			{/each}
		</div>
		{@render swatches(currentColour, setColour, selectedShape ? 'Colour of this shape' : 'Colour')}
	{:else if panel === 'background'}
		<h3 class="text-sm font-semibold text-foreground">Background</h3>
		{@render swatches(designer.doc.background, (hex) => designer.background(hex), 'Colour')}
		<Button variant="outline" class="h-11 md:h-10" disabled={!designer.doc.background} onclick={() => designer.background(null)}>No background</Button
		>
	{:else if panel === 'stickers'}
		<h3 class="text-sm font-semibold text-foreground">Stickers</h3>
		<div class="grid grid-cols-4 gap-2">
			{#each setup.stickers as sticker, i (sticker.id)}
				<button
					type="button"
					class="motion-press flex aspect-square items-center justify-center rounded-md border p-2 transition-colors hover:bg-muted"
					aria-label="Add sticker {i + 1}"
					onclick={() => addSticker(sticker)}
				>
					<img src={sticker.url} alt="" width={sticker.width} height={sticker.height} class="h-full w-full object-contain" loading="lazy" />
				</button>
			{/each}
		</div>
	{:else if panel === 'templates'}
		<h3 class="text-sm font-semibold text-foreground">Templates</h3>
		<p class="text-sm text-muted-foreground">Pick one, add your photo to its boxes and change its words.</p>
		<div class="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Templates" tabindex="-1" onkeydown={roveRadios}>
			{#each setup.templates as t, i (t.id)}
				{@const on = designer.draft.template === t.id}
				<button
					type="button"
					role="radio"
					aria-checked={on}
					tabindex={radioTab(on, i, !!designer.draft.template)}
					class="cz-template motion-press flex min-h-11 flex-col items-center gap-1.5 rounded-md border p-2 text-xs font-medium text-foreground transition-colors hover:bg-muted {on
						? 'border-primary ring-1 ring-primary'
						: ''}"
					data-testid="customizer-template"
					onclick={() => pickTemplate(t.id)}
				>
					{#if t.frame}
						<img src={t.frame.url} alt="" width={t.frame.width} height={t.frame.height} class="aspect-[4/5] w-full rounded-sm bg-muted object-contain" loading="lazy" />
					{:else}
						<LayoutTemplate class="size-8 text-muted-foreground" aria-hidden="true" />
					{/if}
					<span class="truncate">{t.name}</span>
				</button>
			{/each}
		</div>
		{#if designer.draft.template}
			<Button variant="outline" class="h-11 gap-2 md:h-10" onclick={() => pickTemplate(null)}>
				<Ban aria-hidden="true" />
				No template
			</Button>
		{/if}
	{:else if panel === 'layers'}
		<h3 class="text-sm font-semibold text-foreground">Layers</h3>
		{#if layersTopFirst.length}
			<ol class="flex flex-col gap-1" aria-label="Layers, top first">
				{#each layersTopFirst as layer, i (layer.id)}
					{@const on = layer.id === designer.selectedId}
					<li class="flex items-center gap-1 rounded-md border {on ? 'border-primary' : ''}">
						<button
							type="button"
							class="min-h-11 flex-1 truncate px-3 text-left text-sm text-foreground md:min-h-9"
							aria-pressed={on}
							onclick={() => (designer.selectedId = layer.id)}
						>
							{layerLabel(layer)}
						</button>
						<Button
							variant="plain"
							size="icon"
							aria-label="Move {layerLabel(layer)} up"
							disabled={i === 0}
							onclick={() => designer.move(layer.id, 'up')}
						>
							<ArrowUp aria-hidden="true" />
						</Button>
						<Button
							variant="plain"
							size="icon"
							aria-label="Move {layerLabel(layer)} down"
							disabled={i === layersTopFirst.length - 1}
							onclick={() => designer.move(layer.id, 'down')}
						>
							<ArrowDown aria-hidden="true" />
						</Button>
						<Button variant="plain" size="icon" aria-label="Delete {layerLabel(layer)}" onclick={() => designer.remove(layer.id)}>
							<Trash2 aria-hidden="true" />
						</Button>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="text-sm text-muted-foreground">Nothing added yet.</p>
		{/if}
	{/if}
</div>
