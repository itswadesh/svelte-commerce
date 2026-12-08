import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte'
import CartItem from '$lib/components/cart/cart-item.svelte'
import { fireGTagEvent } from '$lib/core/utils/index.js'

// One bag line: its figures, its three buttons, and what each asks the cart store to do.

const mockCartState: any = {
	isOpen: true,
	updatingItem: {},
	cart: { lineItems: [] as any[] },
	update: vi.fn()
}

vi.mock('$lib/core/stores/index.js', () => ({
	getCartState: vi.fn(() => mockCartState),
	getUserState: vi.fn(() => ({ user: { id: 'user-1', email: 'a@b.in' } }))
}))

vi.mock('$lib/core/utils/index.js', async (importOriginal) => ({
	...(await importOriginal<object>()),
	fireGTagEvent: vi.fn()
}))

vi.mock('$app/state', () => ({ page: { data: { store: { currency: { code: 'INR' } } }, url: new URL('http://shop.test/') } }))

const line = () =>
	({
		id: 'line-1',
		productId: 'product-1',
		variantId: 'variant-1',
		title: 'Chicken curry cut',
		slug: 'chicken-curry-cut',
		thumbnail: 'chicken.jpg',
		price: 250,
		qty: 2,
		product: { id: 'product-1', slug: 'chicken-curry-cut' }
	}) as any

describe('CartItem', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mockCartState.isOpen = true
		// The store answers with the line at its new quantity, as a successful update does.
		mockCartState.update.mockImplementation(async ({ qty, lineId }: any) => {
			mockCartState.cart.lineItems = [{ id: lineId, qty }]
		})
	})

	it('shows the title, the line total and the unit price', () => {
		render(CartItem, { props: { cartProduct: line() } })
		expect(screen.getByText('Chicken curry cut')).toBeInTheDocument()
		expect(screen.getByText(/500/)).toBeInTheDocument()
		expect(screen.getByText(/250.*each/)).toBeInTheDocument()
	})

	it('names each button after the product', () => {
		render(CartItem, { props: { cartProduct: line() } })
		expect(screen.getByLabelText('Decrease quantity of Chicken curry cut')).toBeInTheDocument()
		expect(screen.getByLabelText('Increase quantity of Chicken curry cut')).toBeInTheDocument()
		expect(screen.getByLabelText('Remove Chicken curry cut from bag')).toBeInTheDocument()
	})

	it('asks the store for one more, and reports one unit added once it has', async () => {
		render(CartItem, { props: { cartProduct: line() } })
		await fireEvent.click(screen.getByLabelText('Increase quantity of Chicken curry cut'))
		await waitFor(() =>
			expect(mockCartState.update).toHaveBeenCalledWith({ qty: 3, lineId: 'line-1', productId: 'product-1', variantId: 'variant-1' })
		)
		await waitFor(() => expect(fireGTagEvent).toHaveBeenCalledWith('add_to_cart', expect.objectContaining({ qty: 1 })))
	})

	it('reports nothing added when the store did not take the change', async () => {
		mockCartState.update.mockImplementation(async () => {
			mockCartState.cart.lineItems = [{ id: 'line-1', qty: 2 }]
		})
		render(CartItem, { props: { cartProduct: line() } })
		await fireEvent.click(screen.getByLabelText('Increase quantity of Chicken curry cut'))
		await waitFor(() => expect(mockCartState.update).toHaveBeenCalled())
		expect(fireGTagEvent).not.toHaveBeenCalledWith('add_to_cart', expect.anything())
	})

	it('asks for one fewer, and removing asks for none', async () => {
		render(CartItem, { props: { cartProduct: line() } })
		await fireEvent.click(screen.getByLabelText('Decrease quantity of Chicken curry cut'))
		await waitFor(() => expect(mockCartState.update).toHaveBeenCalledWith(expect.objectContaining({ qty: 1 })))
		await fireEvent.click(screen.getByLabelText('Remove Chicken curry cut from bag'))
		await waitFor(() => expect(mockCartState.update).toHaveBeenCalledWith(expect.objectContaining({ qty: 0 })))
		expect(fireGTagEvent).toHaveBeenCalledWith('remove_from_cart', expect.anything())
	})

	it('sets a typed quantity, and reports the units added', async () => {
		render(CartItem, { props: { cartProduct: line() } })
		const box = screen.getByLabelText('Quantity of Chicken curry cut') as HTMLInputElement
		expect(box).toHaveAttribute('inputmode', 'numeric')
		await fireEvent.change(box, { target: { value: '15' } })
		await waitFor(() => expect(mockCartState.update).toHaveBeenCalledWith(expect.objectContaining({ qty: 15, lineId: 'line-1' })))
		await waitFor(() => expect(fireGTagEvent).toHaveBeenCalledWith('add_to_cart', expect.objectContaining({ qty: 13 })))
	})

	it('refuses a typed zero, decimal or word and keeps the quantity', async () => {
		render(CartItem, { props: { cartProduct: line() } })
		const box = screen.getByLabelText('Quantity of Chicken curry cut') as HTMLInputElement
		for (const value of ['0', '1.5', 'ten']) {
			await fireEvent.change(box, { target: { value } })
			expect(box.value).toBe('2')
		}
		expect(mockCartState.update).not.toHaveBeenCalled()
	})

	it('stops at a minimum order quantity and says what it is (D436)', async () => {
		mockCartState.cart.lineItems = []
		render(CartItem, { props: { cartProduct: { ...line(), qty: 5, minQuantity: 5 } } })
		expect(screen.getByText('Minimum order: 5')).toBeInTheDocument()
		expect(screen.getByLabelText('Decrease quantity of Chicken curry cut')).toBeDisabled()
		const box = screen.getByLabelText('Quantity of Chicken curry cut') as HTMLInputElement
		await fireEvent.change(box, { target: { value: '3' } })
		expect(box.value).toBe('5')
		expect(mockCartState.update).not.toHaveBeenCalled()
	})

	it('closes the bag when the product is opened', async () => {
		render(CartItem, { props: { cartProduct: line() } })
		const link = screen.getAllByRole('link').find((a) => a.getAttribute('href') === '/products/chicken-curry-cut')!
		link.addEventListener('click', (e) => e.preventDefault())
		await fireEvent.click(link)
		expect(mockCartState.isOpen).toBe(false)
	})
})
