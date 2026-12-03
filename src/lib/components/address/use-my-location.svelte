<script lang="ts">
	import { LocateFixed, LoaderCircle, X } from '@lucide/svelte'
	import { addressService } from '$lib/core/services'
	import { locatedFields, locationProblem, roundCoord } from './locate'

	/**
	 * "Use my current location" (GoCommerce D410): the phone's location fills the address, and the
	 * exact spot goes with the order so a rider finds the door. Suyaki asked for it, 2 Dec 2026.
	 *
	 * Never in checkout's way: every field stays editable, typing the address always works, and a
	 * lookup that fails still keeps the location. The address data is OpenStreetMap's, credited here.
	 */
	let { address = $bindable(), countries = [] }: { address: any; countries?: string[] } = $props()

	let busy = $state(false)
	let message = $state('')
	let credit = $state('')
	// Its own state rather than read off the address: the form may hand over a plain object.
	let located = $state(Number.isFinite(address?.lat) && Number.isFinite(address?.lng))

	function locate() {
		message = ''
		if (typeof navigator === 'undefined' || !navigator.geolocation || !window.isSecureContext) {
			message = locationProblem('unsupported')
			return
		}
		busy = true
		navigator.geolocation.getCurrentPosition(
			async (pos) => {
				const lat = roundCoord(pos.coords.latitude)
				const lng = roundCoord(pos.coords.longitude)
				address.lat = lat
				address.lng = lng
				located = true
				const svc = addressService as unknown as {
					fromLocation?: (lat: number, lng: number) => Promise<Record<string, string> & { attribution?: string }>
				}
				try {
					if (typeof svc.fromLocation !== 'function') throw new Error('no lookup')
					const found = await svc.fromLocation(lat, lng)
					Object.assign(address, locatedFields(found, countries))
					credit = found.attribution || ''
					message = 'Filled in from your location. Check it and add your flat or house number.'
				} catch {
					message = 'Your location is saved with the address. Type the street and city below.'
				} finally {
					busy = false
				}
			},
			(err) => {
				busy = false
				message = locationProblem(err.code)
			},
			{ enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
		)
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
		disabled={busy}
		aria-busy={busy}
		onclick={locate}
	>
		{#if busy}
			<LoaderCircle class="h-4 w-4 animate-spin" aria-hidden="true" />
			Finding your location…
		{:else}
			<LocateFixed class="h-4 w-4" aria-hidden="true" />
			{located ? 'Use my current location again' : 'Use my current location'}
		{/if}
	</button>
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
