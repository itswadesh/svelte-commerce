import { describe, expect, it } from 'vitest'
import { quantityPricesFor, quantityPricesOf, quantityPricesPartial, slabFor, slabRange } from '../src/lib/product/quantity-prices'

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

describe('quantity pricing on chosen variants (D608)', () => {
	const six = { id: '1', quantityPriced: true }
	const twenty = { id: '2', quantityPriced: false }
	const product = { quantityPrices: slabs, variants: [six, twenty] }

	it('prices the chosen variant only when the merchant kept it in', () => {
		expect(quantityPricesFor(product, six)).toEqual(slabs)
		expect(quantityPricesFor(product, twenty)).toEqual([])
	})

	it('shows the table before a choice while any variant takes it, and says it is partial', () => {
		expect(quantityPricesFor(product, null)).toEqual(slabs)
		expect(quantityPricesPartial(product)).toBe(true)
		expect(quantityPricesFor({ quantityPrices: slabs, variants: [twenty] }, null)).toEqual([])
	})

	it('reads a connector without the flag as priced, as before', () => {
		const old = { quantityPrices: slabs, variants: [{ id: '1' }] }
		expect(quantityPricesFor(old, { id: '1' })).toEqual(slabs)
		expect(quantityPricesPartial(old)).toBe(false)
	})
})
