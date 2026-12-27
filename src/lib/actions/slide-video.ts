import type { Action } from 'svelte/action'

/** Whether the video's slide is showing, and whether the shopper turned its sound on. */
export type SlideVideoState = boolean | { active: boolean; sound?: boolean; controls?: boolean }

/**
 * A gallery video plays only while its slide is the one showing: moving on pauses it, and coming
 * back plays it again. It is muted unless the shopper turned the sound on. With reduced motion it
 * never starts by itself; the shopper gets its controls instead.
 */
export const slideVideo: Action<HTMLVideoElement, SlideVideoState> = (video, state) => {
	const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
	video.playsInline = true
	video.loop = true
	// The full-screen view always shows the player's own controls; inline, only reduced motion does.
	video.controls = still || (typeof state === 'object' && !!state.controls)
	const show = (s: SlideVideoState) => {
		const { active, sound = false } = typeof s === 'boolean' ? { active: s } : s
		video.muted = !sound
		if (!active) video.pause()
		// A browser may refuse even a muted play (data saver, low power); the picture then waits.
		else if (!still) video.play()?.catch(() => {})
	}
	show(state)
	return { update: show }
}
