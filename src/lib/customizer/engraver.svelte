<script lang="ts">
	// Engraving (D630): the words a line at a time, a font from chips that each show the words in it,
	// and a place from the merchant's positions; drawn live on that position's own close-up photo,
	// or cut into the piece's 3D model at its anchor where it has one, the view turned to read them.
	// The engine's checks run as the shopper types, so a refused character or a line too long is
	// said beside its field.
	import { untrack, type Component } from 'svelte'
	import { page } from '$app/state'
	import { Box as BoxIcon } from '@lucide/svelte'
	import { formatPrice } from '$lib/utils/price'
	import { fade } from '$lib/motion'
	import { pickView, type ProductView } from '$lib/product/views-3d'
	import type { CustomizerSetup, Position } from './document'
	import { backingScale, drawEngraving } from './draw'
	import { checkEngraving, countChars, fieldMessage, trimLine, viewerEngravings } from './engraving'
	import { radioTab, roveRadios } from './radio'
	import type { Engraving } from './save'

	type Props = {
		setup: CustomizerSetup
		engraving: Engraving
		images: Map<string, CanvasImageSource> | null
		variantId: string
		currency: string
		announce: (message: string) => void
	}

	let { setup, engraving = $bindable(), images, variantId, currency, announce }: Props = $props()
	// A face, or a subset of it such as Devanagari, arriving later draws the words again.
	let redraws = $state(0)
	$effect(() => {
		const redraw = () => redraws++
		document.fonts.addEventListener('loadingdone', redraw)
		return () => document.fonts.removeEventListener('loadingdone', redraw)
	})

	let active = $state(untrack(() => setup.positions[0]?.key ?? ''))
	const position = $derived(setup.positions.find((p) => p.key === active) ?? setup.positions[0])
	const fontKey = $derived(engraving.fonts[position.key] ?? position.fonts[0]?.key)
	const font = $derived(position.fonts.find((f) => f.key === fontKey) ?? position.fonts[0])
	const fields = $derived(fieldsOf(position))
	const check = $derived(checkEngraving(position, fields, font))
	const errorOf = (i: number) => check.errors.find((e) => e.line === i)

	function fieldsOf(p: Position): string[] {
		const words = engraving.words[p.key] ?? []
		return Array.from({ length: p.maxLines }, (_, i) => words[i] ?? '')
	}

	const hasWords = (p: Position) => (engraving.words[p.key] ?? []).some((l) => trimLine(l) !== '')

	function setLine(i: number, value: string) {
		const next = fieldsOf(position)
		next[i] = value
		engraving.words = { ...engraving.words, [position.key]: next }
		const n = countChars(trimLine(value))
		if (n === position.maxChars) announce(`${position.label}, line ${i + 1}: ${n} of ${n} characters, the most it takes`)
	}

	function pickPosition(p: Position) {
		if (p.key === active) return
		// One place a design: the words go with the shopper to the place they chose.
		if (!setup.multiplePositions) {
			const words = (engraving.words[active] ?? []).slice(0, p.maxLines)
			const { [active]: _, ...rest } = engraving.words
			engraving.words = words.some((l) => trimLine(l)) ? { ...rest, [p.key]: words } : rest
		}
		active = p.key
		announce(`${p.label} chosen`)
	}

	function pickFont(key: string, family: string) {
		engraving.fonts = { ...engraving.fonts, [position.key]: key }
		announce(`${family} chosen`)
	}

	// The 3D view, where the piece has a model with this place's anchor on it.
	const view = $derived(pickView((page.data?.views3d ?? []) as ProductView[], variantId))
	const anchored = $derived(
		view?.kind === 'model' && setup.positions.some((p) => p.anchor && view.model?.anchors?.some((a) => a.name === p.anchor)) ? view : null
	)
	let showing3d = $state(false)
	// A phone without WebGL, or a model whose place the words cannot be laid on: the photo it is,
	// and the button goes rather than failing the same way again.
	let failed3d = $state(false)
	let Viewer3D = $state<Component<any> | null>(null)
	async function open3d() {
		Viewer3D ??= (await import('$lib/components/product-3d/viewer-3d.svelte')).default
		showing3d = true
	}
	function fail3d() {
		showing3d = false
		failed3d = true
		announce('The 3D view could not open here, so your words are shown on the photo')
	}
	const live3d = $derived(
		viewerEngravings(
			setup.positions,
			Object.fromEntries(setup.positions.map((p) => [p.key, p.key === position.key ? fields : (engraving.words[p.key] ?? [])])),
			engraving.fonts
		)
	)
	// The view turns to the place being engraved, where the model has it.
	const focus3d = $derived(position.anchor && anchored?.model?.anchors?.some((a) => a.name === position.anchor) ? position.anchor : null)

	let boxWidth = $state(0)
	let boxHeight = $state(0)
	let canvas = $state<HTMLCanvasElement>()
	const MARGIN = 12
	const scale = $derived(Math.max(0.05, Math.min((boxWidth - 2 * MARGIN) / position.photo.width, (boxHeight - 2 * MARGIN) / position.photo.height)))

	$effect(() => {
		const ctx = canvas?.getContext('2d')
		void redraws
		if (!canvas || !ctx || !boxWidth) return
		const w = position.photo.width * scale
		const h = position.photo.height * scale
		const backing = backingScale(w, h, window.devicePixelRatio || 1)
		canvas.width = Math.floor(w * backing)
		canvas.height = Math.floor(h * backing)
		drawEngraving(ctx, position, check.lines, font.family, images?.get(position.photo.url), scale * backing)
	})

	$effect(() => {
		const text = check.lines.join('')
		if (text) document.fonts.load(`400 32px "${font.family}"`, text).then(() => redraws++, () => {})
	})

	const summary = $derived(
		check.lines.some(Boolean) ? `${position.label}: “${check.lines.filter(Boolean).join(' / ')}” in ${font.family}` : `${position.label}: no words yet`
	)
	const sample = $derived(check.lines.find(Boolean) || position.label)
