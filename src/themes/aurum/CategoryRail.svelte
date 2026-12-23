<script lang="ts">
	import { gardenCategories, type GardenCategoryInput } from '$lib/theme/store-kit/home.js'
	let { categories = [] }: { categories?: GardenCategoryInput[] } = $props()
	const links = $derived(gardenCategories(categories))
</script>
{#if links.length}
	<nav class="au-rail" aria-label="Explore categories">
		{#each links as item}
			<a href={item.href}>
				{#if item.image}<img src={item.image} alt="" loading="lazy" />{/if}
				{item.name}
			</a>
		{/each}
	</nav>
{/if}
