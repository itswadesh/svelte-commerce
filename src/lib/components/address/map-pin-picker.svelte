<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte'
	import { LoaderCircle, LocateFixed, MapPin, X } from '@lucide/svelte'
	import { addressService } from '$lib/core/services'
	import { locationProblem, roundCoord } from './locate'
	import { MAP_STYLE, metresBetween, startPoint, worthLookingUp, type Point } from './map-pin'

	/**
	 * Set the delivery spot on a map (GoCommerce D412), as food-delivery apps do: the pin stays in
	 * the middle and the shopper moves the map under it to their door. It works with the phone's
	 * location off or wrong, which is when it matters most. Suyaki asked for it, 3 Dec 2026.
	 *
	 * The map (MapLibre with OpenFreeMap's tiles, no key) loads only when this opens. The address
	 * under the pin is looked up through the engine as the map settles, sparingly, and again on
	 * Confirm. Typing the address instead is always one tap away.
	 */
	let {
		mapLocation,
		onconfirm,
		onclose
	}: {
		mapLocation?: unknown
		onconfirm: (picked: { lat: number; lng: number; found: Record<string, string> | null }) => void
		onclose: () => void
	} = $props()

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
	}

	async function lookup(p: Point) {
		if (typeof svc.fromLocation !== 'function') return
		last = { at: p, when: Date.now() }
		looking = true
		try {
			found = await svc.fromLocation(roundCoord(p.lat), roundCoord(p.lng))
			preview = [found?.address_1, found?.address_2, found?.city, found?.zip].filter(Boolean).join(', ')
		} catch {
			found = null
			preview = ''
		} finally {
			looking = false
		}
	}

	function locate() {
		if (typeof navigator === 'undefined' || !navigator.geolocation || !window.isSecureContext) {
			note = locationProblem('unsupported')
			return
		}
		gpsBusy = true
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				gpsBusy = false
				map?.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 17, duration: 1200 })
				note = 'Move the map if the pin is not on your door.'
			},
			(err) => {
				gpsBusy = false
				note = locationProblem(err.code)
			},
			{ enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
		)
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
		locate()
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

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') onclose()
	}
</script>

<div
	bind:this={dialog}
	class="picker fixed inset-0 z-[60] m-auto flex flex-col sm:max-h-[720px] sm:max-w-lg overflow-hidden bg-background sm:rounded-lg sm:border sm:shadow-2xl"
	role="dialog"
	aria-modal="true"
	aria-label="Set your delivery location"
	tabindex="-1"
	{onkeydown}
	data-testid="map-pin-picker"
>
	<header class="flex items-center justify-between gap-2 border-b px-4 py-3">
		<h2 class="text-base font-semibold text-foreground">Set your delivery location</h2>
		<button type="button" class="press inline-flex h-10 w-10 items-center justify-center rounded-full" aria-label="Close the map" onclick={onclose}>
			<X class="h-5 w-5" aria-hidden="true" />
		</button>
	</header>

	<div class="relative min-h-0 flex-1">
		<!-- Inline: MapLibre's sheet makes its container position: relative, which would fold it to nothing. -->
		<div bind:this={box} style="position: absolute; inset: 0" data-testid="map-box"></div>
		{#if !failed}
			<!-- The pin stays put; the map moves under it. Its tip is the spot. -->
			<div class="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full" aria-hidden="true">
				<MapPin class="pin h-10 w-10 fill-primary text-primary-foreground drop-shadow-md" strokeWidth={1.5} />
			</div>
			<button
				type="button"
				class="press absolute right-3 top-3 inline-flex h-11 items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium shadow-md"
				onclick={locate}
				disabled={gpsBusy}
			>
				{#if gpsBusy}<LoaderCircle class="h-4 w-4 animate-spin" aria-hidden="true" />{:else}<LocateFixed class="h-4 w-4" aria-hidden="true" />{/if}
				Find me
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

	<div class="sheet flex flex-col gap-3 border-t px-4 pb-5 pt-4">
		<p class="text-xs text-muted-foreground" role="status" aria-live="polite">{note}</p>
		<p class="min-h-10 text-sm font-medium text-foreground" aria-live="polite">
			{#if looking}<span class="text-muted-foreground">Finding the address…</span>{:else}{preview || 'The address under the pin shows here.'}{/if}
		</p>
		<button
			type="button"
			class="press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
			onclick={confirm}
			disabled={!!failed || loading || confirming}
		>
			{#if confirming}<LoaderCircle class="h-4 w-4 animate-spin" aria-hidden="true" />{/if}
			Confirm location
		</button>
		<button type="button" class="press min-h-10 text-sm font-medium text-foreground underline underline-offset-4" onclick={onclose}>
			Type the address instead
		</button>
	</div>
</div>

<style>
	.picker {
		animation: picker-in 220ms ease-out;
	}
	@keyframes picker-in {
		from {
			opacity: 0;
			transform: translateY(12px);
		}
	}
	.press {
		transition: transform 150ms ease;
	}
	.press:active:not(:disabled) {
		transform: scale(0.97);
	}
	@media (prefers-reduced-motion: reduce) {
		.picker {
			animation: none;
		}
		.press {
			transition: none;
		}
		.press:active:not(:disabled) {
			transform: none;
		}
	}
</style>
