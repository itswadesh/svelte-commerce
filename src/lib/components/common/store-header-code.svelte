<script lang="ts">
	// The executable part of a store's header code (GoCommerce D527, splitHeaderCode): its scripts,
	// <noscript> pixels and iframes, run once the shopper allows marketing, never before. Stores paste
	// their Meta and Google pixels here, so it waits on the same yes as the store's own tags.
	import { onMount } from 'svelte'
	import { whenAllowed } from '$lib/consent'
	import { runStoreCode } from '$lib/store-scripts'

	let { code }: { code: string } = $props()

	// Once per page load: the layout can mount again on a client-side navigation, the code must not
	// run again with it.
	const RAN = '__storeHeaderCodeRan'

	onMount(() =>
		whenAllowed(
			'ad_storage',
			() => {
				const w = window as unknown as Record<string, unknown>
				if (!code || w[RAN]) return
				w[RAN] = true
				try {
					runStoreCode(code, document.head)
				} catch (err) {
					console.error('store header code', err)
				}
			},
			() => {
				// Code that has run cannot be unloaded: the page starts again without it.
				if ((window as unknown as Record<string, unknown>)[RAN]) location.reload()
			}
		)
	)
</script>
