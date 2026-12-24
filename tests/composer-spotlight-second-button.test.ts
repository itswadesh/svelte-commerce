import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/svelte'
import Spotlight from '$lib/composer/sections/Spotlight.svelte'

const buttons = (settings: Record<string, unknown>) => {
	const { container } = render(Spotlight, {
		section: {
			id: 'hero',
			type: 'spotlight',
			settings: { heading: 'H', button_text: 'Shop', button_link: '/products', secondary_button_text: 'Our story', secondary_button_link: '/pages/about', ...settings }
		} as any
	})
	return [...container.querySelectorAll('a.cmp-btn')].map((a) => a.className)
}

// A merchant wanted the second button filled like the first. Outline stays the default, so a
// layout saved before the setting existed looks exactly as it did.
describe('the spotlight banner second button', () => {
	for (const [name, image] of [['over a picture', '/media/hero.jpg'], ['without a picture', undefined]] as const) {
		it(`is an outline by default, ${name}`, () => {
			const [first, second] = buttons({ image })
			expect(first).toContain('cmp-btn--primary')
			expect(second).toContain('cmp-btn--outline')
		})

		it(`takes the first button's look when solid, ${name}`, () => {
			const [first, second] = buttons({ image, secondary_button_style: 'solid' })
			expect(second).toBe(first)
		})
	}

	it('falls back to an outline on a value it does not know', () => {
		const [, second] = buttons({ secondary_button_style: 'ghost' })
		expect(second).toContain('cmp-btn--outline')
	})
})
