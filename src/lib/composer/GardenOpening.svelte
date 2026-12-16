<script lang="ts">
	import type { Snippet } from 'svelte'
	import { Leaf, ChevronRight, Package, CircleHelp, Layers, LayoutGrid } from '@lucide/svelte'
	import { collectionCards, columnItems, paragraphs, type ComposerSection } from './helpers.js'
	let { sections, index, children }: { sections: ComposerSection[]; index: number; children: Snippet } = $props()
	const links = $derived(
		sections
			.filter((s) => s.type === 'collection-list')
			.flatMap(collectionCards)
			.filter((c, i, a) => a.findIndex((x) => x.link === c.link) === i)
			.slice(0, 8),
	)
	const next = $derived(sections[index + 1])
	const help = $derived(next?.type === 'multi-column' ? columnItems(next.settings.items) : [])
	const showHelp = $derived(help.length === 3 && help.every((c) => c.heading && c.link && !c.video && !c.image) && !next.settings.heading)
	const icons = [Package, Layers, CircleHelp]
</script>

<div class="garden-opening" class:has-links={links.length > 0} class:has-help={showHelp}>
	{#if links.length}
		<nav class="garden-categories" aria-label="Shop by Category">
			<strong><LayoutGrid size={16} /> Shop by Category</strong>
			{#each links as c (c.link)}<a href={c.link}><Leaf size={14} />{c.title}<ChevronRight size={14} /></a>{/each}
			<a href="/products"><LayoutGrid size={15} />View all products<ChevronRight size={14} /></a>
		</nav>
	{/if}
	<div class="garden-hero">{@render children()}</div>
	{#if showHelp}
		<div class="garden-help">
			{#each help as c, i}
				{@const Icon = icons[i]}
				<a href={c.link}>
					<span><Icon size={17} /></span>
					<div><b>{c.heading}</b><small>{paragraphs(c.text)[0] || c.linkText}</small></div>
					<ChevronRight size={14} />
				</a>
			{/each}
		</div>
	{/if}
	{#if links.length}
		<div class="garden-quick">
			{#each links.slice(0, 4) as c}
				<a href={c.link}>
					<span><Leaf size={17} /></span>
					<div>
						<b>{c.title}</b>{#if c.description}<small>{c.description}</small>{/if}
					</div>
				</a>
			{/each}
		</div>
	{/if}
</div>
