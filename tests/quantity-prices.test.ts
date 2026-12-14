import { describe, expect, it } from 'vitest'
import { quantityPricesOf, slabFor, slabRange } from '../src/lib/product/quantity-prices'

const slabs = [
	{ from: 1, to: 1, price: 30 },
	{ from: 2, to: 4, price: 28 },
	{ from: 5, to: null, price: 25 }
]

describe('quantity pricing (D566)', () => {
	it('reads the connector field, and anything else as none', () => {
		expect(quantityPricesOf({ quantityPrices: slabs })).toEqual(slabs)
		expect(quantityPricesOf({})).toEqual([])
		expect(quantityPricesOf(null)).toEqual([])
		expect(quantityPricesOf({ quantityPrices: [{ from: 0, to: null, price: 5 }] })).toEqual([])
	})

	it('finds the slab a quantity reaches', () => {
		expect([1, 3, 4, 5, 40].map((q) => slabFor(slabs, q)?.price)).toEqual([30, 28, 28, 25, 25])
		expect(slabFor([{ from: 3, to: null, price: 9 }], 2)).toBeNull()
	})

	it('names each range as a shopper reads it', () => {
		expect(slabs.map(slabRange)).toEqual(['1', '2–4', '5+'])
	})
})
