import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/svelte'
import StoreBars from '../src/lib/components/nav/store-bars.svelte'

// A store's report, 10 Dec 2026: with the theme's announcement line off, neither its hello bar
// nor its news ticker showed. Each must stand on its own.
describe('store bars', () => {
	it('shows the hello bar alone, in the store colour', () => {
		const { getByTestId, queryByTestId } = render(StoreBars, {
			props: { hello: { active: true, content: '<a href="/sale">Sale today</a>', background: '#ffcc00' } }
		})
		const bar = getByTestId('hello-bar')
		expect(bar.textContent).toContain('Sale today')
		expect(bar.style.backgroundColor).toBe('rgb(255, 204, 0)')
		expect(bar.style.color).toBe('rgb(17, 17, 17)')
		expect(queryByTestId('news-ticker')).toBeNull()
	})

	it('shows the news ticker alone, its copy hidden from screen readers', () => {
		const { getByTestId, queryByTestId } = render(StoreBars, {
			props: { ticker: { active: true, items: ['New stock', 'Free delivery'] } }
		})
		const runs = getByTestId('news-ticker').querySelectorAll('ul')
		expect(runs).toHaveLength(2)
		expect(runs[0].textContent).toContain('Free delivery')
		expect(runs[1].getAttribute('aria-hidden')).toBe('true')
		expect(queryByTestId('hello-bar')).toBeNull()
	})

	it('shows both together, and nothing when off or empty', () => {
		const both = render(StoreBars, {
			props: { hello: { active: true, content: 'Hi' }, ticker: { active: true, items: ['A'] } }
		})
		expect(both.getByTestId('hello-bar')).toBeTruthy()
		expect(both.getByTestId('news-ticker')).toBeTruthy()
		const none = render(StoreBars, {
			props: { hello: { active: false, content: 'Hi' }, ticker: { active: true, items: [] } }
		})
		expect(none.container.textContent?.trim()).toBe('')
	})
})
