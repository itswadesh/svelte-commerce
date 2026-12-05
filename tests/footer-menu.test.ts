import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/svelte'
import FooterMenu from '../src/lib/components/common/footer-menu.svelte'

// The footer's link columns. Beside the newsletter at about 1024px the menu had ~150px, and
// fixed thirds made each column ~29px wide, so "About us" broke a word a line.

describe('the footer menu', () => {
	it('fits as many 9rem columns as there is room for, instead of fixed thirds', () => {
		const { container } = render(FooterMenu, {
			props: { items: [{ name: '', items: [{ name: 'About us', link: '/about' }, { name: 'FAQ', link: '/faq' }] }] }
		})
		const grid = container.querySelector('.grid')!
		expect(grid.className).toContain('grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]')
		expect(grid.className).not.toMatch(/(^|\s)(sm:)?grid-cols-[23](\s|$)/)
		expect(grid.parentElement!.className).toContain('min-w-36')
		expect(screen.getByRole('link', { name: 'About us' }).getAttribute('href')).toBe('/about')
	})
})
