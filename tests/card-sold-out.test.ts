import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/svelte'
import { saysSoldOut } from '../src/lib/product/badge'

// Owner, 25 Dec 2026: a sold-out product says "Out of stock" on every listing card, for every
// store and theme, even when the card has no add button (card_add_to_cart is off by default).
// The rule stays the one in src/lib/product/stock.ts: tracked, no backorders, none left.

const v = (id: string, stock: number, extra: Record<string, unknown> = {}) => ({
	id,
	stock,
	manageInventory: true,
	allowBackorder: false,
	active: true,
	price: 99,
	...extra
})
const product = (variants: unknown[], extra: Record<string, unknown> = {}) => ({
	id: 'p1',
	slug: 'pickle',
	title: 'Mango pickle',
	price: 99,
	variants,
	...extra
})

const soldOut = [v('1', 0), v('2', 0)]
const backorder = [v('1', 0, { allowBackorder: true })]
const untracked = [v('1', 0, { manageInventory: false })]

const cartState: any = { cart: { lineItems: [] }, isUpdatingCart: false, add: async () => true }
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState }))
vi.mock('$lib/core/composables/index.js', async () => ({
	ProductCardRenderer: (await import('./fixtures/card-renderer.svelte')).default
}))

const { page } = await import('$app/state')
const { default: DefaultProductCard } = await import('../src/lib/theme/default/DefaultProductCard.svelte')
const { default: LimeProductCard } = await import('../src/themes/lime/ProductCard.svelte')
const { default: NoorProductCard } = await import('../src/themes/noor/ProductCard.svelte')
const { default: GamlaCard } = await import('../src/themes/garden-bazaar/GamlaCard.svelte')
const { default: ProductCard } = await import('../src/lib/components/product-catalogue/product-card.svelte')

const store = { currency: { code: 'INR' }, plugins: {} }
const label = () => screen.queryAllByTestId('product-card-out-of-stock')

afterEach(() => cleanup())

describe('saysSoldOut', () => {
	it('knows a badge that already says sold out', () => {
		for (const text of ['Sold', 'SOLD OUT', 'Sold-out', 'Out of stock', 'out-of-stock', ' Sold out! ']) expect(saysSoldOut(text)).toBe(true)
		for (const text of ['', 'New', 'Best seller', 'Bestseller', 'Selling fast', 'In stock', 'Sold by Acme', '500 sold', 'Sold in pairs', 'Back in stock soon']) expect(saysSoldOut(text)).toBe(false)
	})
})

describe('the default product card', () => {
	const settings = (themeSettings: Record<string, unknown>) => (page.data = { store, themeSettings } as any)

	it.each([
		['the add button off (the default)', {}, true],
		['the add button on', { card_add_to_cart: true }, false]
	])('says Out of stock with %s', (_name, themeSettings, hideCartControls) => {
		settings(themeSettings)
		render(DefaultProductCard, { props: { product: product(soldOut), hideCartControls } })
		expect(label()).toHaveLength(1)
		expect(label()[0]).toHaveTextContent('Out of stock')
		expect(screen.queryByRole('button', { name: /to bag/ })).toBeNull()
	})

	it.each([
		['backorders', backorder],
		['untracked stock', untracked]
	])('says nothing for %s, with the add button off or on', (_name, variants) => {
		for (const themeSettings of [{}, { card_add_to_cart: true }]) {
			settings(themeSettings)
			render(DefaultProductCard, { props: { product: product(variants) } })
			expect(label()).toHaveLength(0)
			cleanup()
		}
	})

	it('drops a hand-typed "Sold out" badge while the card says it, and keeps other badges', () => {
		settings({})
		render(DefaultProductCard, { props: { product: product(soldOut, { metadata: { badge: 'Sold out' } }) } })
		expect(screen.queryByTestId('product-card-tag')).toBeNull()
		expect(screen.getAllByText(/sold out|out of stock/i)).toHaveLength(1)
		cleanup()

		render(DefaultProductCard, { props: { product: product(soldOut, { metadata: { badge: 'Handmade' } }) } })
		expect(screen.getByTestId('product-card-tag')).toHaveTextContent('Handmade')
		cleanup()

		// In stock, the merchant's words are theirs to keep.
		render(DefaultProductCard, { props: { product: product([v('1', 3)], { metadata: { badge: 'Sold out' } }) } })
		expect(screen.getByTestId('product-card-tag')).toHaveTextContent('Sold out')
		expect(label()).toHaveLength(0)
	})
})

describe.each([
	['lime', LimeProductCard],
	['noor', NoorProductCard]
])('the %s product card', (_name, Card) => {
	it.each([true, false])('says Out of stock with hideCartControls %s', (hideCartControls) => {
		page.data = { store, themeSettings: {} } as any
		render(Card, { props: { product: product(soldOut), hideCartControls } })
		expect(label()).toHaveLength(1)
		expect(screen.queryByRole('button', { name: /add to/i })).toBeNull()
	})

	it.each([
		['backorders', backorder],
		['untracked stock', untracked]
	])('says nothing for %s', (_name, variants) => {
		page.data = { store, themeSettings: {} } as any
		for (const hideCartControls of [true, false]) {
			render(Card, { props: { product: product(variants), hideCartControls } })
			expect(label()).toHaveLength(0)
			cleanup()
		}
	})
})

describe('the garden-bazaar homepage card', () => {
	it('says Out of stock in place of the buy buttons', () => {
		page.data = { store: { ...store, name: 'Shop' } } as any
		render(GamlaCard, { props: { product: product(soldOut) } })
		expect(label()).toHaveLength(1)
		expect(screen.queryByRole('button', { name: 'Add to Cart' })).toBeNull()
	})

	it.each([
		['backorders', backorder],
		['untracked stock', untracked]
	])('keeps the buy buttons for %s', (_name, variants) => {
		page.data = { store: { ...store, name: 'Shop' } } as any
		render(GamlaCard, { props: { product: product(variants) } })
		expect(label()).toHaveLength(0)
		expect(screen.getByRole('button', { name: 'Add to Cart' })).toBeEnabled()
	})
})

describe('the shared card other themes use (organic, wine, aurum and the rest)', () => {
	const theme = (name: string) => (page.data = { store, themeSettings: {}, theme: { name } } as any)

	it.each(['organic', 'wine', 'garden-bazaar'])('says Out of stock without the add button on %s', (name) => {
		theme(name)
		render(ProductCard, { props: { product: product(soldOut) } })
		expect(label()).toHaveLength(1)
	})

	it('still says it once with the add button', () => {
		theme('organic')
		render(ProductCard, { props: { product: product(soldOut), hideCartControls: false } })
		expect(label()).toHaveLength(1)
		expect(screen.queryByRole('button', { name: /quick add/i })).toBeNull()
	})

	it.each([
		['backorders', backorder],
		['untracked stock', untracked]
	])('says nothing for %s', (_name, variants) => {
		theme('organic')
		for (const hideCartControls of [true, false]) {
			render(ProductCard, { props: { product: product(variants), hideCartControls } })
			expect(label()).toHaveLength(0)
			cleanup()
		}
	})
})
