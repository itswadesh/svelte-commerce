<script lang="ts">
	// Klaviyo, held until the shopper allows marketing in the cookie banner. The loader itself
	// (klaviyo-plugin.svelte) is package code, so the wait lives here, at the one place it is used:
	// until then it is not mounted at all, so neither klaviyo.js nor the signed-in shopper's
	// identify (email, name, phone) reaches Klaviyo.
	import { onMount } from 'svelte'
	import KlaviyoPlugin from '$lib/core/components/plugins/klaviyo-plugin.svelte'
	import { whenAllowed } from '$lib/consent'
	import { resolveKlaviyoConfig } from '$lib/klaviyo'

	let { storeData } = $props()

	const active = $derived(resolveKlaviyoConfig(storeData?.plugins).active)
	let consented = $state(false)

	onMount(() =>
		whenAllowed(
			'ad_storage',
			() => {
				consented = true
			},
			() => {
				consented = false
				// klaviyo.js cannot be unloaded once running, so a yes taken back starts the page again
				// without it, as the ad tags do (ad-tags.ts).
				if (document.querySelector('script[src*="static.klaviyo.com"]')) location.reload()
			}
		)
	)
</script>

{#if active && consented}
	<KlaviyoPlugin {storeData} />
{/if}
