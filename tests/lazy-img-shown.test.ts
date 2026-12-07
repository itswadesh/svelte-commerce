import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/svelte'
import { page } from '$app/state'

vi.mock('@misiki/kitcommerce-core/utils', () => import('../node_modules/@misiki/kitcommerce-core/dist/utils/image-cdn.js'))

const { default: LazyImg } = await import('$lib/core/components/image/lazy-img.svelte')

beforeEach(() => {
	page.data = {}
})

// A lazy picture stays clear until app.html marks it `data-shown` on load (app.css). When the bag or
// checkout refreshes, Svelte applies the picture's attributes again; an attribute it held as
// `undefined` was then taken off, the picture went clear, and with the same address no load came to
// bring it back: "images sometimes missing in the cart and checkout".
describe('LazyImg keeps a loaded picture shown', () => {
	for (const cdn of [false, true]) {
		it(`after its attributes are applied again (${cdn ? 'image CDN' : 'no CDN'})`, async () => {
			if (cdn) page.data = { store: { plugins: { imageCdn: { active: true, provider: 'cloudflare', url: 'https://img.example/i' } } } }
			const { container, rerender } = render(LazyImg, { src: 'https://shop.example/a.webp', alt: 'Shirt', priority: true })
			const img = container.querySelector('img')!
			img.dispatchEvent(new Event('load'))
			img.setAttribute('data-shown', '') // what app.html's load listener does
			await rerender({ src: 'https://shop.example/a.webp', alt: 'Blue shirt', priority: true })
			expect(container.querySelector('img')).toBe(img)
			expect(img.hasAttribute('data-shown')).toBe(true)
		})
	}

	it('tries a picture that failed once more before giving up', async () => {
		vi.useFakeTimers()
		try {
			const { container } = render(LazyImg, { src: 'https://shop.example/a.webp', alt: 'Shirt', priority: true })
			const img = container.querySelector('img')!
			const asked: string[] = []
			const set = img.setAttribute.bind(img)
			img.setAttribute = (name: string, value: string) => {
				if (name === 'src') asked.push(value)
				set(name, value)
			}
			img.setAttribute('data-shown', '') // app.html marks a failed picture too
			img.dispatchEvent(new Event('error'))
			vi.advanceTimersByTime(2000)
			// Asked again at the same address, and clear again until it arrives.
			expect(asked).toEqual(['https://shop.example/a.webp'])
			expect(img.hasAttribute('data-shown')).toBe(false)
			img.dispatchEvent(new Event('error'))
			vi.advanceTimersByTime(2000)
			expect(asked).toHaveLength(1)
		} finally {
			vi.useRealTimers()
		}
	})
})
