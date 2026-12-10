import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, fireEvent, waitFor } from '@testing-library/svelte'
import { tick } from 'svelte'

// Shop the video (GoCommerce D503): a card per product that has a video, a tap opens them full screen
// like reels, and each reel's Add to bag adds the product, asking for a size first when it has sizes.

const { addOrUpdate } = vi.hoisted(() => ({ addOrUpdate: vi.fn() }))
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => ({ addOrUpdate }), getSettingState: () => ({}) }))
vi.mock('$app/state', () => ({ page: { data: { store: { currency: { code: 'INR' } } }, url: new URL('http://shop.test/') } }))

import ShoppableVideos from '../src/lib/composer/sections/ShoppableVideos.svelte'
import { cartDrawerHold } from '../src/lib/components/nav/cart-drawer-hold.svelte'

const tee = {
	id: 1, slug: 'tee', title: 'Plain tee', thumbnail: 'https://cdn.test/tee.jpg', videos: ['https://cdn.test/tee.mp4'],
	options: [], variants: [{ id: 11, price: 499 }]
}
const dress = {
	id: 2, slug: 'dress', title: 'Gown', thumbnail: 'https://cdn.test/gown.jpg', videos: ['https://cdn.test/gown.mp4'],
	options: [{ id: 'size', title: 'Size', values: [{ value: 'S' }, { value: 'M' }] }],
	variants: [
		{ id: 21, price: 1490, options: [{ optionId: 'size', value: 'S' }], stock: 3 },
		{ id: 22, price: 1490, options: [{ optionId: 'size', value: 'M' }], stock: 3 }
	]
}
const noVideo = { id: 3, slug: 'cap', title: 'Cap', thumbnail: 'https://cdn.test/cap.jpg', videos: [], options: [], variants: [{ id: 31, price: 199 }] }
const section = (products: any[]) => ({ id: 'reels', type: 'shoppable-videos', settings: { heading: 'Shop the video' }, products })

beforeAll(() => {
	HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve())
	HTMLMediaElement.prototype.pause = vi.fn()
	Element.prototype.scrollIntoView = vi.fn()
	Element.prototype.animate ??= (() => ({ finished: Promise.resolve(), cancel() {}, onfinish: null })) as any
	window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any
	;(globalThis as any).IntersectionObserver ??= class {
		observe() {}
		disconnect() {}
	}
})
beforeEach(() => {
	addOrUpdate.mockReset()
	addOrUpdate.mockResolvedValue(undefined)
})

