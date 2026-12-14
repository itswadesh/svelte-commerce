import { beforeEach, describe, expect, it } from 'vitest'
import { tableFrom, tableMetadata } from '../src/lib/order/table'

describe('a table from its QR code (D573)', () => {
	beforeEach(() => sessionStorage.clear())

	it('is remembered for the visit and sent with the order', () => {
		expect(tableMetadata()).toBeUndefined()
		expect(tableFrom(new URL('https://shop.example/order?table=Patio+2'))).toBe('Patio 2')
		// Back on the menu without the query, still the same table.
		expect(tableFrom(new URL('https://shop.example/order'))).toBe('Patio 2')
		expect(tableMetadata()).toEqual({ table: 'Patio 2' })
	})

	it('is nothing for an online order', () => {
		expect(tableFrom(new URL('https://shop.example/order?table=%20'))).toBe('')
		expect(tableMetadata()).toBeUndefined()
	})
})
