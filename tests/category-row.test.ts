import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/svelte'
import { readFileSync } from 'node:fs'
import CategoryRow from '../src/lib/components/home/category-row.svelte'

// The home page's category row on phones (GoCommerce D414).

describe('the category row', () => {
	it('shows each category as a picture and name, linked to its page, in the store’s order', () => {
		render(CategoryRow, {
			props: {
				categories: [
					{ slug: 'fruits', name: 'Fruits', thumbnail: 'https://cdn.test/fruits.jpg' },
					{ slug: 'dairy', name: 'Dairy', link: '/c/dairy', thumbnail: 'https://cdn.test/dairy.jpg' },
					{ slug: 'snacks', name: 'snacks' }
				]
			}
		})
		const links = screen.getAllByRole('link')
		expect(links.map((a) => a.getAttribute('href'))).toEqual(['/fruits', '/c/dairy', '/snacks'])
		expect(links.map((a) => a.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Fruits', 'Dairy', 'S snacks'])
		// Fixed size, so the row takes its space before the pictures arrive.
		const img = links[0].querySelector('img')!
		expect([img.getAttribute('width'), img.getAttribute('height'), img.getAttribute('src')]).toEqual(['64', '64', 'https://cdn.test/fruits.jpg'])
	})

	it('gives a category with no picture its first letter, not a stand-in photo', () => {
		render(CategoryRow, { props: { categories: [{ slug: 'snacks', name: 'snacks' }] } })
		const link = screen.getByRole('link', { name: 'snacks' })
		expect(link.querySelector('img')).toBeNull()
		expect(link.textContent).toContain('S')
	})

	it('draws nothing without categories', () => {
		const { container } = render(CategoryRow, { props: { categories: [] } })
		expect(container.querySelector('[data-testid="category-row"]')).toBeNull()
	})

	it('swipes with native scroll snap, phones only, with a reduced-motion path', () => {
		const src = readFileSync('src/lib/components/home/category-row.svelte', 'utf8')
		expect(src).toMatch(/snap-x snap-mandatory/)
		expect(src).toMatch(/md:hidden/)
		expect(src).toMatch(/prefers-reduced-motion: reduce/)
	})

	it('sits first on the home page, only when the store switched it on', () => {
		const home = readFileSync('src/routes/(www)/+page.svelte', 'utf8')
		const row = home.indexOf('<CategoryRow')
		expect(home).toMatch(/plugins\?\.categoryRow\?\.active/)
		expect(row).toBeGreaterThan(0)
		expect(row).toBeLessThan(home.indexOf('<HomeComposer'))
		expect(row).toBeLessThan(home.indexOf('<ThemeSections'))
	})
})
