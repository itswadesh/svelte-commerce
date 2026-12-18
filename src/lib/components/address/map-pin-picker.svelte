<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte'
	import { LoaderCircle, LocateFixed, MapPin, X } from '@lucide/svelte'
	import { addressService } from '$lib/core/services'
	import { findPosition, locationProblem, roundCoord } from './locate'
	import { MAP_STYLE, metresBetween, startPoint, worthLookingUp, type Point } from './map-pin'
	import { cleanPin } from '$lib/delivery-location.svelte'
	import PinAutofill from './pin-autofill.svelte'

	/**
	 * Set the delivery spot on a map (GoCommerce D412), as food-delivery apps do: the pin stays in
	 * the middle and the shopper moves the map under it to their door. It works with the phone's
	 * location off or wrong, which is when it matters most. Suyaki asked for it, 3 Dec 2026.
	 *
	 * The map (MapLibre with OpenFreeMap's tiles, no key) loads only when this opens. The address
	 * under the pin is looked up through the engine as the map settles, sparingly, and again on
	 * Confirm. Typing the address instead is always one tap away: back to the caller's own form when
	 * it has one (`ontype`, checkout), else a short form in this sheet (the home page's bar, whose
	 * Close left the shopper where they started). The PIN found under the pin can be changed by hand.
	 */
	let {
		mapLocation,
		onconfirm,
		onclose,
		ontype
	}: {
		mapLocation?: unknown
		/** lat and lng are missing when the address was typed rather than set on the map. */
		onconfirm: (picked: { lat?: number; lng?: number; found: Record<string, string> | null }) => void
		onclose: () => void
		ontype?: () => void
	} = $props()

	const PIN_PROBLEM = 'Enter a 6-digit PIN code, like 751001.'
	let typing = $state(false)
	let typed = $state({ address_1: '', address_2: '', city: '', state: '', zip: '' })
	let typedError = $state('')
	// A PIN the shopper set by hand outranks the one found under the pin, with its own city and state.
	let pinOwn: { zip: string; city?: string; state?: string } | null = null
	let pinEditing = $state(false)
	let pinDraft = $state('')
	let pinError = $state('')
	let pinShown = $state('')

	let box = $state<HTMLDivElement | null>(null)
	let dialog = $state<HTMLDivElement | null>(null)
	let map: any = null
	let loading = $state(true)
	let failed = $state('')
	let looking = $state(false)
	let gpsBusy = $state(false)
	let confirming = $state(false)
	let preview = $state('')
	let note = $state('Move the map so the pin sits on your door.')
	let found: Record<string, string> | null = null
	let last: { at: Point; when: number } | null = null

	const svc = addressService as unknown as {
		fromLocation?: (lat: number, lng: number) => Promise<Record<string, string>>
		lookupPostcode?: (q: { country: string; postcode: string }) => Promise<{ city: string; state: string } | null>
	}

	function show() {
		if (pinOwn) found = { ...(found ?? {}), ...pinOwn }
		preview = [found?.address_1, found?.address_2, found?.city, found?.zip].filter(Boolean).join(', ')
		pinShown = found?.zip ?? ''
	}

	async function lookup(p: Point) {
		if (typeof svc.fromLocation !== 'function') return
		last = { at: p, when: Date.now() }
		looking = true
		try {
			found = await svc.fromLocation(roundCoord(p.lat), roundCoord(p.lng))
		} catch {
			found = null
		} finally {
			show()
			looking = false
		}
	}

	async function applyPin(e: SubmitEvent) {
		e.preventDefault()
		const zip = cleanPin(pinDraft)
		if (!zip) {
			pinError = PIN_PROBLEM
			return
		}
		pinError = ''
		pinEditing = false
		pinOwn = { zip }
		show()
		// The city and state that go with it, from the PIN directory; without one the PIN alone changes.
		try {
			const place = await svc.lookupPostcode?.({ country: 'IN', postcode: zip })
			if (place && pinOwn?.zip === zip) {
				pinOwn = { zip, city: place.city, state: place.state }
				show()
			}
		} catch {
			// The PIN is kept as typed.
		}
	}

	async function typeInstead() {
		if (ontype) return ontype()
		typing = true
		// Start from what the map found, if anything; every line stays the shopper's to change.
		if (!typed.zip && found) for (const k of Object.keys(typed) as (keyof typeof typed)[]) typed[k] = found[k] ?? ''
		await tick()
		dialog?.querySelector<HTMLInputElement>('#typed-address-1')?.focus()
	}

	async function backToMap() {
		typing = false
		await tick()
		map?.resize()
	}

	function saveTyped(e: SubmitEvent) {
		e.preventDefault()
		const zip = cleanPin(typed.zip)
		if (!zip) {
			typedError = PIN_PROBLEM
			return
		}
		typedError = ''
		// ponytail: Indian PIN codes only, as the bar's wording is; another country's postcode needs its own rule.
		onconfirm({ found: { ...typed, zip, countryCode: 'IN' } })
	}

	// Every Find me answers on screen: the pin drops again where the phone is (even when the map is
	// already there, so a second tap is not met with nothing), or the reason it could not, in a
	// box that comes in again on each try rather than a grey line that silently stays the same.
	let problem = $state('')
	let tries = $state(0)
	let fixes = $state(0)

	// On opening the map it is tried once unasked (D412); a failure then is a quiet line, not an alarm.
	async function locate(asked = true) {
		if (gpsBusy) return
		tries++
		const fail = (msg: string) => (asked ? (problem = msg) : (note = msg))
		if (typeof navigator === 'undefined' || !navigator.geolocation || !window.isSecureContext) {
			fail(locationProblem('unsupported'))
			return
		}
		gpsBusy = true
		problem = ''
		try {
			const pos = await findPosition(navigator.geolocation)
			map?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 17, duration: 1200 })
			fixes++
			note = 'Move the map if the pin is not on your door.'
		} catch (err) {
			fail(locationProblem((err as GeolocationPositionError)?.code ?? 2))
		} finally {
			gpsBusy = false
		}
	}

	onMount(async () => {
		const start = startPoint(mapLocation)
		try {
			const [{ default: maplibregl }] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')])
			if (!box) return
			map = new maplibregl.Map({
				container: box,
				style: MAP_STYLE,
				center: [start.lng, start.lat],
				zoom: start.zoom,
				attributionControl: { compact: true }
			})
			map.on('load', () => (loading = false))
			map.on('moveend', () => {
				const c = map.getCenter()
				const p = { lat: c.lat, lng: c.lng }
				if (map.getZoom() >= 14 && worthLookingUp(last, p, Date.now())) lookup(p)
			})
		} catch {
			loading = false
			failed = 'The map could not load. Type the address instead.'
		}
		locate(false)
		await tick()
		dialog?.focus()
	})

	onDestroy(() => map?.remove())

	async function confirm() {
		const c = map?.getCenter()
		if (!c) return
		const p = { lat: roundCoord(c.lat), lng: roundCoord(c.lng) }
		confirming = true
		// The address under where the pin ended up, unless it was just looked up there.
		if (!last || metresBetween(last.at, p) >= 15) await lookup(p)
		confirming = false
		onconfirm({ ...p, found })
	}

	function focusOnMount(el: HTMLInputElement) {
		el.focus()
		el.select()
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') onclose()
	}
