<script lang="ts">
	// The merchant's own photos taken round the piece, turned by dragging. Loaded only when a
	// shopper opens the 360° view (viewer-3d.svelte imports this file on demand).
	import { onMount } from 'svelte'
	import { SvelteSet } from 'svelte/reactivity'
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'
	import { frameWidth, nearestLoaded, spinLoadOrder, turnFrame, type ViewPicture } from '$lib/product/views-3d'

	let {
		frames,
		title = '',
		reducedMotion = false,
		onready,
		onerror,
		onprogress,
		oninteract
	}: {
		frames: ViewPicture[]
		title?: string
		reducedMotion?: boolean
		onready?: () => void
		onerror?: (err: unknown) => void
		onprogress?: (fraction: number) => void
		oninteract?: () => void
	} = $props()

	const count = $derived(frames.length)
	let host: HTMLDivElement
	let urls: string[] = $state([])
	const loaded = new SvelteSet<number>()
	let index = $state(0)
	const shown = $derived(nearestLoaded(index, loaded, count))
	let scale = $state(1)
	let origin = $state('50% 50%')

	const MAX_SCALE = 3
	const ZOOM = 1.4

	export function turn(x: number, _y = 0) {
		stopFling()
		index = turnFrame(index, x, count)
	}

	export function zoom(direction: 1 | -1) {
		origin = '50% 50%'
		scale = Math.min(MAX_SCALE, Math.max(1, direction > 0 ? scale * ZOOM : scale / ZOOM))
	}

	export function reset() {
		stopFling()
		index = 0
		scale = 1
	}

	onMount(() => {
		// Sized like the gallery's own pictures, through the store's resizer, so a frame costs no more
		// than a photo does.
		const width = frameWidth(host.clientWidth, window.devicePixelRatio || 1)
		urls = frames.map((f) => getImageCDNUrl(f.url, width, 0))
		let gone = false
		const order = spinLoadOrder(count)
		let next = 0
		let done = 0
		// A few at a time, coarse turn first (spinLoadOrder), so dragging works long before the last.
		const pull = async (): Promise<void> => {
			while (!gone && next < order.length) {
				const i = order[next++]
				const img = new Image()
				img.decoding = 'async'
				img.src = urls[i]
				try {
					await img.decode()
					if (gone) return
					loaded.add(i)
					if (i === order[0]) onready?.()
				} catch (err) {
					// The first frame is the one on show: without it there is no view to turn.
					if (!gone && i === order[0]) return onerror?.(err)
				}
				done++
				onprogress?.(done / count)
			}
		}
		void pull().then(() => Promise.all([pull(), pull(), pull()]))
		return () => {
			gone = true
			stopFling()
		}
	})

	// Dragging: one finger or the mouse turns the piece, two fingers pinch to zoom.
	const pointers = new Map<number, { x: number; y: number }>()
	let drag: { x: number; from: number; t: number; v: number } | null = null
	let pinch: { distance: number; scale: number } | null = $state(null)
	let fling = 0

	const step = () => Math.max(6, (host?.clientWidth || 360) / Math.max(count, 1))

	function stopFling() {
		if (fling) cancelAnimationFrame(fling)
		fling = 0
	}

	function down(e: PointerEvent) {
		if (e.button !== 0) return
		stopFling()
		host.setPointerCapture?.(e.pointerId)
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
		oninteract?.()
		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()]
			const rect = host.getBoundingClientRect()
			origin = `${((a.x + b.x) / 2 - rect.left).toFixed(0)}px ${((a.y + b.y) / 2 - rect.top).toFixed(0)}px`
			pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale }
			drag = null
		} else if (pointers.size === 1) {
			drag = { x: e.clientX, from: index, t: e.timeStamp, v: 0 }
		}
	}

	function move(e: PointerEvent) {
		if (!pointers.has(e.pointerId)) return
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
		if (pinch && pointers.size === 2) {
			const [a, b] = [...pointers.values()]
			scale = Math.min(MAX_SCALE, Math.max(1, (pinch.scale * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.distance))
			return
		}
		if (!drag) return
		const steps = (e.clientX - drag.x) / step()
		const next = turnFrame(drag.from, steps, count)
		const dt = Math.max(e.timeStamp - drag.t, 1)
		// Frames per millisecond, smoothed, for the throw when the finger lifts.
		drag.v = 0.8 * drag.v + 0.2 * (turnSteps(index, next) / dt)
		drag.t = e.timeStamp
		index = next
	}

	function up(e: PointerEvent) {
		pointers.delete(e.pointerId)
		if (pointers.size < 2) pinch = null
		if (!drag || pointers.size) return
		const v = drag.v
		drag = null
		// A throw keeps turning and slows to a stop; under reduced motion the piece stops where it is let go.
		if (reducedMotion || Math.abs(v) < 0.01) return
		let speed = v
		let at = index
		let last = performance.now()
		const glide = (now: number) => {
			const dt = now - last
			last = now
			speed *= Math.pow(0.994, dt)
			at += speed * dt
			index = turnFrame(0, at, count)
			fling = Math.abs(speed) > 0.004 ? requestAnimationFrame(glide) : 0
		}
		fling = requestAnimationFrame(glide)
	}

	// The short way round from one frame to another, signed.
	function turnSteps(from: number, to: number) {
		const d = (((to - from) % count) + count) % count
		return d > count / 2 ? d - count : d
	}

	// A mouse wheel zooms only while the shopper is working with the view (it has focus); before that
	// it scrolls the page past it as it would past a photo.
	function wheel(node: HTMLElement) {
		const on = (e: WheelEvent) => {
			if (!node.closest('[data-viewer-stage]')?.contains(document.activeElement)) return
			e.preventDefault()
			zoom(e.deltaY < 0 ? 1 : -1)
		}
		node.addEventListener('wheel', on, { passive: false })
		return { destroy: () => node.removeEventListener('wheel', on) }
	}
</script>

<div
	bind:this={host}
	use:wheel
	class="absolute inset-0 cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	role="presentation"
>
	{#if urls.length && loaded.size}
		<img
			src={urls[shown]}
			alt={frames[shown]?.alt || `${title}, turned ${Math.round((shown / Math.max(count, 1)) * 360)}°`}
			class="pointer-events-none h-full w-full object-contain object-center"
			class:spin-frame--eased={!pinch}
			style:transform="scale({scale})"
			style:transform-origin={origin}
			draggable="false"
		/>
	{/if}
</div>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.spin-frame--eased {
			transition: transform var(--motion-fast) var(--motion-ease);
		}
	}
</style>
