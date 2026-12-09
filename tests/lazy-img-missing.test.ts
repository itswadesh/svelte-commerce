import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/svelte'
import { page } from '$app/state'

vi.mock('@misiki/kitcommerce-core/utils', () => import('../node_modules/@misiki/kitcommerce-core/dist/utils/image-cdn.js'))

const { default: LazyImg } = await import('$lib/core/components/image/lazy-img.svelte')

beforeEach(() => {
	page.data = {}
})

// A product with no photo showed the browser's broken-image glyph and its alt text in the bag's
// "You may be interested in" row. The shared picture now draws the empty-picture surface instead,
// for every caller: no address, or one that fails even when asked again.
describe('LazyImg with no picture', () => {
	it('shows the empty surface, not an <img>, when there is no address', () => {
		const { container, getByTestId } = render(LazyImg, { src: '', alt: 'Tote bag', priority: true })
		expect(container.querySelector('img')).toBeNull()
		expect(getByTestId('lazy-img-empty').getAttribute('aria-label')).toBe('Tote bag')
	})

	it('shows it after a picture fails twice, and a new address brings the picture back', async () => {
		vi.useFakeTimers()
		try {
			const { container, rerender } = render(LazyImg, { src: 'https://shop.example/gone.webp', alt: 'Pouch', priority: true })
			const img = container.querySelector('img')!
			img.dispatchEvent(new Event('error'))
			expect(container.querySelector('[data-testid="lazy-img-empty"]')).toBeNull() // asked once more first
			vi.advanceTimersByTime(2000)
			img.dispatchEvent(new Event('error'))
			await Promise.resolve()
			await vi.runAllTimersAsync()
			expect(container.querySelector('img')).toBeNull()
			expect(container.querySelector('[data-testid="lazy-img-empty"]')).not.toBeNull()

			await rerender({ src: 'https://shop.example/new.webp', alt: 'Pouch', priority: true })
			expect(container.querySelector('img')?.getAttribute('src')).toBe('https://shop.example/new.webp')
		} finally {
			vi.useRealTimers()
		}
	})
})
