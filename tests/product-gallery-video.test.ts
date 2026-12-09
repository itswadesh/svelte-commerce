import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render } from '@testing-library/svelte'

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
	window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any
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
})
