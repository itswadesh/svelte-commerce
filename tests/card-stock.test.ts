import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/svelte'
import { cardVariant, wishlistStock, withVariant } from '../src/lib/product/stock'

// Owner, 16 Dec 2026: "When there is no stock it must display Out of stock and no add to Cart".
// A listing card offered Add to bag for a sold-out product, and added the first variant even
// when only another one was left.

const v = (id: string, stock: number, extra: Record<string, unknown> = {}) => ({
	id,
	stock,
	manageInventory: true,
	allowBackorder: false,
	active: true,
	...extra
})

describe('cardVariant', () => {
	it('is out of stock when no variant can be bought', () => {
		expect(cardVariant({ variants: [v('1', 0), v('2', 0)] })).toEqual({ variant: null, outOfStock: true })
	})

	it('picks the first variant that is left, not the first listed', () => {
		const p = { variants: [v('1', 0), v('2', 3)] }
		expect(cardVariant(p)).toEqual({ variant: p.variants[1], outOfStock: false })
	})

	it('sells untracked stock and backorders', () => {
		expect(cardVariant({ variants: [v('1', 0, { manageInventory: false })] }).outOfStock).toBe(false)
		expect(cardVariant({ variants: [v('1', 0, { allowBackorder: true })] }).outOfStock).toBe(false)
	})

	it('skips switched-off variants, and is out of stock when every one is off', () => {
		const p = { variants: [v('1', 9, { active: false }), v('2', 2)] }
		expect(cardVariant(p).variant).toBe(p.variants[1])
		expect(cardVariant({ variants: [v('1', 9, { active: false })] }).outOfStock).toBe(true)
	})

	it('takes the product’s own answer without variants, and judges nothing without a figure', () => {
		expect(cardVariant({ hasStock: false, variants: [v('1', 5)] }).outOfStock).toBe(true)
		expect(cardVariant({ manageInventory: true, stock: 0 }).outOfStock).toBe(true)
		expect(cardVariant({ variants: [] }).outOfStock).toBe(false)
		expect(cardVariant({}).outOfStock).toBe(false)
	})
})

describe('wishlistStock', () => {
	const p = { variants: [v('1', 0), v('2', 3)] }

	it('adds the saved variant while it can be bought', () => {
		expect(wishlistStock(p, '2')).toEqual({ state: 'add', variantId: '2' })
		expect(wishlistStock({ variants: [v('1', 0, { allowBackorder: true })] }, '1').state).toBe('add')
	})

	it('never swaps a sold-out or removed choice for another', () => {
		expect(wishlistStock(p, '1').state).toBe('choose')
		expect(wishlistStock(p, '9').state).toBe('choose')
	})

	it('is out only when nothing can be bought', () => {
		expect(wishlistStock({ variants: [v('1', 0), v('2', 0)] }, '1').state).toBe('out')
		expect(wishlistStock({ hasStock: false }).state).toBe('out')
	})

	it('takes the buyable variant when none was saved', () => {
		expect(wishlistStock(p, null)).toEqual({ state: 'add', variantId: '2' })
		expect(wishlistStock({}, null)).toEqual({ state: 'add', variantId: null })
	})
})

describe('withVariant', () => {
	it('puts the buyable variant first and leaves the product alone otherwise', () => {
		const p = { id: 'p', variants: [v('1', 0), v('2', 3)] }
		expect(withVariant(p, p.variants[1]).variants.map((x) => x.id)).toEqual(['2', '1'])
		expect(withVariant(p, p.variants[0])).toBe(p)
		expect(withVariant(p, null)).toBe(p)
	})
})

const cartState: any = { cart: { lineItems: [] }, isUpdatingCart: false }
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState }))
vi.mock('$lib/core/composables/index.js', async () => ({
	ProductCardRenderer: (await import('./fixtures/card-renderer.svelte')).default
}))

const { page } = await import('$app/state')
const { default: DefaultProductCard } = await import('../src/lib/theme/default/DefaultProductCard.svelte')
const { default: LimeProductCard } = await import('../src/lib/theme/lime/LimeProductCard.svelte')
const { default: NoorProductCard } = await import('../src/lib/theme/noor/NoorProductCard.svelte')

describe('the default product card', () => {
	page.data = { store: { currency: { code: 'INR' }, plugins: {} }, themeSettings: { card_add_to_cart: true } }
	const card = (variants: unknown[]) => ({ id: 'p1', slug: 'pickle', title: 'Mango pickle', price: 99, variants })

	it('says Out of stock and has no add button when nothing is left', () => {
		render(DefaultProductCard, { props: { product: card([v('1', 0), v('2', 0)]), hideCartControls: false } })
		expect(screen.getByTestId('product-card-out-of-stock')).toHaveTextContent('Out of stock')
		expect(screen.queryByRole('button', { name: /to bag/ })).toBeNull()
		cleanup()
	})

	it('adds the variant that is left', async () => {
		;(globalThis as any).__cardAdds = []
		render(DefaultProductCard, { props: { product: card([v('1', 0), v('2', 4)]), hideCartControls: false } })
		expect(screen.queryByTestId('product-card-out-of-stock')).toBeNull()
		await fireEvent.click(screen.getByRole('button', { name: 'Add Mango pickle to bag' }))
		expect((globalThis as any).__cardAdds).toEqual([{ productId: 'p1', variantId: '2' }])
		cleanup()
	})
})

describe.each([
	['lime', LimeProductCard, /Add to Bag/],
	['noor', NoorProductCard, /Add to Cart/]
])('the %s product card', (_name, Card, addName) => {
	const card = (variants: unknown[]) => ({ id: 'p1', slug: 'pickle', title: 'Mango pickle', price: 99, variants })

	it('says Out of stock and has no add button when nothing is left', () => {
		render(Card, { props: { product: card([v('1', 0)]) } })
		expect(screen.getByTestId('product-card-out-of-stock')).toHaveTextContent('Out of stock')
		expect(screen.queryByRole('button', { name: addName })).toBeNull()
		cleanup()
	})

	it('adds the variant that is left', async () => {
		;(globalThis as any).__cardAdds.length = 0
		render(Card, { props: { product: card([v('1', 0), v('2', 4)]) } })
		await fireEvent.click(screen.getByRole('button', { name: addName }))
		expect((globalThis as any).__cardAdds).toEqual([{ productId: 'p1', variantId: '2' }])
		cleanup()
	})
})
