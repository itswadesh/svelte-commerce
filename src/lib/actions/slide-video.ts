import type { Action } from 'svelte/action'

/**
 * A gallery video plays muted, and only while its slide is the one showing: moving on pauses it,
 * and coming back plays it again. With reduced motion it never starts by itself; the shopper gets
 * its controls instead. `active` is whether its slide is showing now.
 */
export const slideVideo: Action<HTMLVideoElement, boolean> = (video, active) => {
	const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
	video.muted = true
	video.playsInline = true
	video.loop = true
	video.controls = still
	const show = (on: boolean) => {
		if (!on) video.pause()
		// A browser may refuse even a muted play (data saver, low power); the picture then waits.
		else if (!still) video.play()?.catch(() => {})
	}
	show(active)
	return { update: show }
}
