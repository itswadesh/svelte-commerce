import { describe, it, expect, vi, afterEach } from 'vitest'
import { slideVideo } from '../src/lib/actions/slide-video'

// A gallery video plays muted only while its slide shows, pauses when the shopper moves on and plays
// again on coming back; with reduced motion it never starts itself and shows its controls.

const video = () => {
	const v = document.createElement('video')
	v.play = vi.fn(() => Promise.resolve())
	v.pause = vi.fn()
	return v
}
const motion = (reduce: boolean) =>
	vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q }))

afterEach(() => vi.unstubAllGlobals())

describe('slideVideo', () => {
	it('plays muted and inline on its slide, pauses off it, and plays again on return', () => {
		motion(false)
		const v = video()
		const action = slideVideo(v, true) as { update: (on: boolean) => void }
		expect(v.muted).toBe(true)
		expect(v.playsInline).toBe(true)
		expect(v.controls).toBe(false)
		expect(v.play).toHaveBeenCalledTimes(1)

		action.update(false)
		expect(v.pause).toHaveBeenCalledTimes(1)
		action.update(true)
		expect(v.play).toHaveBeenCalledTimes(2)
	})

	it('shows its controls where asked, in the full-screen view, and still never plays with sound', () => {
		motion(false)
		const v = video()
		slideVideo(v, { active: true, controls: true })
		expect(v.controls).toBe(true)
		expect(v.muted).toBe(true)
	})

	it('stays paused on a slide that is not showing', () => {
		motion(false)
		const v = video()
		slideVideo(v, false)
		expect(v.play).not.toHaveBeenCalled()
		expect(v.pause).toHaveBeenCalled()
	})

	it('never starts by itself with reduced motion, and shows its controls', () => {
		motion(true)
		const v = video()
		const action = slideVideo(v, true) as { update: (on: boolean) => void }
		expect(v.play).not.toHaveBeenCalled()
		expect(v.controls).toBe(true)
		action.update(false)
		expect(v.pause).toHaveBeenCalled()
	})

	it('waits quietly when the browser refuses to play', async () => {
		motion(false)
		const v = video()
		v.play = vi.fn(() => Promise.reject(new DOMException('no', 'NotAllowedError')))
		expect(() => slideVideo(v, true)).not.toThrow()
		await Promise.resolve()
	})

	it('plays with sound only when the shopper turned it on, and mutes again off the slide', () => {
		motion(false)
		const v = video()
		const action = slideVideo(v, { active: true, sound: false }) as { update: (s: { active: boolean; sound?: boolean }) => void }
		expect(v.muted).toBe(true)
		action.update({ active: true, sound: true })
		expect(v.muted).toBe(false)
		action.update({ active: false, sound: false })
		expect(v.muted).toBe(true)
		expect(v.pause).toHaveBeenCalled()
	})
})
