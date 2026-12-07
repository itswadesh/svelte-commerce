import { describe, expect, it } from 'vitest'
import { MAX_QTY, lineFloor, minQtyOf, parseQty } from '../src/lib/utils/qty'

describe('parseQty', () => {
	it('takes a whole number from 1 up', () => {
		expect(parseQty('15')).toBe(15)
		expect(parseQty(' 50 ')).toBe(50)
		expect(parseQty('007')).toBe(7)
		expect(parseQty(String(MAX_QTY))).toBe(MAX_QTY)
	})
	it('refuses zero, negatives, decimals, words and too many', () => {
		for (const raw of ['', '0', '-2', '1.5', '2e1', 'ten', '1 0', String(MAX_QTY + 1)]) expect(parseQty(raw)).toBeNull()
	})
})

describe('minQtyOf and lineFloor (D436)', () => {
	it('reads a minimum of 2 or more, and 1 for anything else', () => {
		expect(minQtyOf({ minQuantity: 5 })).toBe(5)
		for (const raw of [undefined, null, 1, 0, 2.5, 'ten']) expect(minQtyOf({ minQuantity: raw })).toBe(1)
		expect(minQtyOf(null)).toBe(1)
	})
	it('lets a line go as low as the rest of its product allows', () => {
		const a = { id: 'a', productId: 'p', qty: 6, minQuantity: 10 }
		const b = { id: 'b', productId: 'p', qty: 4, minQuantity: 10 }
		const other = { id: 'c', productId: 'q', qty: 9, minQuantity: 1 }
		expect(lineFloor(a, [a, other])).toBe(10)
		expect(lineFloor(a, [a, b, other])).toBe(6)
		expect(lineFloor({ ...a, qty: 20 }, [{ ...a, qty: 20 }, { ...b, qty: 20 }])).toBe(1)
		expect(lineFloor(other, [a, other])).toBe(1)
	})
})
