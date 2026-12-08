<script lang="ts">
	import { packLineLabel } from '$lib/product/packs.svelte'

	/** "2 × Box of 12 (24 units)" under a bag or order line bought as a pack (GoCommerce D485); nothing for a single. */
	let { line, class: className = '' }: { line: unknown; class?: string } = $props()
	const label = $derived(packLineLabel(line))
</script>

{#if label}
	<p class="text-xs font-medium text-foreground {className}" data-testid="line-pack">{label}</p>
{/if}
