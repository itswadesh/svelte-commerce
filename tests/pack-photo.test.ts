import { describe, expect, it, vi, beforeAll } from 'vitest'
import { render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { packGallery, packPhotosOf } from '../src/lib/product/packs.svelte'

// Each choice shows only its own pictures. A pack size saved with its own photo (GoCommerce,
// connector 0.127.0) is the whole gallery once it is chosen: a shopper picking "Pack of 12" sees the
// box, not the single beside it. Single never shows a pack's photo, even when the variant falls back
// to the product's pictures and those include it.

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
	it('shows only the chosen pack’s photo', () => {
		expect(packGallery(box, [single, side, boxShot], [boxShot])).toEqual([boxShot])
		expect(packGallery(box, [single], [boxShot])).toEqual([boxShot])
	})
	it('shows Single without any pack’s photo', () => {
		// A variant with no pictures of its own shows the product's, and the box is one of them.
		expect(packGallery(null, [single, side, boxShot], [boxShot])).toEqual([single, side])
	})
	it('shows a pack with no photo as the variant’s pictures, without other packs’ photos', () => {
		expect(packGallery(carton, [single, boxShot, side], [boxShot])).toEqual([single, side])
		expect(packGallery({ ...box, image: ' ' }, [single, side], [boxShot])).toEqual([single, side])
		expect(packGallery({ ...box, image: undefined }, [single, side], [boxShot])).toEqual([single, side])
	})
	it('never empties the gallery', () => {
		expect(packGallery(null, [boxShot], [boxShot])).toEqual([boxShot])
		expect(packGallery(null, [], [boxShot])).toEqual([])
	})
	it('leaves a gallery alone when no pack has a photo', () => {
		const images = [single, side]
		expect(packGallery(null, images)).toBe(images)
		expect(packGallery(carton, images, [])).toBe(images)
	})
})

describe('packPhotosOf', () => {
	it('collects every pack photo across the variants', () => {
		const variants = [{ packs: [box, carton] }, { packs: [{ ...box, id: '7', image: ` ${side} ` }] }, { packs: null }, {}]
		expect(packPhotosOf(variants)).toEqual([boxShot, side])
		expect(packPhotosOf(undefined)).toEqual([])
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

	const slideCount = (c: HTMLElement) => c.querySelectorAll('[role="button"][tabindex="0"].sm\\:mb-5').length

	it('shows only the chosen pack’s photo, and Single without it', async () => {
		// The product's pictures, which the variant falls back to, include the box.
		const product = [single, side, boxShot]
		const singleShown = packGallery(null, product, [boxShot])
		const { container, rerender } = render(ProductGallery, { images: singleShown })
		expect(slideCount(container)).toBe(2)
		expect(primary(container, singleShown)).toBe(single)

		// The shopper picks "Pack of 12": the box alone, on show.
		const withBox = packGallery(box, singleShown, [boxShot])
		await rerender({ images: withBox, focus: boxShot })
		flushSync()
		expect(slideCount(container)).toBe(1)
		expect(primary(container, withBox)).toBe(boxShot)

		// "Carton of 48" has no photo: the single's pictures as before.
		await rerender({ images: packGallery(carton, singleShown, [boxShot]), focus: '' })
		flushSync()
		expect(slideCount(container)).toBe(2)
		expect(primary(container, singleShown)).toBe(single)
	})

	it('turns to a focused picture that is not first', async () => {
		const { container } = render(ProductGallery, { images: [single, side], focus: side })
		flushSync()
		expect(primary(container, [single, side])).toBe(side)
	})
})
