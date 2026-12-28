import { describe, expect, it, vi, beforeAll } from 'vitest'
import { render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { packGallery } from '../src/lib/product/packs.svelte'

// A pack size saved with its own photo (GoCommerce, connector 0.127.0) leads the gallery once it is
// chosen: a shopper picking "Pack of 12" sees the box, not the single.

const single = 'https://cdn.example/single.jpg'
const side = 'https://cdn.example/side.jpg'
const boxShot = 'https://cdn.example/box.jpg'
const box = { id: '5', name: 'Pack of 12', units: 12, price: 270, available: 3, inStock: true, image: boxShot }
const carton = { id: '6', name: 'Carton of 48', units: 48, price: 1000, available: 1, inStock: true, image: null }

vi.mock('$lib/core/stores/index.js', () => ({ getSettingState: vi.fn(() => ({})) }))
vi.mock('$app/state', () => ({
	page: { data: { product: { title: 'Biscuits' }, store: { productImageAspectRatio: '1:1' } }, url: new URL('http://shop.test/') }
}))

import ProductGallery from '../src/routes/(www)/products/[slug]/components/product-gallery.svelte'

beforeAll(() => {
	Element.prototype.animate ??= (() => ({ finished: Promise.resolve(), cancel() {}, onfinish: null })) as any
	window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as any
})

describe('packGallery', () => {
	it('puts the pack’s photo first, once', () => {
		expect(packGallery(box, [single, side, boxShot])).toEqual([boxShot, single, side])
	})
	it('adds a photo the shown colour does not list', () => {
		expect(packGallery(box, [single])).toEqual([boxShot, single])
	})
	it('leaves the gallery alone with no pack, or a pack with no photo', () => {
		const images = [single, side]
		expect(packGallery(null, images)).toBe(images)
		expect(packGallery(carton, images)).toBe(images)
		expect(packGallery({ ...box, image: ' ' }, images)).toBe(images)
		expect(packGallery({ ...box, image: undefined }, images)).toBe(images)
	})
})

describe('the product gallery', () => {
	// The slide on show is the one marked primary; its picture may still be waiting to load, so it is
	// named by its place among the slides.
	const primary = (c: HTMLElement, images: string[]) => {
		const slides = [...c.querySelectorAll('[data-vt-gallery-primary], [role="button"][tabindex="0"].sm\\:mb-5')]
		const at = slides.findIndex((el) => el.hasAttribute('data-vt-gallery-primary'))
		return at >= 0 ? images[at] : ''
	}

	it('leads with the chosen pack’s photo, and turns to it', async () => {
		const shown = [single, side, boxShot]
		const { container, rerender } = render(ProductGallery, { images: shown })
		expect(primary(container, shown)).toBe(single)

		// The shopper picks "Pack of 12": the box leads and is the slide on show.
		const withBox = packGallery(box, shown)
		await rerender({ images: withBox, focus: boxShot })
		flushSync()
		expect(withBox[0]).toBe(boxShot)
		expect(primary(container, withBox)).toBe(boxShot)

		// "Carton of 48" has no photo: the colour's pictures as before.
		await rerender({ images: packGallery(carton, shown), focus: '' })
		flushSync()
		expect(primary(container, shown)).toBe(single)
	})

	it('turns to a focused picture that is not first', async () => {
		const { container } = render(ProductGallery, { images: [single, side], focus: side })
		flushSync()
		expect(primary(container, [single, side])).toBe(side)
	})
})
