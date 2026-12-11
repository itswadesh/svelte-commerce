<script lang="ts">
	import { page } from '$app/state'
	import { ChevronDown } from '@lucide/svelte'
	import { slide } from '$lib/motion'

	// The shop's named sections (GoCommerce D534): Ingredients, How to use, Care. Plain text the
	// shop typed, so it is drawn as text with its line breaks kept, never as markup. Each is a
	// closed panel in the accordion stack, so a long list does not push the description down.
	const sections = $derived(
		((page.data?.product as { sections?: { title: string; text: string }[] })?.sections ?? []).filter(
			(s) => s?.title && s?.text
		)
	)

	let open = $state<Record<number, boolean>>({})
</script>

{#each sections as section, i (i)}
	<div class="edp-acc border-b" data-testid="product-section">
		<button
			type="button"
			class="edp-acc-btn flex min-h-11 w-full items-center justify-between gap-3 py-2.5 text-left md:min-h-10"
			aria-expanded={!!open[i]}
			aria-controls="product-section-{i}"
			onclick={() => (open[i] = !open[i])}
		>
			<span class="edp-acc-label text-sm font-semibold text-foreground">{section.title}</span>
			<ChevronDown
				class="size-4 shrink-0 text-muted-foreground transition-transform duration-panel ease-standard motion-reduce:transition-none {open[
					i
				]
					? 'rotate-180'
					: ''}"
				aria-hidden="true"
			/>
		</button>

		{#if open[i]}
			<div id="product-section-{i}" class="overflow-hidden" transition:slide>
				<!-- On one line: pre-line keeps newlines, so template whitespace would show as a blank line. -->
				<p class="edp-prose whitespace-pre-line break-words pb-4 text-sm leading-relaxed text-muted-foreground">{section.text}</p>
			</div>
		{/if}
	</div>
{/each}
