import { describe, expect, it, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { flushSync } from 'svelte'

// The panel's two data sources: the autocomplete for a typed term, and the store's top products
// that an empty box shows. The first recommendation is deliberately a different product.
vi.mock('$lib/core/services/index.js', () => ({
	meilisearchService: {
		searchAutoComplete: vi.fn(async () => ({
			data: [
				{ slug: 'boroline-antiseptic-cream', name: 'Boroline Antiseptic Cream' },
				{ slug: 'boroplus-antiseptic-cream', name: 'BoroPlus Antiseptic Cream' }
			]
		}))
	},
	productService: {
		listFeaturedProducts: vi.fn(async () => ({
			data: [
				{ slug: 'neeraj-aachar', name: 'Neeraj Mango Pickle (Aachar)' },
				{ slug: 'other-product', name: 'Other product' }
			]
		}))
	}
}))

import MsSearch from '$lib/components/nav/ms-search.svelte'

// cmdk scrolls the selected row into view; jsdom has no layout to scroll.
Element.prototype.scrollIntoView ??= () => {}

afterEach(() => cleanup())

describe('search panel product links', () => {
	it('still point at the clicked product when SvelteKit reads them', async () => {
		render(MsSearch)
		await fireEvent.click(screen.getByLabelText('Open search'))
		const input = await screen.findByTestId('search-input')
		await fireEvent.input(input, { target: { value: 'boro' } })
		const link = (await screen.findByText('Boroline Antiseptic Cream', {}, { timeout: 2000 })).closest('a')!
		expect(link.getAttribute('href')).toBe('/products/boroline-antiseptic-cream')

		// SvelteKit's router listens for clicks on the document, after the link's own handler.
		// A real browser runs microtasks between listeners, so Svelte's update from that handler
		// is already on screen when the router reads the anchor; flushSync stands in for that.
		let seen: string | null = null
		const router = (e: Event) => {
			flushSync()
			seen = (e.target as Element).closest('a')?.getAttribute('href') ?? null
		}
		document.addEventListener('click', router)
		try {
			link.click()
		} finally {
			document.removeEventListener('click', router)
		}

		expect(seen).toBe('/products/boroline-antiseptic-cream')
		// And the panel still closes once the click is over.
		await waitFor(() => expect(screen.queryByTestId('search-input')).toBeNull())
	})
})