</script>

<div class="flex min-h-0 flex-1 flex-col md:flex-row" data-testid="customizer-engraver">
	<div class="relative flex min-h-48 flex-1 flex-col bg-muted md:min-h-0">
		{#if setup.positions.length > 1}
			<div class="flex shrink-0 justify-center border-b bg-background px-3 py-2">
				<div class="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1" role="radiogroup" aria-label="Where to engrave" tabindex="-1" onkeydown={roveRadios} data-testid="customizer-positions">
					{#each setup.positions as p, i (p.key)}
						{@const on = p.key === position.key}
						<button
							type="button"
							role="radio"
							aria-checked={on}
							tabindex={radioTab(on, i, true)}
							class="cz-chip motion-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium {on
								? 'bg-background text-foreground shadow-z-1'
								: 'text-muted-foreground hover:text-foreground'}"
							data-position={p.key}
							onclick={() => pickPosition(p)}
						>
							{p.label}
							{#if p.charge && p.charge.amount > 0}
								<span class="text-xs tabular-nums">+{formatPrice(p.charge.amount, currency)}</span>
							{/if}
							{#if hasWords(p) && setup.multiplePositions}
								<span class="size-1.5 rounded-full bg-primary" aria-hidden="true"></span>
								<span class="sr-only">, has words</span>
							{/if}
						</button>
					{/each}
				</div>
			</div>
		{/if}
		<div class="relative flex min-h-0 flex-1" bind:clientWidth={boxWidth} bind:clientHeight={boxHeight}>
			{#if showing3d && Viewer3D && anchored}
				<div class="absolute inset-0" in:fade>
					<Viewer3D
						view={anchored}
						title={page.data?.product?.title ?? ''}
						engravings={live3d}
						focus={focus3d}
						onclose={() => (showing3d = false)}
						onfail={fail3d}
					/>
				</div>
			{:else}
				{#key position.key}
					<div role="img" aria-label={summary} class="cz-engrave-canvas m-auto shrink-0" data-testid="customizer-engraving-canvas">
						<canvas
							bind:this={canvas}
							aria-hidden="true"
							class="block rounded-md"
							style="width:{position.photo.width * scale}px;height:{position.photo.height * scale}px"
						></canvas>
					</div>
				{/key}
				{#if !images}
					<div class="absolute inset-0 animate-pulse bg-background/60" aria-hidden="true"></div>
				{/if}
			{/if}
			<!-- In 3D the viewer's own close button brings the photo back, clear of its zoom controls. -->
			{#if anchored && !showing3d && !failed3d}
				<button
					type="button"
					class="motion-press absolute bottom-3 right-3 z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card/95 px-3.5 text-sm font-medium text-foreground shadow-z-1 hover:opacity-90"
					data-testid="customizer-3d-toggle"
					onclick={open3d}
				>
					<BoxIcon class="size-4" aria-hidden="true" /> See it in 3D
				</button>
			{/if}
		</div>
	</div>

	<section class="flex shrink-0 flex-col gap-4 overflow-y-auto border-t p-4 max-md:max-h-[46vh] md:w-96 md:border-l md:border-t-0" aria-label="Your engraving">
		<fieldset class="flex flex-col gap-3">
			<legend class="mb-1 text-sm font-semibold text-foreground">Words for {position.label.toLowerCase()}</legend>
			{#each fields as value, i (`${position.key}-${i}`)}
				{@const err = errorOf(i)}
				{@const n = countChars(trimLine(value))}
				{@const id = `cz-line-${position.key}-${i}`}
				<div class="flex flex-col gap-1">
					<div class="flex items-baseline justify-between gap-2">
						<label for={id} class="text-xs font-semibold text-foreground">{position.label}, line {i + 1}</label>
						<span
							class="cz-count text-xs tabular-nums {n > position.maxChars ? 'font-semibold text-destructive' : n === position.maxChars ? 'text-foreground' : 'text-muted-foreground'}"
							data-testid="customizer-line-count">{n}/{position.maxChars}</span
						>
					</div>
					<input
						{id}
						type="text"
						inputmode="text"
						autocomplete="off"
						spellcheck="false"
						class="cz-line h-11 w-full rounded-md border bg-background px-3 text-base text-foreground transition-[border-color,box-shadow] duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring {err
							? 'border-destructive'
							: 'border-input'}"
						{value}
						aria-invalid={!!err}
						aria-describedby={err ? `${id}-error` : undefined}
						data-testid="customizer-line"
						oninput={(e) => setLine(i, e.currentTarget.value)}
					/>
					{#if err}
						<p id="{id}-error" class="text-sm text-destructive" role="alert" data-testid="customizer-line-error" transition:fade>{fieldMessage(err, position)}</p>
					{/if}
				</div>
			{/each}
		</fieldset>

		{#if position.fonts.length > 1}
			<div class="flex flex-col gap-2">
				<span id="cz-fonts-{position.key}" class="text-xs font-semibold text-foreground">Font</span>
				<div class="cz-fonts grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="cz-fonts-{position.key}" tabindex="-1" onkeydown={roveRadios} data-testid="customizer-fonts">
					{#each position.fonts as f, i (f.key)}
						{@const on = f.key === font.key}
						<button
							type="button"
							role="radio"
							aria-checked={on}
							aria-label={f.family}
							tabindex={radioTab(on, i, true)}
							class="cz-chip motion-press flex min-h-11 min-w-0 flex-col items-start justify-center rounded-md border px-3 py-1.5 text-left {on
								? 'border-primary bg-primary/5 ring-1 ring-primary'
								: 'hover:bg-muted'}"
							onclick={() => pickFont(f.key, f.family)}
						>
							<span class="w-full truncate text-lg leading-tight text-foreground" style="font-family:'{f.family}'">{sample}</span>
							<span class="text-[0.6875rem] text-muted-foreground">{f.family}</span>
						</button>
					{/each}
				</div>
			</div>
		{:else if font}
			<p class="text-xs text-muted-foreground">In {font.family}.</p>
		{/if}

		{#if check.lines.some(Boolean)}
			<div class="rounded-md border bg-muted/40 p-3" data-testid="customizer-plain-copy">
				<p class="mb-1 text-xs font-semibold text-foreground">As the workshop reads it</p>
				<ol class="flex flex-col gap-0.5 font-mono text-sm text-foreground">
					{#each check.lines as line, i (i)}
						<li class="flex justify-between gap-3"><span class="min-w-0 break-all">{line || ' '}</span><span class="shrink-0 text-xs text-muted-foreground tabular-nums">{countChars(line)}</span></li>
					{/each}
				</ol>
			</div>
		{/if}
	</section>
</div>

<style>
	.cz-chip {
		transition:
			background-color var(--motion-fast) var(--motion-ease),
			color var(--motion-fast) var(--motion-ease),
			box-shadow var(--motion-fast) var(--motion-ease),
			transform var(--motion-fast) var(--motion-ease);
	}
	.cz-engrave-canvas {
		animation: cz-engrave-in var(--motion-panel, 220ms) var(--motion-ease, ease-out);
	}
	@keyframes cz-engrave-in {
		from {
			opacity: 0;
		}
	}
	.cz-count {
		transition: color var(--motion-fast) var(--motion-ease);
	}
	.cz-fonts {
		scrollbar-width: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.cz-engrave-canvas {
			animation: none;
		}
	}
</style>
