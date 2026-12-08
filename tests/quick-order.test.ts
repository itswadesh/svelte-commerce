import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'

// Order again and quick order (GoCommerce D484): the bag filled from a past order or a list of SKUs,
// with whatever could not go in said in plain words.
const store = { plugins: { quickOrder: { active: true } } }
const cartState: { cart: any } = { cart: {} }
const calls: any[] = []
const goto = vi.fn()
let answer: any
vi.mock('$app/state', () => ({ page: { data: { store }, url: new URL('http://shop.test/') } }))
vi.mock('$lib/motion', () => ({ fly: () => ({ duration: 0 }), slide: () => ({ duration: 0 }) }))
vi.mock('$app/navigation', () => ({ goto: (...a: any[]) => goto(...a) }))
vi.mock('$lib/core/stores/index.js', () => ({ getCartState: () => cartState }))
vi.mock('$lib/core/services/index.js', () => ({
	cartService: {
		reorder: async (a: any) => (calls.push(['reorder', a]), answer),
		addLines: async (a: any) => (calls.push(['addLines', a]), answer)
	}
}))

const { parseQuickOrder, mergeLines, problemText } = await import('$lib/order/quick-order')
const { default: OrderAgain } = await import('$lib/components/order/order-again.svelte')
const { default: QuickOrder } = await import('../src/routes/(www)/quick-order/+page.svelte')

const bag = { id: 'cart_1', lineItems: [{ sku: 'TEE-M', qty: 2 }] }

beforeEach(() => {
	calls.length = 0
	goto.mockReset()
	store.plugins.quickOrder.active = true
	cartState.cart = {}
	answer = { cart: bag, rejected: [] }
})

describe('reading a pasted list', () => {
	it('takes "SKU, qty", spreadsheet columns, spaces and a bare SKU', () => {
		expect(parseQuickOrder('TEE-M, 2\r\nMUG\t3\n\n  CAP 1 \nSOCK\nBAD, two')).toEqual([
			{ sku: 'TEE-M', quantity: 2 },
			{ sku: 'MUG', quantity: 3 },
			{ sku: 'CAP', quantity: 1 },
			{ sku: 'SOCK', quantity: 1 },
			{ sku: 'BAD', quantity: 0 }
		])
	})

	it('adds up the same SKU and leaves out blank rows', () => {
		expect(
			mergeLines([
				{ sku: 'tee-m', quantity: 1 },
				{ sku: ' ', quantity: 4 },
				{ sku: 'TEE-M', quantity: 2 }
			])
		).toEqual([{ sku: 'tee-m', quantity: 3 }])
	})

	it('says why a line is not in the bag in plain words', () => {
		expect(problemText({ sku: 'MUG', quantity: 4, reason: 'insufficient_stock', message: 'only 1 left in stock' })).toBe(
			'MUG: only 1 left in stock. Lower the quantity and add it again.'
		)
		expect(problemText({ sku: 'NOPE', quantity: 1, reason: 'not_found', message: 'no variant with sku "NOPE"' })).toContain('could not find')
		expect(problemText({ sku: 'OLD', quantity: 1, reason: 'inactive', message: '' })).toBe('OLD is no longer sold.')
		expect(problemText({ sku: 'GC', quantity: 1, reason: 'gift_card', message: '' })).toContain('gift card')
	})
})

describe('Order again', () => {
	it('fills the bag and goes to it when everything went in', async () => {
		render(OrderAgain, { order: { orderNo: '1042', lineItems: [{}] } })
		await fireEvent.click(screen.getByRole('button', { name: 'Order again' }))
		await waitFor(() => expect(goto).toHaveBeenCalledWith('/checkout/cart'))
		expect(calls).toEqual([['reorder', { orderNumber: '1042' }]])
		expect(cartState.cart).toBe(bag)
	})

	it('lists what could not be added and offers the bag', async () => {
		answer = { cart: bag, rejected: [{ sku: 'MUG', variantId: '3', quantity: 4, reason: 'insufficient_stock', message: 'only 1 left in stock' }] }
		render(OrderAgain, { order: { orderNo: '1042', lineItems: [{}, {}] } })
		await fireEvent.click(screen.getByRole('button', { name: 'Order again' }))
		await screen.findByText('The rest is in your bag. These could not be added:')
		expect(screen.getByText('MUG: only 1 left in stock. Lower the quantity and add it again.')).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Go to your bag' }).getAttribute('href')).toBe('/checkout/cart')
		expect(goto).not.toHaveBeenCalled()
	})

	it('is not drawn while the store has it off', () => {
		store.plugins.quickOrder.active = false
		render(OrderAgain, { order: { orderNo: '1042' } })
		expect(screen.queryByRole('button', { name: 'Order again' })).toBeNull()
	})
})

describe('the quick-order page', () => {
	it('turns a pasted list into rows, adds them, and keeps only the refused ones with the reason', async () => {
		answer = { cart: bag, rejected: [{ sku: 'NOPE', variantId: null, quantity: 1, reason: 'not_found', message: 'no variant' }] }
		render(QuickOrder)
		const first = screen.getByLabelText('Item code, row 1')
		const paste = new Event('paste', { bubbles: true, cancelable: true }) as any
		paste.clipboardData = { getData: () => 'TEE-M, 2\nNOPE' }
		await fireEvent(first, paste)
		expect((screen.getByLabelText('Item code, row 2') as HTMLInputElement).value).toBe('NOPE')
		expect((screen.getByLabelText('Quantity, row 1') as HTMLInputElement).value).toBe('2')

		await fireEvent.click(screen.getByRole('button', { name: 'Add to bag' }))
		await screen.findByText('Added to your bag')
		expect(calls).toEqual([
			[
				'addLines',
				{
					lines: [
						{ sku: 'TEE-M', quantity: 2 },
						{ sku: 'NOPE', quantity: 1 }
					]
				}
			]
		])
		expect(screen.getByText('TEE-M × 2')).toBeTruthy()
		expect((screen.getByLabelText('Item code, row 1') as HTMLInputElement).value).toBe('NOPE')
		expect(screen.getByText('NOPE: we could not find this code. Check it and try again.')).toBeTruthy()
		expect(cartState.cart).toBe(bag)
	})

	it('asks for a code before sending anything', async () => {
		render(QuickOrder)
		await fireEvent.click(screen.getByRole('button', { name: 'Add to bag' }))
		await screen.findByRole('alert')
		expect(calls).toEqual([])
	})
})
