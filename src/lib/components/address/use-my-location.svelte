<script lang="ts">
	import { LocateFixed, X } from '@lucide/svelte'
	import { page } from '$app/state'
	import { onMount } from 'svelte'
	import { fillFromSpot, loadSpot, saveSpot } from '$lib/delivery-location.svelte'
	import { locatedFields } from './locate'
	import MapPinPicker from './map-pin-picker.svelte'

	/**
	 * "Use my current location" (GoCommerce D410): the phone's location fills the address, and the
	 * exact spot goes with the order so a rider finds the door. Suyaki asked for it, 2 Dec 2026.
	 *
	 * Never in checkout's way: every field stays editable, typing the address always works, and a
	 * lookup that fails still keeps the location. The address data is OpenStreetMap's, credited here.
	 *
	 * The button opens a map (D412) with a fixed pin the shopper moves the map under, so a phone
	 * whose location is off or wrong still gets the right door. Suyaki asked for it, 3 Dec 2026.
	 */
	let { address = $bindable(), countries = [] }: { address: any; countries?: string[] } = $props()

	let message = $state('')
	let credit = $state('')
	// Its own state rather than read off the address: the form may hand over a plain object.
	let located = $state(Number.isFinite(address?.lat) && Number.isFinite(address?.lng))

	let picking = $state(false)

	// An empty form starts from the spot the shopper chose on the home page's bar (D413), only for a
	// store that has the bar on: elsewhere checkout behaves as it did.
	const withBar = () => !!page.data?.store?.plugins?.locationBar?.active
	onMount(() => {
		if (withBar() && fillFromSpot(address, loadSpot())) {
			located = Number.isFinite(address.lat)
			message = 'Filled in from your delivery location. Check it and add your flat or house number.'
		}
	})

	function confirmed(picked: { lat?: number; lng?: number; found: (Record<string, string> & { attribution?: string }) | null }) {
		picking = false
		address.lat = picked.lat
		address.lng = picked.lng
		located = true
		if (picked.found) {
			Object.assign(address, locatedFields(picked.found, countries))
			credit = picked.found.attribution || ''
			message = 'Filled in from the map. Check it and add your flat or house number.'
		} else {
			message = 'Your location is saved with the address. Type the street and city below.'
		}
		// The same spot is the home page bar's from now on (D413).
		if (withBar()) saveSpot(address)
	}

	function forget() {
		delete address.lat
		delete address.lng
		address = { ...address }
		located = false
		message = ''
		credit = ''
	}
</script>

<div class="col-span-full flex flex-col gap-1.5" data-testid="use-my-location">
	<button
		type="button"
		class="locate-btn inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border bg-background px-4 text-sm font-medium text-foreground"
		aria-haspopup="dialog"
		onclick={() => (picking = true)}
	>
		<LocateFixed class="h-4 w-4" aria-hidden="true" />
		{located ? 'Change the location on the map' : 'Use my current location'}
	</button>
	{#if picking}
		<MapPinPicker mapLocation={page.data?.store?.mapLocation} onconfirm={confirmed} onclose={() => (picking = false)} ontype={() => (picking = false)} />
	{/if}
	{#if message}
		<p class="appear text-xs text-muted-foreground" role="status" aria-live="polite">{message}</p>
	{/if}
	{#if located}
		<p class="appear flex items-center gap-2 text-xs text-muted-foreground">
			<span>Your exact location goes with this address, for the delivery.</span>
			<button type="button" class="forget inline-flex min-h-8 items-center gap-1 underline underline-offset-2" onclick={forget}>
				<X class="h-3 w-3" aria-hidden="true" />Remove it
			</button>
		</p>
	{/if}
	{#if credit}
		<p class="text-[11px] text-muted-foreground">Address data {credit}</p>
	{/if}
</div>

<style>
	.locate-btn {
		transition:
			transform var(--motion-fast, 150ms) var(--motion-ease, ease),
			border-color var(--motion-fast, 150ms) var(--motion-ease, ease);
	}
	@media (hover: hover) {
		.locate-btn:hover:not(:disabled) {
			border-color: hsl(var(--foreground) / 0.4);
		}
	}
	.locate-btn:active:not(:disabled) {
		transform: scale(0.98);
	}
	/* A CSS fade rather than a Svelte transition: inside the address dialog, an outro held the
	   dialog open after Save and Close. */
	.appear {
		animation: locate-appear 200ms ease-out;
	}
	@keyframes locate-appear {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.appear {
			animation: none;
		}
		.locate-btn {
			transition: border-color 150ms ease;
		}
		.locate-btn:active:not(:disabled) {
			transform: none;
		}
	}
</style>
