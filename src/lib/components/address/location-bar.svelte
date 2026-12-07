<script lang="ts">
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { ChevronDown, MapPin } from '@lucide/svelte'
	import { getUserState } from '$lib/core/stores/index.js'
	import { addressService } from '$lib/core/services'
	import { deliverySpot, loadSpot, saveSpot, spotFromBook, spotLines } from '$lib/delivery-location.svelte'
	import { locatedFields } from './locate'
	import MapPinPicker from './map-pin-picker.svelte'

	/**
	 * The home page's delivery location bar (GoCommerce D413), on when the store switches on its
	 * "Delivery location bar": where the shopper wants delivery, and a tap to set it on the map
	 * (D412). Suyaki asked for it, 3 Dec 2026, and asked that it say nothing about delivery time.
	 *
	 * The server draws "Set delivery location" at the bar's full height, and the browser swaps in the
	 * kept spot after, in the same box, so nothing below it moves.
	 */
	const userState = getUserState()
	let picking = $state(false)
	const lines = $derived(deliverySpot.value ? spotLines(deliverySpot.value) : null)

	onMount(async () => {
		if (loadSpot()) return
		// Nothing kept in this browser: a signed-in shopper's own saved address, if it has a pin.
		await userState?.hasLoaded
		if (!userState?.user?.role) return
		try {
			const book = await (addressService as any).list?.({ limit: 50 })
			const spot = spotFromBook(book?.data)
			if (spot && !deliverySpot.value) deliverySpot.value = spot
		} catch {
			// The bar keeps asking; nothing else depends on it.
		}
	})

	// A typed address comes without lat and lng, and is kept by its PIN code.
	function confirmed(picked: { lat?: number; lng?: number; found: Record<string, string> | null }) {
		picking = false
		const countries = (page.data?.store?.countries || []).map((c: any) => c.code)
		saveSpot({ lat: picked.lat, lng: picked.lng, ...(picked.found ? locatedFields(picked.found, countries) : {}) })
	}
</script>

<div class="loc-bar border-b bg-background" data-testid="location-bar">
	<button
		type="button"
		class="press page-width flex h-14 w-full items-center gap-2.5 text-left"
		aria-haspopup="dialog"
		aria-label={lines ? `Delivery location: ${lines.title}${lines.detail ? ', ' + lines.detail : ''}. Change it` : 'Set delivery location'}
		onclick={() => (picking = true)}
	>
		<MapPin class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
		<span class="flex min-w-0 flex-col leading-tight">
			{#if lines}
				<span class="flex items-center gap-1 text-sm font-semibold text-foreground">
					<span class="truncate">{lines.title}</span>
					<ChevronDown class="chev h-4 w-4 shrink-0" aria-hidden="true" />
				</span>
				<span class="truncate text-xs text-muted-foreground">{lines.detail || 'Delivery location'}</span>
			{:else}
				<span class="flex items-center gap-1 text-sm font-semibold text-foreground">
					Set delivery location
					<ChevronDown class="chev h-4 w-4 shrink-0" aria-hidden="true" />
				</span>
				<span class="truncate text-xs text-muted-foreground">Pick your door on the map</span>
			{/if}
		</span>
	</button>
</div>
{#if picking}
	<MapPinPicker mapLocation={page.data?.store?.mapLocation} onconfirm={confirmed} onclose={() => (picking = false)} />
{/if}

<style>
	.press {
		transition: opacity 150ms ease;
	}
	.press:active {
		opacity: 0.7;
	}
	.press:hover :global(.chev) {
		transform: translateY(1px);
	}
	:global(.chev) {
		transition: transform 150ms ease;
	}
	@media (prefers-reduced-motion: reduce) {
		.press,
		:global(.chev) {
			transition: none;
		}
	}
</style>
