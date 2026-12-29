import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/svelte'
import CategoriesPage from '../src/routes/(www)/categories/+page.svelte'

// The 28 Nov redesign drew a top-level category with sub-categories only as a section heading, so
// every store that gave its main categories pictures lost them all. A parent's own picture must
// open its section, linking to the parent.
describe('Shop by Category page', () => {
	const data = {
		categories: [
			{
				name: 'Grocery',
				slug: 'grocery',
				img: 'https://engine.test/media/stores/s1/grocery.webp',
				count: 12,
				children: [{ name: 'Rice', slug: 'rice', img: 'https://engine.test/media/stores/s1/rice.webp' }]
			},
			{ name: 'Snacks', slug: 'snacks', children: [{ name: 'Chips', slug: 'chips' }] },
			{ name: 'Gifts', slug: 'gifts', img: 'https://engine.test/media/stores/s1/gifts.webp' }
		],
		// The rest of what the page's load returns, empty: no product rows or shelves are asked for.
		rows: [],
		featured: { slug: '', products: [] },
		popular: { slug: '', products: [] },
		latest: []
	}

	it("shows a parent category's own picture at the head of its section, linking to it", () => {
		const { container } = render(CategoriesPage, { props: { data } })
		const section = container.querySelector('section[aria-labelledby="cat-grocery"]')!
		const first = section.querySelector('ul > li a')!
		expect(first.getAttribute('href')).toBe('/grocery')
		expect(first.querySelector('img')?.getAttribute('src')).toBe('https://engine.test/media/stores/s1/grocery.webp')
		expect(first.textContent).toContain('All Grocery')
		expect(section.querySelectorAll('ul > li')).toHaveLength(2)
	})

	it('adds no parent card when the parent has no picture', () => {
		const { container } = render(CategoriesPage, { props: { data } })
		const items = container.querySelectorAll('section[aria-labelledby="cat-snacks"] ul > li')
		expect(items).toHaveLength(1)
		expect(items[0].querySelector('a')?.getAttribute('href')).toBe('/chips')
	})

	it('keeps a category without sub-categories as a card with its picture', () => {
		const { container } = render(CategoriesPage, { props: { data } })
		const gifts = container.querySelector('a[href="/gifts"] img')
		expect(gifts?.getAttribute('src')).toBe('https://engine.test/media/stores/s1/gifts.webp')
	})
	it('draws every grid as circles when the store picks Circle, and as cards otherwise', () => {
		const plain = render(CategoriesPage, { props: { data } })
		expect(plain.container.querySelectorAll('ul.cat-grid--circle')).toHaveLength(0)
		const round = render(CategoriesPage, { props: { data: { ...data, themeSettings: { categories_picture_shape: 'circle' } } } })
		const grids = round.container.querySelectorAll('ul.cat-grid')
		expect(grids.length).toBeGreaterThan(1)
		grids.forEach((g) => expect(g.classList.contains('cat-grid--circle')).toBe(true))
	})
})
