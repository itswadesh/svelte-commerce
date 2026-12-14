import { beforeEach, describe, expect, it } from 'vitest'
import { keepTableOnCart, tableFrom, tableMetadata } from '../src/lib/order/table'

describe('a table from its QR code (D573)', () => {
	beforeEach(() => sessionStorage.clear())

	it('is remembered for the visit and sent with the order', () => {
		expect(tableMetadata()).toBeUndefined()
		expect(tableFrom(new URL('https://shop.example/order?table=Patio+2'))).toBe('Patio 2')
		// Back on the menu without the query, still the same table.
		expect(tableFrom(new URL('https://shop.example/order'))).toBe('Patio 2')
		expect(tableMetadata()).toEqual({ table: 'Patio 2' })
	})

	it('is kept on the cart, so a card-gateway checkout carries it too', async () => {
		const saved: unknown[] = []
		const save = async (args: unknown) => void saved.push(args)
		await keepTableOnCart('cart_1', save)
		expect(saved).toEqual([])
		tableFrom(new URL('https://shop.example/order?table=Patio+2'))
		await keepTableOnCart('cart_1', save)
		expect(saved).toEqual([{ cartId: 'cart_1', table: 'Patio 2' }])
	})

	it('is nothing for an online order', () => {
		expect(tableFrom(new URL('https://shop.example/order?table=%20'))).toBe('')
		expect(tableMetadata()).toBeUndefined()
	})
})
