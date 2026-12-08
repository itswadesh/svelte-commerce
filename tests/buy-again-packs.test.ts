import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'

// "Buy again" puts a box back as the box (GoCommerce D485): shown at today's pack price, added
// with its packId, and a box no longer sold is chosen again on its page, never added as singles.

const box = { id: '5', name: 'Box of 12', units: 12, price: 270, available: 3, inStock: true }
const product = { variants: [{ id: '11', packs: [box] }] }
const items = [
	{ productId: '1', variantId: '11', title: 'Pens', slug: 'pens', img: null, price: 270, qty: 2, designId: null },
	{ productId: '2', variantId: '21', title: 'Ink', slug: 'ink', img: null, price: 40, qty: 3, designId: null },
	{ productId: '3', variantId: '31', title: 'Pads', slug: 'pads', img: null, price: 500, qty: 1, designId: null }
]
const orders = [
	{
		lineItems: [
			{ variantId: '11', packName: 'Box of 12', packUnits: 12 },
			{ variantId: '21', packName: null, packUnits: null },
			{ variantId: '31', packName: 'Carton of 48', packUnits: 48 }
		]
	},
	// An older single line of the same variant: the newest line is the one bought again.
	{ lineItems: [{ variantId: '11', packName: null, packUnits: null }] }
]

const addToCart = vi.fn(async () => ({ id: 'c1', lineItems: [] }))
const add = vi.fn()
const cartState: any = { cart: { id: 'c1', lineItems: [] }, add, isUpdatingCart: false }
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState }))
vi.mock('$lib/core/services/index.js', () => ({
	orderService: { buyAgain: async () => items, list: async () => ({ data: orders }) },
	productService: { getOne: async (slug: string) => (slug === 'pads' ? { variants: [{ id: '31', packs: [] }] } : product) },
	cartService: { addToCart }
}))
vi.mock('$app/state', () => ({ page: { data: { store: { currency: { code: 'INR' } } } } }))

const { withBuyAgainPacks } = await import('../src/lib/product/packs.svelte')
const { default: BuyAgain } = await import('../src/routes/(my)/my/buy-again/+page.svelte')

describe('withBuyAgainPacks', () => {
	it('finds today’s pack by its units, marks a gone one, and leaves a single line alone', async () => {
		const got = await withBuyAgainPacks(items, orders, async (slug) =>
			slug === 'pads' ? { variants: [{ id: '31', packs: [] }] } : product
		)
		expect(got[0]).toMatchObject({ pack: box, packName: 'Box of 12', packGone: false })
		expect(got[1]).toEqual(items[1])
		expect(got[2]).toMatchObject({ pack: null, packName: 'Carton of 48', packGone: true })
	})
})

describe('Buy again', () => {
	it('shows a box at its pack price and adds it as the box', async () => {
		render(BuyAgain)
		await waitFor(() => expect(screen.getAllByTestId('again-pack').length).toBeGreaterThan(0))
		expect(screen.getAllByTestId('again-pack')[0]).toHaveTextContent(/Box of 12 · .*270/)
		expect(screen.getAllByTestId('again-pack')[0]).not.toHaveTextContent('Total')

		await fireEvent.click(screen.getAllByRole('button', { name: /Add Box of 12 to cart/ })[0])
		expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ productId: '1', variantId: '11', qty: 2, packId: '5' }))
		expect(add).not.toHaveBeenCalledWith(expect.objectContaining({ variantId: '11' }))

		// The carton is no longer sold: chosen again on its page, with nothing to add.
		expect(screen.getAllByText(/Carton of 48 · no longer sold/).length).toBeGreaterThan(0)
		expect(screen.getAllByRole('link', { name: 'Choose again: Pads' })[0]).toHaveAttribute('href', '/products/pads?variant_id=31')
	})
})
