import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, fireEvent } from '@testing-library/svelte'

// A gallery video fills the same frame as the pictures, in the store's picture shape and cropped to
// it, so it sits edge to edge like they do rather than in a square with bars beside it.

vi.mock('$lib/core/stores/index.js', () => ({ getSettingState: vi.fn(() => ({})) }))
vi.mock('$app/state', () => ({
	page: { data: { product: { title: 'Gown', videos: ['https://cdn.test/clip.mp4'] }, store: { productImageAspectRatio: '3:4' } }, url: new URL('http://shop.test/') }
}))

import ProductGallery from '../src/routes/(www)/products/[slug]/components/product-gallery.svelte'

beforeAll(() => {
	HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve())
	HTMLMediaElement.prototype.pause = vi.fn()
	// The full-screen view fades in through the Web Animations API, which jsdom does not have.
	Element.prototype.animate ??= (() => ({ finished: Promise.resolve(), cancel() {}, onfinish: null })) as any
	// A computer-width screen: these tests switch slides through the thumbnail rail, which a phone never builds.
	window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as any
})

describe('product gallery video', () => {
	it('fills the picture frame like the pictures do', () => {
		const { container } = render(ProductGallery, { images: ['https://cdn.test/a.jpg', 'https://cdn.test/clip.mp4'] })
		const main = container.querySelector('.edp-gallery .min-w-0.flex-1')!
		const frames = [...main.querySelectorAll<HTMLElement>('.edp-gallery__frame')]
		const pictureFrame = frames.find((f) => !f.querySelector('video'))!
		const videoFrame = frames.find((f) => f.querySelector('video'))!
		expect(videoFrame).toBeTruthy()
		expect(videoFrame.getAttribute('style')).toBe(pictureFrame.getAttribute('style'))
		expect(videoFrame.getAttribute('style')).toContain('3 / 4')
		const video = videoFrame.querySelector('video')!
		expect(video.className).toMatch(/\bw-full\b/)
		expect(video.className).toMatch(/\bh-full\b/)
		expect(video.className).toMatch(/\bobject-cover\b/)
		expect(video.className).not.toMatch(/aspect-square/)
	})

	// A colour's own video (InstyleGlam, 2026-12-27): picking the colour swaps the gallery to that
	// colour's list, and the video there waits behind the colour's photograph, muted and inline.
	it('plays a picked colour’s video behind that colour’s photograph, and reloads on a swap', async () => {
		const { container, rerender } = render(ProductGallery, { images: ['https://cdn.test/rose.mp4', 'https://cdn.test/rose.jpg'] })
		const main = () => container.querySelector('.edp-gallery .min-w-0.flex-1')!
		const video = main().querySelector('video')!
		expect(video.getAttribute('poster')).toBe('https://cdn.test/rose.jpg')
		expect(video.muted).toBe(true)
		expect(video.hasAttribute('playsinline')).toBe(true)
		expect(video.getAttribute('preload')).toBe('metadata')
		expect(video.querySelector('source')!.getAttribute('src')).toBe('https://cdn.test/rose.mp4')

		await rerender({ images: ['https://cdn.test/navy.jpg', 'https://cdn.test/navy.webm'] })
		const swapped = main().querySelector('video')!
		expect(swapped.querySelector('source')!.getAttribute('src')).toBe('https://cdn.test/navy.webm')
		expect(swapped.getAttribute('poster')).toBe('https://cdn.test/navy.jpg')
		// Not the slide on show, so it fetches nothing until the shopper gets there.
		expect(swapped.getAttribute('preload')).toBe('none')
	})
})

describe('product gallery video sound', () => {
	it('starts muted, the button turns the sound on and off, and another slide mutes it again', async () => {
		const { container, getAllByRole } = render(ProductGallery, { images: ['https://cdn.test/a.jpg', 'https://cdn.test/clip.mp4'] })
		const main = container.querySelector('.edp-gallery .min-w-0.flex-1')!
		const video = main.querySelector('video')!
		const thumbs = getAllByRole('button', { name: 'View full image' })
		await fireEvent.click(thumbs[1]) // the video's slide
		const button = main.querySelector<HTMLButtonElement>('[data-testid="video-sound"]')!
		expect(video.muted).toBe(true)
		expect(button.getAttribute('aria-label')).toBe('Unmute video')

		await fireEvent.click(button)
		expect(video.muted).toBe(false)
		expect(button.getAttribute('aria-label')).toBe('Mute video')
		expect(container.querySelector('[role="dialog"]')).toBeNull() // the tap did not open the full-screen view

		await fireEvent.click(thumbs[0]) // away to the picture
		expect(video.muted).toBe(true)
		expect(video.pause).toHaveBeenCalled()
		await fireEvent.click(thumbs[1]) // and back: playing, still muted
		expect(video.muted).toBe(true)
		expect(button.getAttribute('aria-label')).toBe('Unmute video')
	})
})

describe('product gallery video, full screen', () => {
	it('fits the video whole across the slide like a picture, with its own sound button', async () => {
		const { container, getAllByRole } = render(ProductGallery, { images: ['https://cdn.test/a.jpg', 'https://cdn.test/clip.mp4'] })
		await fireEvent.click(getAllByRole('button', { name: 'View full image' })[1])
		const slide = container.querySelector<HTMLElement>('.edp-gallery .min-w-0.flex-1 [role="button"][data-vt-gallery-primary]')!
		await fireEvent.click(slide) // open the full-screen view on the video
		const dialog = document.querySelector('[role="dialog"]')!
		expect(dialog).toBeTruthy()
		const video = dialog.querySelector('video')!
		expect(video.className).toMatch(/\bh-full\b/)
		expect(video.className).toMatch(/\bw-full\b/)
		expect(video.className).toMatch(/\bobject-contain\b/)
		expect(video.className).not.toMatch(/aspect-square/)

		const button = dialog.querySelector<HTMLButtonElement>('[data-testid="video-sound"]')!
		expect(video.muted).toBe(true)
		await fireEvent.click(button)
		expect(video.muted).toBe(false)
		expect(button.getAttribute('aria-label')).toBe('Mute video')
		expect(document.querySelector('[role="dialog"]')).toBeTruthy() // the tap kept the view open
	})
})

describe('product gallery on a phone', () => {
	it('builds no thumbnail rail, which a phone would only hide', () => {
		const wide = window.matchMedia
		window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any
		try {
			const { container, queryAllByRole } = render(ProductGallery, { images: ['https://cdn.test/a.jpg', 'https://cdn.test/clip.mp4'] })
			expect(queryAllByRole('button', { name: 'View full image' })).toHaveLength(0)
			expect(container.querySelectorAll('.edp-gallery video')).toHaveLength(1) // the main slide's only
		} finally {
			window.matchMedia = wide
		}
	})
})