</script>

<div
	bind:this={dialog}
	class="picker fixed inset-0 z-[10000002] m-auto flex flex-col sm:max-h-[720px] sm:max-w-lg overflow-hidden bg-background sm:rounded-lg sm:border sm:shadow-2xl"
	role="dialog"
	aria-modal="true"
	aria-label="Set your delivery location"
	tabindex="-1"
	{onkeydown}
	data-testid="map-pin-picker"
>
	<header class="relative z-10 flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
		<h2 class="min-w-0 text-base font-semibold text-foreground">Set your delivery location</h2>
		<button type="button" class="press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full" aria-label="Close the map" onclick={onclose}>
			<X class="h-5 w-5" aria-hidden="true" />
		</button>
	</header>

	{#if typing}
		<form class="typed flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-5 pt-4" onsubmit={saveTyped} novalidate data-testid="typed-address">
			<label class="flex flex-col gap-1 text-sm font-medium text-foreground">
				House, flat or street
				<input id="typed-address-1" class="field" bind:value={typed.address_1} autocomplete="address-line1" />
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium text-foreground">
				Area or locality
				<input class="field" bind:value={typed.address_2} autocomplete="address-line2" />
			</label>
			<label class="flex flex-col gap-1 text-sm font-medium text-foreground">
				PIN code
				<input
					class="field"
					bind:value={typed.zip}
					inputmode="numeric"
					pattern="[0-9]*"
					maxlength="6"
					autocomplete="postal-code"
					aria-invalid={!!typedError}
					aria-describedby="typed-pin-problem"
				/>
			</label>
			<p id="typed-pin-problem" class="min-h-4 text-xs text-destructive" role="alert">{typedError}</p>
			<PinAutofill bind:address={typed} country="IN" />
			<label class="flex flex-col gap-1 text-sm font-medium text-foreground">
				City
				<input class="field" bind:value={typed.city} autocomplete="address-level2" />
			</label>
			<button type="submit" class="press mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">
				Save address
			</button>
			<button type="button" class="press min-h-10 text-sm font-medium text-foreground underline underline-offset-4" onclick={backToMap}>
				Use the map instead
			</button>
		</form>
	{/if}

	<!-- Hidden rather than removed while typing, so the map is still there on the way back. -->
	<div class="relative min-h-0 flex-1 {typing ? 'hidden' : ''}">
		<!-- Inline: MapLibre's sheet makes its container position: relative, which would fold it to nothing. -->
		<div bind:this={box} style="position: absolute; inset: 0" data-testid="map-box"></div>
		{#if !failed}
			<!-- The pin stays put; the map moves under it. Its tip is the spot. -->
			<div class="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full" aria-hidden="true">
				{#key fixes}
					<div class:drop={fixes > 0} data-testid="map-pin">
						<MapPin class="pin h-10 w-10 fill-primary text-primary-foreground drop-shadow-md" strokeWidth={1.5} />
					</div>
				{/key}
			</div>
			<button
				type="button"
				class="press absolute right-3 top-3 inline-flex h-11 items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium shadow-md"
				onclick={() => locate()}
				aria-busy={gpsBusy}
				data-testid="find-me"
			>
				{#if gpsBusy}<LoaderCircle class="h-4 w-4 animate-spin" aria-hidden="true" />{:else}<LocateFixed class="h-4 w-4" aria-hidden="true" />{/if}
				{gpsBusy ? 'Finding you…' : 'Find me'}
			</button>
		{/if}
		{#if loading}
			<div class="absolute inset-0 flex items-center justify-center bg-muted/60 text-sm text-muted-foreground">
				<LoaderCircle class="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />Loading the map…
			</div>
		{/if}
		{#if failed}
			<div class="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground" role="alert">{failed}</div>
		{/if}
	</div>

	<div class="sheet flex-col gap-3 border-t px-4 pb-5 pt-4 {typing ? 'hidden' : 'flex'}">
		{#if problem}
			{#key tries}
				<p class="problem rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground" role="alert" data-testid="find-me-problem">
					{problem}
				</p>
			{/key}
		{:else}
			<p class="text-xs text-muted-foreground" role="status" aria-live="polite">{note}</p>
		{/if}
		<p class="min-h-10 text-sm font-medium text-foreground" aria-live="polite">
			{#if looking}<span class="text-muted-foreground">Finding the address…</span>{:else}{preview || 'The address under the pin shows here.'}{/if}
		</p>
		{#if pinEditing}
			<form class="pin-edit flex flex-col gap-1" onsubmit={applyPin} novalidate>
				<div class="flex gap-2">
					<input
						class="field min-w-0 flex-1"
						bind:value={pinDraft}
						inputmode="numeric"
						pattern="[0-9]*"
						maxlength="6"
						autocomplete="postal-code"
						enterkeyhint="done"
						aria-label="PIN code"
						aria-invalid={!!pinError}
						aria-describedby="pin-problem"
						use:focusOnMount
						onkeydown={(e) => {
							if (e.key !== 'Escape') return
							e.stopPropagation()
							pinEditing = false
						}}
					/>
					<button type="submit" class="press inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-semibold">Apply</button>
				</div>
				<p id="pin-problem" class="text-xs text-destructive" role="alert">{pinError}</p>
			</form>
		{:else if !looking && !failed && !loading}
			<p class="flex items-center gap-2 text-sm text-muted-foreground">
				<span>PIN code: <span class="font-semibold text-foreground" data-testid="pin-shown">{pinShown || 'not found'}</span></span>
				<button
					type="button"
					class="press min-h-10 px-1 font-medium text-primary underline underline-offset-4"
					aria-label={pinShown ? `Change PIN code ${pinShown}` : 'Add PIN code'}
					onclick={() => {
						pinDraft = pinShown
						pinError = ''
						pinEditing = true
					}}
				>
					{pinShown ? 'Change' : 'Add'}
				</button>
			</p>
		{/if}
		<button
			type="button"
			class="press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
			onclick={confirm}
			disabled={!!failed || loading || confirming}
		>
			{#if confirming}<LoaderCircle class="h-4 w-4 animate-spin" aria-hidden="true" />{/if}
			Confirm location
		</button>
		<button type="button" class="press min-h-10 text-sm font-medium text-foreground underline underline-offset-4" onclick={typeInstead}>
			Type the address instead
		</button>
	</div>
</div>

<style>
	.picker {
		animation: picker-in 220ms ease-out;
		height: 100%;
		height: 100dvh;
		padding-bottom: env(safe-area-inset-bottom, 0px);
	}
	.picker > header {
		padding-top: calc(0.75rem + env(safe-area-inset-top, 0px));
		padding-inline: calc(1rem + env(safe-area-inset-left, 0px)) calc(1rem + env(safe-area-inset-right, 0px));
	}
	@keyframes picker-in {
		from {
			opacity: 0;
			transform: translateY(12px);
		}
	}
	.typed,
	.pin-edit,
	.problem {
		animation: swap-in 200ms ease-out;
	}
	/* Find me found the phone: the pin drops onto the spot. */
	.drop {
		animation: pin-drop 300ms cubic-bezier(0.3, 1.4, 0.6, 1);
	}
	@keyframes pin-drop {
		from {
			opacity: 0.4;
			transform: translateY(-14px);
		}
	}
	@keyframes swap-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	.field {
		min-height: 2.75rem;
		border-radius: 0.375rem;
		border: 1px solid hsl(var(--border));
		background: hsl(var(--background));
		padding: 0 0.75rem;
		font-size: 1rem;
		font-weight: 400;
		transition: border-color 150ms ease;
	}
	.field:focus-visible {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 1px;
	}
	.field[aria-invalid='true'] {
		border-color: hsl(var(--destructive));
	}
	.press {
		transition: transform 150ms ease;
	}
	.press:active:not(:disabled) {
		transform: scale(0.97);
	}
	@media (prefers-reduced-motion: reduce) {
		.picker,
		.typed,
		.pin-edit,
		.problem,
		.drop {
			animation: none;
		}
		.field {
			transition: none;
		}
		.press {
			transition: none;
		}
		.press:active:not(:disabled) {
			transform: none;
		}
	}
</style>
