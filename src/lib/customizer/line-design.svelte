<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog'
	import { formatPrice } from '$lib/utils/price'
	import { lineDesignCharge, linePicture } from './line'
	import { designPictures, orderLineDesign, rememberedDesign, type DesignPicture, type LineDesignView } from './line-design'

	// What a basket or order line was made to, under its title on checkout, the order page and My
	// orders: the charge it added, each side's preview when there is more than one (the line's own
	// picture is the first), and the words at each engraved place with their font. A line made to
	// no design renders nothing, so it looks as it always did.
	let {
		line,
		currencyCode = '',
		class: className = ''
	}: {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		line: any
		currencyCode?: string
		class?: string
	} = $props()

	const designed = $derived(linePicture(line).designed || !!line?.designId || !!orderLineDesign(line))
	const fromOrder = $derived(orderLineDesign(line))
	// A basket line's sides are what this browser saved; read after mount, as the server has none.
	let remembered = $state<LineDesignView | null>(null)
	$effect(() => {
		remembered = fromOrder || !line?.designId ? null : rememberedDesign(String(line.designId))
	})
	const view = $derived(fromOrder ?? remembered)
	const pictures = $derived(designPictures(view))
	const charge = $derived(lineDesignCharge(line))
	const each = $derived(Number(line?.qty) > 1 ? ' each' : '')

	let open = $state(false)
	let shown = $state<DesignPicture | null>(null)
	function enlarge(p: DesignPicture) {
		shown = p
		open = true
	}
</script>

{#snippet thumb(p: DesignPicture, caption: boolean)}
	<button
		type="button"
		class="line-design__thumb motion-press group flex w-14 flex-col items-center gap-0.5 rounded-md text-[11px] leading-tight text-muted-foreground"
		onclick={() => enlarge(p)}
	>
		<span
			class="block size-14 overflow-hidden rounded-md border border-border bg-muted/30 transition-colors duration-150 group-hover:border-foreground/40"
		>
			<img src={p.previewUrl} alt="Your design, {p.label}" width="56" height="56" loading="lazy" decoding="async" class="size-full object-contain" />
		</span>
		{#if caption}<span class="w-full truncate text-center" aria-hidden="true">{p.label}</span>{/if}
		<span class="sr-only">, see it larger</span>
	</button>
{/snippet}

{#if designed}
	<div class="line-design mt-0.5 space-y-1.5 {className}" data-testid="line-design">
		<p class="text-xs font-medium text-foreground">
			Your design{#if charge}<span class="ml-1 font-normal text-muted-foreground" data-testid="line-design-charge"
					>· includes {formatPrice(charge, currencyCode)} personalisation{each}</span
				>{/if}
		</p>

		{#if view?.kind === 'print' && pictures.length}
			<ul class="line-design__rise flex flex-wrap gap-2" aria-label="Printed sides" data-testid="line-design-sides">
				{#each pictures as p (p.key)}
					<li>{@render thumb(p, true)}</li>
				{/each}
			</ul>
		{/if}

		{#if view?.kind === 'engrave' && view.engravings.length}
			<ul class="line-design__rise space-y-1.5" aria-label="Engraved words" data-testid="line-design-engravings">
				{#each view.engravings as e (e.key)}
					<li class="flex items-start gap-2">
						<!-- The place is named beside the picture, so it takes no caption of its own. -->
						{#if pictures.length && e.previewUrl}{@render thumb(e, false)}{/if}
						<div class="min-w-0 text-xs">
							<p class="text-muted-foreground">
								{e.label}{#if e.font}{' · '}{e.font} font{/if}
							</p>
							{#each e.lines as words, i (i)}
								<p class="break-words text-sm font-medium text-foreground" dir="auto">“{words}”</p>
							{/each}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<Dialog.Root bind:open>
		<Dialog.Content class="w-[calc(100%-2rem)] max-w-md gap-3 rounded-lg p-4 sm:p-5">
			{#if shown}
				<Dialog.Header class="pr-10 text-left">
					<Dialog.Title class="text-base">{shown.label}</Dialog.Title>
					<Dialog.Description class="sr-only">Your design as it will be made</Dialog.Description>
				</Dialog.Header>
				<img
					src={shown.previewUrl}
					alt="Your design, {shown.label}"
					class="mx-auto max-h-[70vh] w-full rounded-md bg-muted/30 object-contain"
					decoding="async"
				/>
			{/if}
		</Dialog.Content>
	</Dialog.Root>
{/if}

<style>
	/* The row fades in where it arrives after the page (a basket line's sides, read in the
	   browser); under reduced motion it only fades. */
	.line-design__rise {
		animation: line-design-rise var(--motion-panel, 220ms) var(--motion-ease, ease-out) both;
	}
	@keyframes line-design-rise {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.line-design__rise {
			animation-name: line-design-fade;
		}
		@keyframes line-design-fade {
			from {
				opacity: 0;
			}
			to {
				opacity: 1;
			}
		}
	}
</style>