describe('Shop the video', () => {
	it('draws a card for each product with a video, and nothing without any', () => {
		const { getAllByRole, container } = render(ShoppableVideos, { section: section([tee, noVideo, dress]) })
		expect(getAllByRole('button', { name: /Play the video of/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
			'Play the video of Plain tee',
			'Play the video of Gown'
		])
		expect(container.textContent).toContain('₹499')
		const empty = render(ShoppableVideos, { section: section([noVideo]) })
		expect(empty.container.querySelector('[data-testid="shoppable-videos"]')).toBeNull()
	})

	it('opens full screen at the tapped video, muted until the speaker is pressed', async () => {
		const { getByRole } = render(ShoppableVideos, { section: section([tee, dress]) })
		await fireEvent.click(getByRole('button', { name: 'Play the video of Gown' }))
		const viewer = document.querySelector('[role="dialog"]')!
		expect(viewer.getAttribute('aria-label')).toBe('Shop the video')
		const reels = viewer.querySelectorAll('[data-index]')
		// Opened on the last one, so another round already follows it: the swipe never ends.
		expect(reels.length).toBe(4)
		expect([...reels].map((r) => r.querySelector('[data-testid="reel-product"] a')?.getAttribute('href'))).toEqual(['/products/tee', '/products/dress', '/products/tee', '/products/dress'])
		const video = reels[1].querySelector('video')!
		expect(video.muted).toBe(true)
		const sound = reels[1].querySelector<HTMLButtonElement>('[data-testid="reel-sound"]')!
		await fireEvent.click(sound)
		expect(video.muted).toBe(false)
		expect(sound.getAttribute('aria-label')).toBe('Mute video')
	})

	it('adds a one-size product straight to the bag', async () => {
		const { getByRole } = render(ShoppableVideos, { section: section([tee]) })
		await fireEvent.click(getByRole('button', { name: 'Play the video of Plain tee' }))
		await fireEvent.click(document.querySelector<HTMLButtonElement>('[data-testid="reel-add"]')!)
		await waitFor(() => expect(addOrUpdate).toHaveBeenCalledWith({ qty: 1, productId: 1, variantId: 11 }))
		await waitFor(() => expect(document.querySelector('[data-testid="reel-add"]')!.textContent).toContain('Added to bag'))
	})

	it('asks for a size first, then adds the size picked', async () => {
		const { getByRole } = render(ShoppableVideos, { section: section([dress]) })
		await fireEvent.click(getByRole('button', { name: 'Play the video of Gown' }))
		await fireEvent.click(document.querySelector<HTMLButtonElement>('[data-testid="reel-add"]')!)
		expect(addOrUpdate).not.toHaveBeenCalled()
		const sheet = await waitFor(() => {
			const el = document.querySelector('[data-testid="reel-size-sheet"]')
			if (!el) throw new Error('no size sheet')
			return el
		})
		const m = [...sheet.querySelectorAll<HTMLButtonElement>('[data-testid="reel-size-option"]')].find((b) => b.textContent?.trim() === 'M')!
		await fireEvent.click(m)
		await waitFor(() => expect(addOrUpdate).toHaveBeenCalledWith({ qty: 1, productId: 2, variantId: 22 }))
		// The sheet sits outside the viewer; closing it hands focus back, so Escape still closes the viewer.
		await waitFor(() => expect(document.activeElement?.getAttribute('data-testid')).toBe('reel-add'))
	})

	it('fetches no video until the shopper does something, then plays one card at a time', async () => {
		const real = (globalThis as any).IntersectionObserver
		;(globalThis as any).IntersectionObserver = class {
			constructor(private cb: (e: any[]) => void) {}
			observe(el: Element) {
				this.cb([{ isIntersecting: true, target: el }])
			}
			disconnect() {}
		}
		try {
			const { container } = render(ShoppableVideos, { section: section([tee, dress]) })
			await tick()
			expect(container.querySelectorAll('video')).toHaveLength(0)
			window.dispatchEvent(new Event('scroll'))
			await tick()
			const videos = container.querySelectorAll('video')
			expect(videos).toHaveLength(1)
			expect(videos[0].muted).toBe(true)
			expect(videos[0].closest('li')!.textContent).toContain('Plain tee')
		} finally {
			;(globalThis as any).IntersectionObserver = real
		}
	})

	it('stays open when the size sheet takes back its own history entry, and closes on its own back', async () => {
		const { getByRole } = render(ShoppableVideos, { section: section([tee]) })
		await fireEvent.click(getByRole('button', { name: 'Play the video of Plain tee' }))
		expect(document.querySelector('[aria-label="Shop the video"]')).toBeTruthy()
		// The sheet closing goes back to the viewer's own entry.
		window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
		await tick()
		expect(document.querySelector('[aria-label="Shop the video"]')).toBeTruthy()
		// Back past it closes the viewer.
		history.replaceState({}, '')
		window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
		await tick()
		expect(document.querySelector('[aria-label="Shop the video"]')).toBeNull()
	})

	it('holds the bag drawer shut while the viewer is open, and offers View bag after an add', async () => {
		const { getByRole } = render(ShoppableVideos, { section: section([tee]) })
		expect(cartDrawerHold.count).toBe(0)
		await fireEvent.click(getByRole('button', { name: 'Play the video of Plain tee' }))
		expect(cartDrawerHold.count).toBe(1)
		await fireEvent.click(document.querySelector<HTMLButtonElement>('[data-testid="reel-add"]')!)
		await waitFor(() => expect(document.querySelector('[role="dialog"] a[href="/cart"]')?.textContent).toBe('View bag'))
		await fireEvent.click(document.querySelector<HTMLButtonElement>('[aria-label="Close"]')!)
		window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
		await waitFor(() => expect(cartDrawerHold.count).toBe(0))
	})
	it("shows each video's product on a card of its own: picture, name, price and Add to bag", async () => {
		const scarf = { ...tee, id: 5, slug: 'scarf', title: 'Scarf', videos: ['https://cdn.test/scarf.mp4'] }
		const { getByRole } = render(ShoppableVideos, { section: section([tee, dress, scarf]) })
		await fireEvent.click(getByRole('button', { name: 'Play the video of Plain tee' }))
		const card = document.querySelector('[data-index="0"] [data-testid="reel-product"]')!
		expect(card.querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/tee.jpg')
		expect(card.textContent).toContain('Plain tee')
		expect(card.textContent).toContain('₹499')
		expect(card.querySelector('[data-testid="reel-add"]')).toBeTruthy()
		// Started at the first of three, one round so far.
		expect(document.querySelectorAll('[role="dialog"] [data-index]')).toHaveLength(3)
	})
})
